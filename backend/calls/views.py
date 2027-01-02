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

from chat.models import Conversation, Participant

from .interpreter import interpreter_payload, notify_interpreter_requested, publish_interpreter
from .media import media_provider
from .models import (
    GROUP_CALL_MAX_PARTICIPANTS,
    CallActionRejected,
    CallLog,
    GroupCall,
    GroupCallParticipant,
    InterpreterRequest,
    user_on_call,
)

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
    for call in GroupCall.expire_alone():
        publish_group_call(call)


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
            ).exists() or GroupCallParticipant.objects.filter(
                user_id__in=[user.pk, callee_id],
                left_at__isnull=True,
                call__status=GroupCall.Status.ACTIVE,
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


def group_call_payload(call):
    return {
        'id': call.pk,
        'conversation_id': call.conversation_id,
        'media': call.media,
        'status': call.status,
        'started_by_id': call.started_by_id,
        'created_at': call.created_at,
        'ended_at': call.ended_at,
        'max_participants': GROUP_CALL_MAX_PARTICIPANTS,
        'participants': [
            {'id': p.user_id, 'display_name': p.user.profile.display_name or p.user.profile.full_name}
            for p in call.live_participants()
        ],
    }


def publish_group_call(call, *, ring=False):
    payload = group_call_payload(call)
    member_ids = list(Participant.objects.filter(conversation_id=call.conversation_id).values_list('user_id', flat=True))
    for user_id in member_ids:
        publish_user(user_id, 'group_call.updated', payload)
    if ring:
        for user_id in member_ids:
            if user_id != call.started_by_id:
                publish_user(user_id, 'group_call.ringing', payload)


def member_group_calls(user):
    return GroupCall.objects.filter(conversation__participants__user=user).select_related('conversation')


class GroupCallCreateSerializer(serializers.Serializer):
    conversation_id = serializers.IntegerField()
    media = serializers.ChoiceField(choices=CallLog.Media.choices, default=CallLog.Media.AUDIO)


class GroupCallListView(WriteScopedThrottleMixin, APIView):
    throttle_scope = 'call_start'

    def get(self, request):
        expire_unanswered_calls()
        calls = member_group_calls(request.user).filter(status=GroupCall.Status.ACTIVE)
        return Response({'results': [group_call_payload(call) for call in calls[:50]]})

    def post(self, request):
        serializer = GroupCallCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        expire_unanswered_calls()
        user = request.user
        conversation = get_object_or_404(
            Conversation.objects.filter(participants__user=user),
            pk=serializer.validated_data['conversation_id'],
        )
        if conversation.kind != Conversation.Kind.GROUP:
            raise serializers.ValidationError({'conversation_id': ['Group calls are only for groups.']})

        with transaction.atomic():
            Conversation.objects.select_for_update().get(pk=conversation.pk)
            existing = GroupCall.objects.filter(conversation=conversation, status=GroupCall.Status.ACTIVE).first()
            if existing is not None:
                return Response(group_call_payload(existing))
            if user_on_call(user):
                return Response({'detail': 'You are already on a call.'}, status=status.HTTP_409_CONFLICT)
            call = GroupCall.objects.create(
                conversation=conversation,
                started_by=user,
                media=serializer.validated_data['media'],
            )
            call.participants.create(user=user)
            publish_group_call(call, ring=True)
        notify_users(
            Participant.objects.filter(conversation=conversation).exclude(user=user).values_list('user_id', flat=True),
            title='BridgeSign',
            body='Group call started',
            data={'type': 'group_call', 'call_id': call.pk, 'conversation_id': conversation.pk},
        )
        logger.info('calls.group_started call=%s conversation=%s', call.pk, conversation.pk)
        return Response(group_call_payload(call), status=status.HTTP_201_CREATED)


class GroupCallDetailView(APIView):
    def get(self, request, pk):
        call = get_object_or_404(member_group_calls(request.user), pk=pk)
        return Response(group_call_payload(call))


class GroupCallActionView(APIView):
    action = None

    def post(self, request, pk):
        expire_unanswered_calls()
        with transaction.atomic():
            call = get_object_or_404(
                GroupCall.objects.select_for_update().filter(conversation__participants__user=request.user),
                pk=pk,
            )
            try:
                getattr(call, self.action)(request.user)
            except CallActionRejected as exc:
                return Response({'detail': str(exc)}, status=exc.status_code)
            publish_group_call(call)
        logger.info('calls.group_%s call=%s', self.action, call.pk)
        return Response(group_call_payload(call))


class GroupCallMediaTokenView(APIView):
    def post(self, request, pk):
        call = get_object_or_404(member_group_calls(request.user), pk=pk)
        if call.status != GroupCall.Status.ACTIVE or not call.is_live_for(request.user):
            return Response(
                {'detail': 'Join the call before connecting its media.'},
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
            room=f'group-call-{call.pk}',
            identity=f'user-{request.user.pk}',
            name=profile.display_name or profile.full_name,
        )
        return Response({'url': credentials.url, 'token': credentials.token, 'room': credentials.room})



class CallInterpreterView(APIView):
    def get(self, request, pk):
        call = get_object_or_404(my_calls(request.user), pk=pk)
        latest = call.interpreter_requests.first()
        return Response({'request': interpreter_payload(latest) if latest else None})

    def post(self, request, pk):
        call = get_object_or_404(my_calls(request.user), pk=pk)
        try:
            interpreter_request = InterpreterRequest.request_for(call, request.user)
        except CallActionRejected as exc:
            return Response({'detail': str(exc)}, status=exc.status_code)
        publish_interpreter(interpreter_request)
        notify_interpreter_requested(interpreter_request)
        logger.info('calls.interpreter_requested call=%s request=%s', call.pk, interpreter_request.pk)
        return Response(interpreter_payload(interpreter_request), status=status.HTTP_201_CREATED)


class InterpreterActionView(APIView):
    action = None

    def post(self, request, pk):
        interpreter_request = get_object_or_404(InterpreterRequest.objects.select_related('call'), pk=pk)
        get_object_or_404(my_calls(request.user), pk=interpreter_request.call_id)
        try:
            getattr(interpreter_request, self.action)(request.user)
        except CallActionRejected as exc:
            return Response({'detail': str(exc)}, status=exc.status_code)
        publish_interpreter(interpreter_request)
        logger.info('calls.interpreter_%s request=%s', self.action, interpreter_request.pk)
        return Response(interpreter_payload(interpreter_request))
