import logging

from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Profile
from accounts.push import notify_users
from common.presence import is_online
from common.realtime import publish_user
from common.throttling import WriteScopedThrottleMixin

from .media import media_provider
from .models import CallActionRejected, CallLog

logger = logging.getLogger(__name__)

CALL_UNAVAILABLE = 'That person cannot be called.'


def peer_payload(profile):
    return {
        'id': profile.user_id,
        'display_name': profile.display_name or profile.full_name,
        'comm_mode': profile.comm_mode,
        'online': is_online(profile.user_id),
    }


def call_payload(call, user):
    other = call.callee if call.caller_id == user.pk else call.caller
    return {
        'id': call.pk,
        'caller_id': call.caller_id,
        'callee_id': call.callee_id,
        'direction': 'outgoing' if call.caller_id == user.pk else 'incoming',
        'media': call.media,
        'status': call.status,
        'created_at': call.created_at,
        'answered_at': call.answered_at,
        'ended_at': call.ended_at,
        'duration_seconds': call.duration_seconds,
        'peer': peer_payload(other.profile),
    }


def publish_call(call):
    for user in (call.caller, call.callee):
        publish_user(user.pk, 'call.updated', call_payload(call, user))


def expire_unanswered_calls():
    for call in CallLog.expire_unanswered():
        publish_call(call)


def my_calls(user):
    expire_unanswered_calls()
    return CallLog.objects.filter(Q(caller=user) | Q(callee=user)).select_related('caller__profile', 'callee__profile')


class CallCreateSerializer(serializers.Serializer):
    callee_id = serializers.IntegerField()
    media = serializers.ChoiceField(choices=CallLog.Media.choices, default=CallLog.Media.AUDIO)


class CallListView(WriteScopedThrottleMixin, APIView):
    throttle_scope = 'call_start'

    def get(self, request):
        calls = my_calls(request.user)
        status_value = request.query_params.get('status')
        if status_value:
            if status_value not in CallLog.Status.values:
                raise serializers.ValidationError({'status': ['Unknown call status.']})
            calls = calls.filter(status=status_value)
        direction = request.query_params.get('direction')
        if direction == 'incoming':
            calls = calls.filter(callee=request.user)
        elif direction == 'outgoing':
            calls = calls.filter(caller=request.user)
        elif direction:
            raise serializers.ValidationError({'direction': ['Use incoming or outgoing.']})
        return Response({'results': [call_payload(c, request.user) for c in calls[:50]]})

    def post(self, request):
        serializer = CallCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        callee_id = serializer.validated_data['callee_id']
        user = request.user

        if callee_id == user.pk or not Profile.objects.filter(user_id=callee_id, discoverable=True).exists():
            return Response({'callee_id': [CALL_UNAVAILABLE]}, status=status.HTTP_400_BAD_REQUEST)

        expire_unanswered_calls()
        with transaction.atomic():
            busy = CallLog.objects.filter(
                Q(caller_id__in=[user.pk, callee_id]) | Q(callee_id__in=[user.pk, callee_id]),
                status__in=CallLog.ONGOING,
            ).exists()
            if busy:
                return Response(
                    {'detail': 'One of you is already on a call.'},
                    status=status.HTTP_409_CONFLICT,
                )
            call = CallLog.objects.create(caller=user, callee_id=callee_id, media=serializer.validated_data['media'])
            publish_call(call)
        notify_users(
            [callee_id],
            title='BridgeSign',
            body='Incoming call',
            data={'type': 'call', 'call_id': call.pk},
        )
        logger.info('calls.created call=%s', call.pk)
        return Response(call_payload(call, user), status=status.HTTP_201_CREATED)


class CallDetailView(APIView):
    def get(self, request, pk):
        call = get_object_or_404(my_calls(request.user), pk=pk)
        return Response(call_payload(call, request.user))


class CallActionView(APIView):
    action = None

    def post(self, request, pk):
        call = get_object_or_404(my_calls(request.user), pk=pk)
        try:
            getattr(call, self.action)(request.user)
        except CallActionRejected as exc:
            return Response({'detail': str(exc)}, status=exc.status_code)
        publish_call(call)
        logger.info('calls.%s call=%s', self.action, call.pk)
        return Response(call_payload(call, request.user))


class CallMediaTokenView(APIView):
    def post(self, request, pk):
        call = get_object_or_404(my_calls(request.user), pk=pk)
        if call.status != CallLog.Status.ACTIVE:
            return Response(
                {'detail': 'Media is available once the call is answered.'},
                status=status.HTTP_409_CONFLICT,
            )
        provider = media_provider()
        if provider is None:
            return Response(
                {'detail': 'Live media is not configured on this server.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        profile = request.user.profile
        credentials = provider.credentials(
            room=f'call-{call.pk}',
            identity=f'user-{request.user.pk}',
            name=profile.display_name or profile.full_name,
        )
        return Response({'url': credentials.url, 'token': credentials.token, 'room': credentials.room})
