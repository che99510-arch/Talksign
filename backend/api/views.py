import logging
import random
import re
import string

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.utils import timezone
from datetime import timedelta
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .images import ImageRejected, process_profile_photo
from .models import OTPChallenge, UserProfile
from .phone import normalize_phone
from .serializers import (
    FeedbackReportSerializer,
    LoginSerializer,
    RegisterSerializer,
    UserSerializer,
    normalize_username,
    username_problem,
)


User = get_user_model()
logger = logging.getLogger(__name__)

OTP_EXPIRY_MINUTES = 10

CLIPS = {
    'hello': 'clip_hello',
    'thanks': 'clip_thanks',
    'help': 'clip_help',
    'thank you': 'clip_thanks',
    'good morning': 'clip_good_morning',
}


def _generate_otp():
    return ''.join(random.choices(string.digits, k=6))


def user_response(user):
    identity = user.email or user.username
    profile = UserProfile.objects.filter(user=user).first()
    name = (
        profile.full_name
        if profile and profile.full_name
        else user.get_full_name() or identity.split('@')[0]
    )
    return {
        'userId': identity,
        'name': name,
        'email': user.email,
        'phoneNumber': profile.phone_number if profile else None,
        'photoUrl': profile.photo_url if profile else '',
    }


def session_response(user, is_new_user=False):
    refresh = RefreshToken.for_user(user)
    return {
        **user_response(user),
        'accessToken': str(refresh.access_token),
        'refreshToken': str(refresh),
        'isNewUser': is_new_user,
    }


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

class HealthView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, _request):
        return Response({'ok': True})


# ---------------------------------------------------------------------------
# OTP — phone-number based authentication (WhatsApp style)
# ---------------------------------------------------------------------------

class OTPRequestView(APIView):
    """
    POST /v1/auth/otp/request
    Body: { "phoneNumber": "+447911123456" }

    Generates a 6-digit OTP, stores it, and prints it to the server console
    (swap the print for an SMS gateway call when ready).
    """
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'auth_otp_request'

    def post(self, request):
        phone_value = request.data.get('phoneNumber') or request.data.get('phone_number')
        try:
            phone = normalize_phone(phone_value)
        except ValidationError as exc:
            return Response({'error': exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)
        if not phone:
            return Response({'error': 'Phone number is required.'}, status=status.HTTP_400_BAD_REQUEST)

        # Invalidate any pending (unused, unexpired) challenges for this number
        OTPChallenge.objects.filter(
            phone_number=phone,
            used=False,
            expires_at__gt=timezone.now(),
        ).update(used=True)

        code = _generate_otp()
        expires_at = timezone.now() + timedelta(minutes=OTP_EXPIRY_MINUTES)
        OTPChallenge.objects.create(
            phone_number=phone,
            code=code,
            expires_at=expires_at,
        )

        # ----------------------------------------------------------------
        # TODO: replace this print with your SMS gateway call, e.g. Twilio:
        #   client.messages.create(to=phone, from_=TWILIO_NUMBER, body=f'Your TokSign code is {code}')
        # ----------------------------------------------------------------
        logger.info('OTP for %s: %s  (expires in %d min)', phone, code, OTP_EXPIRY_MINUTES)
        print(f'\n========================================')
        print(f'  TokSign OTP for {phone}: {code}')
        print(f'  Expires in {OTP_EXPIRY_MINUTES} minutes')
        print(f'========================================\n')

        return Response({'sent': True, 'expiresInMinutes': OTP_EXPIRY_MINUTES})


class OTPVerifyView(APIView):
    """
    POST /v1/auth/otp/verify
    Body: { "phoneNumber": "+447911123456", "code": "123456" }

    Returns a JWT + isNewUser flag.
    isNewUser=true  → client must call /v1/auth/profile/setup before entering the app.
    isNewUser=false → go straight to the dashboard.
    """
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'auth_otp_verify'

    def post(self, request):
        phone_value = request.data.get('phoneNumber') or request.data.get('phone_number')
        code = str(request.data.get('code', '')).strip()

        try:
            phone = normalize_phone(phone_value)
        except ValidationError as exc:
            return Response({'error': exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)
        if not phone:
            return Response({'error': 'Phone number is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if not code or len(code) != 6:
            return Response({'error': 'Enter the 6-digit code.'}, status=status.HTTP_400_BAD_REQUEST)

        challenge = (
            OTPChallenge.objects
            .filter(phone_number=phone, used=False, expires_at__gt=timezone.now())
            .order_by('-created_at')
            .first()
        )

        if challenge is None or challenge.code != code:
            logger.warning('otp.verify failed for %s', phone)
            return Response(
                {'error': 'Invalid or expired code. Please request a new one.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        # Mark used immediately so it cannot be replayed
        challenge.used = True
        challenge.save(update_fields=['used'])

        # Find or create the user keyed by phone number
        profile = UserProfile.objects.filter(phone_number=phone).select_related('user').first()
        is_new_user = profile is None

        if is_new_user:
            with transaction.atomic():
                user = User.objects.create_user(
                    username=phone,
                    email='',
                    password=None,  # no password — OTP is the credential
                )
                UserProfile.objects.create(
                    user=user,
                    phone_number=phone,
                    full_name='',
                    photo_url='',
                )
        else:
            user = profile.user

        logger.info('otp.verify succeeded for %s (new=%s)', phone, is_new_user)
        return Response(session_response(user, is_new_user=is_new_user))


class ProfileSetupView(APIView):
    """
    POST /v1/auth/profile/setup
    Headers: Authorization: Bearer <token>
    Body: { "fullName": "Ada Lovelace", "photoUrl": "data:image/jpeg;base64,..." }

    Called once after first OTP verification. Saves name and optional photo.
    Idempotent — safe to call again if the user wants to update later.
    """
    throttle_scope = 'auth_profile_setup'

    def post(self, request):
        full_name = str(request.data.get('fullName') or '').strip()
        photo_url = str(request.data.get('photoUrl') or '').strip()

        if not full_name:
            return Response({'error': 'Full name is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(full_name) > 150:
            return Response({'error': 'Name must be 150 characters or fewer.'}, status=status.HTTP_400_BAD_REQUEST)

        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        profile.full_name = full_name
        if photo_url:
            profile.photo_url = photo_url
        profile.save(update_fields=['full_name', 'photo_url'])

        logger.info('profile.setup completed for user %s', request.user.pk)
        return Response(user_response(request.user))


# ---------------------------------------------------------------------------
# Current user
# ---------------------------------------------------------------------------

class CurrentUserView(APIView):
    def get(self, request):
        return Response(user_response(request.user))


# ---------------------------------------------------------------------------
# Legacy email/password auth — kept so existing test accounts still work
# during the migration window. Remove once all users are on OTP.
# ---------------------------------------------------------------------------

class EmailLoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'auth_login'

    def post(self, request):
        logger.info('auth.login request received')
        email = str(request.data.get('email', '')).strip().lower()
        password = str(request.data.get('password', ''))
        user = authenticate(request, username=email, password=password)
        if user is None:
            logger.warning('auth.login rejected: invalid credentials')
            return Response(
                {'error': 'invalid credentials'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        logger.info('auth.login succeeded')
        return Response(session_response(user))


class EmailRegisterView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'auth_register'

    def post(self, request):
        logger.info('auth.register request received')
        email = str(request.data.get('email', '')).strip().lower()
        password = str(request.data.get('password', ''))
        full_name = str(
            request.data.get('fullName') or request.data.get('name') or ''
        ).strip()
        phone_value = request.data.get('phoneNumber') or request.data.get('phone')
        try:
            validate_email(email)
        except ValidationError:
            return Response(
                {'error': 'valid email required'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(email) > 150:
            return Response(
                {'error': 'email must be 150 characters or fewer'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(full_name) > 150:
            return Response(
                {'error': 'name must be 150 characters or fewer'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            phone = normalize_phone(phone_value)
        except ValidationError as exc:
            return Response(
                {'error': exc.messages[0]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not full_name:
            return Response(
                {'error': 'full name required'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not phone:
            return Response(
                {'error': 'phone number required'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        candidate = User(username=email, email=email)
        try:
            validate_password(password, user=candidate)
        except ValidationError as exc:
            return Response(
                {'error': 'invalid password', 'detail': exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if User.objects.filter(email__iexact=email).exists():
            return Response(
                {'error': 'account already exists'},
                status=status.HTTP_409_CONFLICT,
            )
        if phone and UserProfile.objects.filter(phone_number=phone).exists():
            return Response(
                {'error': 'phone number already in use'},
                status=status.HTTP_409_CONFLICT,
            )
        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    username=email,
                    email=email,
                    password=password,
                )
                UserProfile.objects.create(
                    user=user,
                    full_name=full_name,
                    phone_number=phone,
                )
        except IntegrityError:
            return Response(
                {'error': 'email or phone number already in use'},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(session_response(user), status=status.HTTP_201_CREATED)


# ---------------------------------------------------------------------------
# Translation & feedback
# ---------------------------------------------------------------------------

class TextToSignView(APIView):
    def post(self, request):
        text = str(request.data.get('text', '')).lower()
        words = re.sub(r'[^\w\s]', '', text).strip().split()
        clips = []
        unknown = []
        index = 0
        while index < len(words):
            phrase = ' '.join(words[index:index + 2])
            if phrase in CLIPS:
                clips.append(CLIPS[phrase])
                index += 2
            elif words[index] in CLIPS:
                clips.append(CLIPS[words[index]])
                index += 1
            else:
                unknown.append(words[index])
                index += 1
        return Response({'clips': clips, 'unknown': unknown})


class FeedbackView(APIView):
    def post(self, request):
        serializer = FeedbackReportSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {'error': 'invalid feedback', 'detail': serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer.save(user=request.user)
        return Response({'saved': True}, status=status.HTTP_201_CREATED)


# ---------------------------------------------------------------------------
# Communication-profile auth (/api/auth/*)
# ---------------------------------------------------------------------------

def _profile_for(user):
    profile, _ = UserProfile.objects.get_or_create(user=user)
    return profile


def _token_pair(user):
    refresh = RefreshToken.for_user(user)
    return {'access': str(refresh.access_token), 'refresh': str(refresh)}


def _username_for_identifier(identifier):
    value = identifier.strip()
    if '@' in value:
        return value.lower()
    try:
        phone = normalize_phone(value)
    except ValidationError:
        return None
    profile = UserProfile.objects.select_related('user').filter(phone_number=phone).first()
    return profile.user.username if profile else None


class ApiRegisterView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'auth_register'

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    username=data['email'],
                    email=data['email'],
                    password=data['password'],
                )
                profile = UserProfile.objects.create(
                    user=user,
                    full_name=data['full_name'].strip(),
                    phone_number=data.get('phone_number'),
                )
        except IntegrityError:
            return Response(
                {'detail': 'An account with these details already exists.'},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(
            {'user': UserSerializer(profile).data, **_token_pair(user)},
            status=status.HTTP_201_CREATED,
        )


class ApiLoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = 'auth_login'

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        username = _username_for_identifier(serializer.validated_data['identifier'])
        user = (
            authenticate(
                request,
                username=username,
                password=serializer.validated_data['password'],
            )
            if username
            else None
        )
        if user is None:
            logger.warning('api.login rejected')
            return Response(
                {'detail': 'Incorrect email/phone or password.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        return Response({'user': UserSerializer(_profile_for(user)).data, **_token_pair(user)})


class ApiMeView(APIView):
    def get(self, request):
        return Response(UserSerializer(_profile_for(request.user), context={'request': request}).data)

    def patch(self, request):
        profile = _profile_for(request.user)
        serializer = UserSerializer(profile, data=request.data, partial=True, context={'request': request})
        serializer.is_valid(raise_exception=True)
        try:
            serializer.save()
        except IntegrityError:
            return Response({'username': ['That username is already taken.']}, status=status.HTTP_400_BAD_REQUEST)
        return Response(serializer.data)


class ApiUsernameCheckView(APIView):
    def get(self, request):
        username = normalize_username(request.query_params.get('username'))
        if not username:
            return Response({'username': '', 'available': False, 'reason': 'Enter a username.'})
        problem = username_problem(username, exclude_pk=_profile_for(request.user).pk)
        return Response({'username': username, 'available': problem is None, 'reason': problem})


class ApiProfilePictureView(APIView):
    def post(self, request):
        upload = request.FILES.get('photo')
        if upload is None:
            return Response({'photo': ['Choose a photo to upload.']}, status=status.HTTP_400_BAD_REQUEST)
        try:
            content = process_profile_photo(upload)
        except ImageRejected as exc:
            return Response({'photo': [str(exc)]}, status=status.HTTP_400_BAD_REQUEST)

        profile = _profile_for(request.user)
        previous = profile.profile_picture.name if profile.profile_picture else None
        profile.profile_picture.save('photo.jpg', content, save=True)
        if previous:
            profile.profile_picture.storage.delete(previous)
        return Response(UserSerializer(profile, context={'request': request}).data)

    def delete(self, request):
        profile = _profile_for(request.user)
        if profile.profile_picture:
            profile.profile_picture.storage.delete(profile.profile_picture.name)
            profile.profile_picture = None
            profile.save(update_fields=['profile_picture'])
        return Response(UserSerializer(profile, context={'request': request}).data)
