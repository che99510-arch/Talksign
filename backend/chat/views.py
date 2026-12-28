import logging

from django.db import transaction
from django.db.models import Count, F, Max, Prefetch, Q
from django.db.models.functions import Greatest
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Profile
from accounts.push import notify_users
from common.media import media_response
from common.realtime import publish_room, publish_user
from common.throttling import WriteScopedThrottleMixin

from .models import Conversation, Message, Participant
from .serializers import (
    ConversationCreateSerializer,
    GroupMembersSerializer,
    MessageCreateSerializer,
    conversation_payload,
    message_event_payload,
    message_payload,
)

logger = logging.getLogger(__name__)

PEER_UNAVAILABLE = 'That person cannot be added to a conversation.'
GROUP_ONLY = 'Only groups have members to manage.'
GROUP_FULL = 'A group can have at most 21 members.'
GROUP_MAX_MEMBERS = 21
NOT_GROUP_CREATOR = 'Only the group creator can remove other members.'


def member_conversations(user):
    return Conversation.objects.filter(participants__user=user)


def publish_conversation_changed(conversation):
    for user_id in conversation.participants.values_list('user_id', flat=True):
        publish_user(user_id, 'conversation.updated', {'conversation_id': conversation.pk})


def member_messages(user):
    return Message.objects.filter(conversation__participants__user=user)


def direct_key(first_id, second_id):
    low, high = sorted((first_id, second_id))
    return f'{low}:{high}'


def discoverable_profiles(user_ids, exclude_user):
    profiles = list(
        Profile.objects.select_related('user').filter(user_id__in=user_ids, discoverable=True)
    )
    if len(profiles) != len(set(user_ids)) or any(p.user_id == exclude_user.pk for p in profiles):
        return None
    return profiles


class ConversationListView(APIView):
    def get(self, request):
        conversations = list(
            member_conversations(request.user)
            .annotate(
                unread_count=Count(
                    'messages',
                    filter=Q(messages__id__gt=F('participants__last_read_id')) & ~Q(messages__sender=request.user),
                    distinct=True,
                ),
                last_message_id=Max('messages__id'),
            )
            .prefetch_related(Prefetch('participants', queryset=Participant.objects.select_related('user__profile')))
            .order_by('-updated_at', '-id')[:100]
        )
        last_messages = Message.objects.in_bulk([c.last_message_id for c in conversations if c.last_message_id])
        results = [
            conversation_payload(
                conversation,
                request.user,
                request,
                unread_count=conversation.unread_count,
                last_message=last_messages.get(conversation.last_message_id),
            )
            for conversation in conversations
        ]
        return Response({'results': results})

    def post(self, request):
        serializer = ConversationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if data['kind'] == Conversation.Kind.DIRECT:
            return self._create_direct(request, data['user_id'])
        return self._create_group(request, data['title'], data['user_ids'])

    def _create_direct(self, request, peer_id):
        user = request.user
        if peer_id == user.pk or not discoverable_profiles([peer_id], user):
            return Response({'user_id': [PEER_UNAVAILABLE]}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            conversation, created = Conversation.objects.get_or_create(
                direct_key=direct_key(user.pk, peer_id),
                defaults={'kind': Conversation.Kind.DIRECT, 'created_by': user},
            )
            if created:
                Participant.objects.bulk_create([
                    Participant(conversation=conversation, user=user),
                    Participant(conversation=conversation, user_id=peer_id),
                ])
                publish_conversation_changed(conversation)
        return Response(
            conversation_payload(conversation, user, request),
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def _create_group(self, request, title, user_ids):
        user = request.user
        if len(set(user_ids)) != len(user_ids) or discoverable_profiles(user_ids, user) is None:
            return Response({'user_ids': [PEER_UNAVAILABLE]}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            conversation = Conversation.objects.create(
                kind=Conversation.Kind.GROUP,
                title=title,
                created_by=user,
            )
            Participant.objects.bulk_create(
                [Participant(conversation=conversation, user=user)]
                + [Participant(conversation=conversation, user_id=uid) for uid in user_ids]
            )
            publish_conversation_changed(conversation)
        logger.info('chat.group created conversation=%s members=%s', conversation.pk, len(user_ids) + 1)
        return Response(conversation_payload(conversation, user, request), status=status.HTTP_201_CREATED)


class ConversationDetailView(APIView):
    def get(self, request, pk):
        conversation = get_object_or_404(member_conversations(request.user), pk=pk)
        return Response(conversation_payload(conversation, request.user, request))


class ConversationMembersView(APIView):
    def post(self, request, pk):
        user = request.user
        conversation = get_object_or_404(member_conversations(user), pk=pk)
        if conversation.kind != Conversation.Kind.GROUP:
            return Response({'detail': GROUP_ONLY}, status=status.HTTP_400_BAD_REQUEST)
        serializer = GroupMembersSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        existing = set(conversation.participants.values_list('user_id', flat=True))
        new_ids = set(serializer.validated_data['user_ids']) - existing
        if len(existing) + len(new_ids) > GROUP_MAX_MEMBERS:
            return Response({'user_ids': [GROUP_FULL]}, status=status.HTTP_400_BAD_REQUEST)
        if new_ids and discoverable_profiles(new_ids, user) is None:
            return Response({'user_ids': [PEER_UNAVAILABLE]}, status=status.HTTP_400_BAD_REQUEST)

        if new_ids:
            with transaction.atomic():
                Participant.objects.bulk_create(
                    [Participant(conversation=conversation, user_id=uid) for uid in new_ids],
                    ignore_conflicts=True,
                )
                conversation.save(update_fields=['updated_at'])
                publish_conversation_changed(conversation)
            logger.info('chat.group members added conversation=%s count=%s', conversation.pk, len(new_ids))
        return Response(conversation_payload(conversation, user, request))


class ConversationMemberView(APIView):
    def delete(self, request, pk, user_id):
        user = request.user
        conversation = get_object_or_404(member_conversations(user), pk=pk)
        conversation_id = conversation.pk
        if conversation.kind != Conversation.Kind.GROUP:
            return Response({'detail': GROUP_ONLY}, status=status.HTTP_400_BAD_REQUEST)
        participant = get_object_or_404(conversation.participants, user_id=user_id)

        leaving = user_id == user.pk
        if not leaving and conversation.created_by_id != user.pk:
            return Response({'detail': NOT_GROUP_CREATOR}, status=status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            participant.delete()
            remaining = list(conversation.participants.order_by('joined_at', 'pk'))
            if remaining:
                if conversation.created_by_id in (None, user_id):
                    conversation.created_by = remaining[0].user
                conversation.save(update_fields=['created_by', 'updated_at'])
                publish_conversation_changed(conversation)
            else:
                conversation.delete()
            publish_user(user_id, 'conversation.updated', {'conversation_id': conversation_id})
        logger.info('chat.group member removed conversation=%s leaving=%s', conversation_id, leaving)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MessageListView(WriteScopedThrottleMixin, APIView):
    throttle_scope = 'message_send'

    def get(self, request, pk):
        conversation = get_object_or_404(member_conversations(request.user), pk=pk)
        limit = self._limit(request.query_params.get('limit'))
        messages = Message.objects.filter(conversation=conversation)
        before = request.query_params.get('before')
        if before:
            messages = messages.filter(id__lt=self._int(before, 'before'))
        page = list(messages.order_by('-id')[:limit + 1])
        has_more = len(page) > limit
        page = page[:limit]
        next_before = page[-1].pk if has_more else None
        return Response({
            'results': [message_payload(m, request.user, request) for m in page],
            'next_before': next_before,
        })

    def post(self, request, pk):
        conversation = get_object_or_404(member_conversations(request.user), pk=pk)
        serializer = MessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        upload = data.get('file')
        with transaction.atomic():
            message = Message.objects.create(
                conversation=conversation,
                sender=request.user,
                kind=data['kind'],
                body=data['body'],
                media=upload,
                mime_type=data.get('mime_type', ''),
                byte_size=upload.size if upload is not None else None,
                duration_ms=data.get('duration_ms'),
            )
            conversation.save(update_fields=['updated_at'])
            publish_room(conversation.pk, 'message.created', message_event_payload(message))
            publish_conversation_changed(conversation)
        notify_users(
            conversation.participants.exclude(user=request.user).values_list('user_id', flat=True),
            title='BridgeSign',
            body='New message',
            data={'type': 'message', 'conversation_id': conversation.pk},
        )
        return Response(message_payload(message, request.user, request), status=status.HTTP_201_CREATED)

    @staticmethod
    def _int(value, name):
        try:
            return int(value)
        except (TypeError, ValueError):
            raise serializers.ValidationError({name: ['Enter a whole number.']})

    def _limit(self, value):
        if value in (None, ''):
            return 30
        return min(max(self._int(value, 'limit'), 1), 100)


class MessageSearchView(APIView):
    def get(self, request, pk):
        conversation = get_object_or_404(member_conversations(request.user), pk=pk)
        term = request.query_params.get('q', '').strip()[:100]
        if not term:
            raise serializers.ValidationError({'q': ['Enter a word or phrase to search for.']})
        messages = (
            Message.objects.filter(
                conversation=conversation,
                kind__in=[Message.Kind.TEXT, Message.Kind.AAC_SPEECH],
                body__icontains=term,
            )
            .order_by('-id')[:30]
        )
        return Response({'results': [message_payload(m, request.user, request) for m in messages]})


class ConversationReadView(APIView):
    def post(self, request, pk):
        conversation = get_object_or_404(member_conversations(request.user), pk=pk)
        latest = conversation.messages.aggregate(latest=Max('id'))['latest'] or 0
        Participant.objects.filter(conversation=conversation, user=request.user).update(
            last_read_id=Greatest(F('last_read_id'), latest),
        )
        publish_room(conversation.pk, 'read.updated', {'user_id': request.user.pk, 'last_read_id': latest})
        publish_user(request.user.pk, 'conversation.updated', {'conversation_id': conversation.pk})
        return Response({'last_read_id': latest})


class MessageDetailView(APIView):
    def delete(self, request, pk):
        message = get_object_or_404(member_messages(request.user), pk=pk)
        if message.sender_id != request.user.pk:
            return Response(
                {'detail': 'Only the sender can delete this message.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        conversation = message.conversation
        message_id = message.pk
        message.delete()
        publish_room(conversation.pk, 'message.deleted', {'id': message_id, 'conversation_id': conversation.pk})
        publish_conversation_changed(conversation)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MessageMediaView(APIView):
    def get(self, request, pk):
        message = get_object_or_404(member_messages(request.user), pk=pk)
        if not message.media:
            raise Http404
        response = media_response(request, message.media, message.mime_type)
        response['Cache-Control'] = 'private, no-store'
        return response
