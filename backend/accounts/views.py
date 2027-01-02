import json
import logging

from django.contrib.auth import authenticate
from django.core.exceptions import ValidationError
from django.core.serializers.json import DjangoJSONEncoder
from django.db import IntegrityError, transaction
from django.http import HttpResponse
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.renderers import TemplateHTMLRenderer
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from common.images import ImageRejected, process_profile_photo
from common.realtime import revoke_sessions
from common.storage import delete_stored_file
from common.throttling import WriteScopedThrottleMixin

from .data_export import build_user_export
from .models import Profile, PushToken, User
from .phone import normalize_phone
from .serializers import (
    LoginSerializer,
    ProfileSerializer,
    PushTokenDeleteSerializer,
    PushTokenSerializer,
    RegisterSerializer,
    picture_url,
    profile_summary,
)
from .usernames import USERNAME_PATTERN, USERNAME_RULE_MESSAGE, normalize_username, username_problem

logger = logging.getLogger(__name__)


def session_payload(user, request):
    refresh = RefreshToken.for_user(user)
    return {
        'user': ProfileSerializer(user.profile, context={'request': request}).data,
        'access': str(refresh.access_token),
        'refresh': str(refresh),
    }


class RegisterView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'auth_register'

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            with transaction.atomic():
                user = User.objects.create_user(email=data['email'], password=data['password'])
                profile = user.profile
                profile.full_name = data['full_name']
                profile.display_name = data['full_name'][:50]
                profile.phone_number = data.get('phone_number')
                profile.save()
        except IntegrityError:
            return Response(
                {'detail': 'An account with these details already exists.'},
                status=status.HTTP_409_CONFLICT,
            )

        logger.info('auth.register succeeded user=%s', user.pk)
        return Response(session_payload(user, request), status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'auth_login'

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(
            request,
            username=serializer.validated_data['email'],
            password=serializer.validated_data['password'],
        )
        if user is None or not user.is_active:
            logger.warning('auth.login rejected')
            return Response({'detail': 'Invalid email or password.'}, status=status.HTTP_401_UNAUTHORIZED)

        logger.info('auth.login succeeded user=%s', user.pk)
        return Response(session_payload(user, request))


class MeView(APIView):
    def get(self, request):
        return Response(ProfileSerializer(request.user.profile, context={'request': request}).data)

    def patch(self, request):
        serializer = ProfileSerializer(
            request.user.profile,
            data=request.data,
            partial=True,
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class ProfilePictureView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        upload = request.FILES.get('photo')
        if upload is None:
            return Response({'photo': ['Choose a photo to upload.']}, status=status.HTTP_400_BAD_REQUEST)
        try:
            content = process_profile_photo(upload)
        except ImageRejected as exc:
            return Response({'photo': [str(exc)]}, status=status.HTTP_400_BAD_REQUEST)

        profile = request.user.profile
        previous_name = profile.profile_picture.name
        profile.profile_picture.save('photo.jpg', content, save=False)
        profile.save(update_fields=['profile_picture'])
        if previous_name and previous_name != profile.profile_picture.name:
            profile.profile_picture.storage.delete(previous_name)
        return Response(ProfileSerializer(profile, context={'request': request}).data)

    def delete(self, request):
        profile = request.user.profile
        delete_stored_file(profile.profile_picture)
        profile.profile_picture = None
        profile.save(update_fields=['profile_picture'])
        return Response(ProfileSerializer(profile, context={'request': request}).data)


class UsernameCheckView(APIView):
    throttle_scope = 'username_check'

    def get(self, request):
        username = normalize_username(request.query_params.get('username'))
        if not username or not USERNAME_PATTERN.match(username):
            return Response({'username': username, 'available': False, 'reason': USERNAME_RULE_MESSAGE})
        problem = username_problem(username, exclude_pk=request.user.profile.pk)
        return Response({'username': username, 'available': problem is None, 'reason': problem})


class ContactSearchView(APIView):
    throttle_scope = 'contact_search'

    def get(self, request):
        query = request.query_params.get('q', '').strip()[:150]
        profile = self._find(query)
        if profile is None or profile.user_id == request.user.pk:
            return Response({'results': []})
        return Response({'results': [profile_summary(profile, request)]})

    @staticmethod
    def _find(query):
        if not query:
            return None
        discoverable = Profile.objects.filter(discoverable=True).select_related('user')
        if query.startswith('@'):
            username = normalize_username(query)
            if not USERNAME_PATTERN.match(username):
                return None
            return discoverable.filter(username=username).first()
        if '@' in query:
            return discoverable.filter(user__email=query.lower()).first()
        if query.startswith('+'):
            try:
                phone = normalize_phone(query)
            except ValidationError:
                return None
            return discoverable.filter(phone_number=phone).first()
        username = normalize_username(query)
        if not USERNAME_PATTERN.match(username):
            return None
        return discoverable.filter(username=username).first()


class PushTokenView(APIView):
    def post(self, request):
        serializer = PushTokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        PushToken.objects.update_or_create(
            token=data['token'],
            defaults={'user': request.user, 'platform': data['platform']},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

    def delete(self, request):
        serializer = PushTokenDeleteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        PushToken.objects.filter(user=request.user, token=serializer.validated_data['token']).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


def delete_account(user):
    logger.info('account.delete requested user=%s', user.pk)
    revoke_sessions(user.pk)
    user.delete()


class AccountDeleteView(APIView):
    def post(self, request):
        password = str(request.data.get('password', ''))
        if not request.user.check_password(password):
            return Response(
                {'password': ['Password is incorrect.']},
                status=status.HTTP_400_BAD_REQUEST,
            )
        delete_account(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AccountExportView(WriteScopedThrottleMixin, APIView):
    throttle_scope = 'account_export'

    def post(self, request):
        password = str(request.data.get('password', ''))
        if not request.user.check_password(password):
            return Response(
                {'password': ['Password is incorrect.']},
                status=status.HTTP_400_BAD_REQUEST,
            )
        payload = json.dumps(build_user_export(request.user), cls=DjangoJSONEncoder, indent=2, ensure_ascii=False)
        response = HttpResponse(payload, content_type='application/json; charset=utf-8')
        response['Content-Disposition'] = 'attachment; filename="bridgesign-data.json"'
        response['Cache-Control'] = 'no-store'
        return response


class AccountDeleteWebView(WriteScopedThrottleMixin, APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'auth_login'
    parser_classes = [FormParser, MultiPartParser]
    renderer_classes = [TemplateHTMLRenderer]
    template_name = 'common/delete_account.html'

    def get(self, request):
        return Response({})

    def post(self, request):
        email = str(request.data.get('email', '')).strip()
        password = str(request.data.get('password', ''))
        user = authenticate(request, username=email, password=password) if email and password else None
        if user is None or not user.is_active:
            return Response(
                {'email': email, 'error': 'Email or password is incorrect.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        delete_account(user)
        return Response({'deleted': True})
