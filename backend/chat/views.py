import logging

from django.db import transaction
from django.db.models import Count, Exists, F, Max, OuterRef, Prefetch, Q
from django.db.models.functions import Greatest
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Profile
from accounts.push import notify_users
from accounts.serializers import profile_summary
from common.media import media_response
from common.realtime import publish_room, publish_user
from common.throttling import WriteScopedThrottleMixin

from . import groups
from .expiry import expires_at_for, unexpired_q
from .history import history_cutoff
from .models import (
    PINNED_MESSAGE_LIMIT,
    Conversation,
    JoinRequest,
    Message,
    MessageReaction,
    Participant,
    Poll,
    PollOption,
    PollVote,
)
from .serializers import (
    ConversationCreateSerializer,
    GroupMembersSerializer,
    GroupSettingsSerializer,
    DisappearingSerializer,
    MessageCreateSerializer,
    MuteSerializer,
    PollCreateSerializer,
    PollVoteSerializer,
    ReactionSerializer,
    conversation_payload,
    file_url,
    hide_voters,
    message_event_payload,
    message_payload,
    poll_payload,
    reactions_payload,
)

logger = logging.getLogger(__name__)

PEER_UNAVAILABLE = 'That person cannot be added to a conversation.'
GROUP_ONLY = 'Only groups have members to manage.'
MESSAGE_PREFETCH = ('reactions', 'poll__options', 'poll__votes')


def member_conversations(user):
    return Conversation.objects.filter(participants__user=user)


def member_context(request, pk):
    conversation = get_object_or_404(member_conversations(request.user), pk=pk)
    return conversation, groups.my_participant(conversation, request.user)


def group_or_400(conversation):
    if conversation.kind != Conversation.Kind.GROUP:
        raise serializers.ValidationError({'detail': [GROUP_ONLY]})


def visible_messages(conversation, user):
    return Message.objects.filter(conversation=conversation, id__gt=history_cutoff(user)).filter(unexpired_q())


def with_reply_visibility(messages, user):
    return messages.select_related('reply_to').annotate(
        reply_visible=Exists(
            Message.objects.filter(pk=OuterRef('reply_to_id'), id__gt=history_cutoff(user)).filter(unexpired_q()),
        ),
    )


def member_messages(user):
    return Message.objects.filter(
        conversation__participants__user=user,
        id__gt=history_cutoff(user),
    ).filter(unexpired_q())


def resolve_reply(conversation, user, reply_to_id):
    if reply_to_id is None:
        return None
    reply_to = (
        visible_messages(conversation, user)
        .exclude(kind=Message.Kind.SYSTEM)
        .filter(pk=reply_to_id)
        .first()
    )
    if reply_to is None:
        raise serializers.ValidationError({'reply_to_id': ['That message is no longer available to reply to.']})
    return reply_to


def notify_new_message(conversation, sender):
    notify_users(
        conversation.participants
        .exclude(user=sender)
        .filter(Q(muted_until__isnull=True) | Q(muted_until__lte=timezone.now()))
        .values_list('user_id', flat=True),
        title='BridgeSign',
        body='New message',
        data={'type': 'message', 'conversation_id': conversation.pk},
    )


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
                    filter=Q(messages__id__gt=F('participants__last_read_id'))
                    & Q(messages__id__gt=F('participants__history_start_id'))
                    & ~Q(messages__sender=request.user)
                    & unexpired_q('messages__'),
                    distinct=True,
                ),
                last_message_id=Max(
                    'messages__id',
                    filter=Q(messages__id__gt=F('participants__history_start_id')) & unexpired_q('messages__'),
                ),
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
                groups.publish_changed(conversation)
        return Response(
            conversation_payload(conversation, user, request),
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def _create_group(self, request, title, user_ids):
        user = request.user
        if len(set(user_ids)) != len(user_ids) or discoverable_profiles(user_ids, user) is None:
            return Response({'user_ids': [PEER_UNAVAILABLE]}, status=status.HTTP_400_BAD_REQUEST)

        conversation = Conversation.objects.create(
            kind=Conversation.Kind.GROUP,
            title=title,
            created_by=user,
        )
        groups.create_group(conversation, user, user_ids)
        logger.info('chat.group created conversation=%s members=%s', conversation.pk, len(user_ids) + 1)
        return Response(conversation_payload(conversation, user, request), status=status.HTTP_201_CREATED)


class ConversationDetailView(APIView):
    def get(self, request, pk):
        conversation = get_object_or_404(member_conversations(request.user), pk=pk)
        return Response(conversation_payload(conversation, request.user, request))

    def patch(self, request, pk):
        conversation, me = member_context(request, pk)
        group_or_400(conversation)
        serializer = GroupSettingsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        groups.update_settings(conversation, request.user, me, serializer.validated_data)
        conversation.refresh_from_db()
        return Response(conversation_payload(conversation, request.user, request))


class ConversationIconView(APIView):
    def post(self, request, pk):
        conversation, me = member_context(request, pk)
        group_or_400(conversation)
        upload = request.FILES.get('image')
        if upload is None:
            raise serializers.ValidationError({'image': ['Choose a photo for the group.']})
        groups.set_icon(conversation, request.user, me, upload)
        conversation.refresh_from_db()
        return Response(conversation_payload(conversation, request.user, request))

    def delete(self, request, pk):
        conversation, me = member_context(request, pk)
        group_or_400(conversation)
        groups.clear_icon(conversation, request.user, me)
        conversation.refresh_from_db()
        return Response(conversation_payload(conversation, request.user, request))


class ConversationMembersView(APIView):
    def post(self, request, pk):
        user = request.user
        conversation, me = member_context(request, pk)
        group_or_400(conversation)
        serializer = GroupMembersSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user_ids = serializer.validated_data['user_ids']

        existing = set(conversation.participants.values_list('user_id', flat=True))
        new_ids = set(user_ids) - existing
        if new_ids and discoverable_profiles(new_ids, user) is None:
            return Response({'user_ids': [PEER_UNAVAILABLE]}, status=status.HTTP_400_BAD_REQUEST)

        added, requested = groups.add_people(conversation, user, me, user_ids)
        conversation.refresh_from_db()
        payload = conversation_payload(conversation, user, request)
        payload['requested'] = requested
        logger.info('chat.group members added conversation=%s added=%s requested=%s', conversation.pk, added, requested)
        return Response(payload)


class ConversationMemberView(APIView):
    def delete(self, request, pk, user_id):
        conversation, me = member_context(request, pk)
        group_or_400(conversation)
        if user_id == request.user.pk:
            groups.leave_group(conversation, request.user)
        elif not groups.remove_member(conversation, request.user, me, user_id):
            raise Http404
        return Response(status=status.HTTP_204_NO_CONTENT)


class ConversationAdminView(APIView):
    def put(self, request, pk, user_id):
        return self._set(request, pk, user_id, promote=True)

    def delete(self, request, pk, user_id):
        return self._set(request, pk, user_id, promote=False)

    def _set(self, request, pk, user_id, promote):
        conversation, me = member_context(request, pk)
        group_or_400(conversation)
        if not groups.set_admin(conversation, request.user, me, user_id, promote):
            raise Http404
        conversation.refresh_from_db()
        return Response(conversation_payload(conversation, request.user, request))


class DisappearingView(APIView):
    def put(self, request, pk):
        conversation, me = member_context(request, pk)
        serializer = DisappearingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        groups.set_disappearing(conversation, request.user, me, serializer.validated_data['seconds'])
        return Response(conversation_payload(conversation, request.user, request))


class ConversationMuteView(APIView):
    def put(self, request, pk):
        conversation, me = member_context(request, pk)
        serializer = MuteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        me.muted_until = groups.mute_until(serializer.validated_data['duration'])
        me.save(update_fields=['muted_until'])
        return Response({'muted_until': me.muted_until})


class ConversationInviteView(APIView):
    def get(self, request, pk):
        conversation, me = member_context(request, pk)
        group_or_400(conversation)
        if conversation.invite_admins_only and not groups.is_admin(me):
            raise PermissionDenied('Only admins can share the invite link.')
        return Response({'code': groups.ensure_invite_code(conversation)})


class ConversationInviteResetView(APIView):
    def post(self, request, pk):
        conversation, me = member_context(request, pk)
        group_or_400(conversation)
        groups.require_admin(me, 'Only admins can reset the invite link.')
        return Response({'code': groups.reset_invite_code(conversation)})


class InvitePreviewView(APIView):
    def get(self, request, code):
        conversation = get_object_or_404(Conversation, invite_code=code, kind=Conversation.Kind.GROUP)
        return Response({
            'id': conversation.pk,
            'title': conversation.title,
            'description': conversation.description,
            'icon_url': file_url(conversation.icon, request),
            'member_count': conversation.participants.count(),
            'approve_new_members': conversation.approve_new_members,
            'already_member': conversation.participants.filter(user=request.user).exists(),
        })


class InviteJoinView(APIView):
    def post(self, request, code):
        conversation = get_object_or_404(Conversation, invite_code=code, kind=Conversation.Kind.GROUP)
        result = groups.join_by_invite(conversation, request.user)
        conversation.refresh_from_db()
        payload = (
            conversation_payload(conversation, request.user, request)
            if result in ('joined', 'member') else None
        )
        return Response({'status': result, 'conversation': payload})


class JoinRequestListView(APIView):
    def get(self, request, pk):
        conversation, me = member_context(request, pk)
        group_or_400(conversation)
        groups.require_admin(me, 'Only admins can see join requests.')
        requests = JoinRequest.objects.filter(conversation=conversation).select_related('user__profile')
        return Response({
            'results': [
                {'user': profile_summary(r.user.profile, request), 'created_at': r.created_at}
                for r in requests
            ],
        })


class JoinRequestApproveView(APIView):
    def post(self, request, pk, user_id):
        conversation, me = member_context(request, pk)
        group_or_400(conversation)
        if not groups.approve_request(conversation, request.user, me, user_id):
            raise Http404
        conversation.refresh_from_db()
        return Response(conversation_payload(conversation, request.user, request))


class JoinRequestDenyView(APIView):
    def delete(self, request, pk, user_id):
        conversation, me = member_context(request, pk)
        group_or_400(conversation)
        if not groups.deny_request(conversation, me, user_id):
            raise Http404
        return Response(status=status.HTTP_204_NO_CONTENT)


class MessageListView(WriteScopedThrottleMixin, APIView):
    throttle_scope = 'message_send'

    def get(self, request, pk):
        conversation, _ = member_context(request, pk)
        limit = self._limit(request.query_params.get('limit'))
        messages = visible_messages(conversation, request.user)
        before = request.query_params.get('before')
        if before:
            messages = messages.filter(id__lt=self._int(before, 'before'))
        page = list(
            with_reply_visibility(messages, request.user).prefetch_related(*MESSAGE_PREFETCH).order_by('-id')[:limit + 1]
        )
        has_more = len(page) > limit
        page = page[:limit]
        next_before = page[-1].pk if has_more else None
        return Response({
            'results': [message_payload(m, request.user, request) for m in page],
            'next_before': next_before,
        })

    def post(self, request, pk):
        conversation, me = member_context(request, pk)
        serializer = MessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if conversation.send_admins_only and not groups.is_admin(me):
            raise PermissionDenied('Only admins can send messages in this group.')

        reply_to = resolve_reply(conversation, request.user, data.get('reply_to_id'))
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
                reply_to=reply_to,
                expires_at=expires_at_for(conversation, timezone.now()),
            )
            message.reply_visible = reply_to is not None
            conversation.save(update_fields=['updated_at'])
            publish_room(conversation.pk, 'message.created', message_event_payload(message))
            groups.publish_changed(conversation)
        notify_new_message(conversation, request.user)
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


class PollCreateView(WriteScopedThrottleMixin, APIView):
    throttle_scope = 'message_send'

    def post(self, request, pk):
        conversation, me = member_context(request, pk)
        serializer = PollCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if conversation.send_admins_only and not groups.is_admin(me):
            raise PermissionDenied('Only admins can send messages in this group.')

        reply_to = resolve_reply(conversation, request.user, data.get('reply_to_id'))
        with transaction.atomic():
            message = Message.objects.create(
                conversation=conversation,
                sender=request.user,
                kind=Message.Kind.POLL,
                body=data['question'],
                reply_to=reply_to,
                expires_at=expires_at_for(conversation, timezone.now()),
            )
            message.reply_visible = reply_to is not None
            poll = Poll.objects.create(
                message=message,
                question=data['question'],
                allow_multiple=data['allow_multiple'],
                anonymous=data['anonymous'],
            )
            PollOption.objects.bulk_create(
                PollOption(poll=poll, text=text, position=position)
                for position, text in enumerate(data['options'])
            )
            conversation.save(update_fields=['updated_at'])
            publish_room(conversation.pk, 'message.created', message_event_payload(message))
            groups.publish_changed(conversation)
        notify_new_message(conversation, request.user)
        return Response(message_payload(message, request.user, request), status=status.HTTP_201_CREATED)


def publish_poll_update(message, viewer_id):
    refreshed = Message.objects.select_related('poll').prefetch_related(*MESSAGE_PREFETCH).get(pk=message.pk)
    poll_data = poll_payload(refreshed)
    publish_room(
        message.conversation_id,
        'poll.updated',
        {'id': message.pk, 'conversation_id': message.conversation_id, 'poll': poll_data},
    )
    return hide_voters(poll_data, viewer_id)


class PollCloseView(APIView):
    def post(self, request, pk):
        message = get_object_or_404(member_messages(request.user), pk=pk, kind=Message.Kind.POLL)
        with transaction.atomic():
            poll = Poll.objects.select_for_update().get(message=message)
            if poll.closed_at is None:
                if message.sender_id != request.user.pk:
                    if message.conversation.kind != Conversation.Kind.GROUP:
                        raise PermissionDenied('Only the person who started this poll can close it.')
                    participant = Participant.objects.filter(conversation=message.conversation, user=request.user).first()
                    groups.require_admin(participant, 'Only the poll author or a group admin can close this poll.')
                poll.closed_at = timezone.now()
                poll.save(update_fields=['closed_at'])
                poll_data = publish_poll_update(message, request.user.pk)
            else:
                poll_data = hide_voters(poll_payload(message), request.user.pk)
        return Response({'poll': poll_data})


class PollVoteView(APIView):
    def put(self, request, pk):
        message = get_object_or_404(member_messages(request.user), pk=pk, kind=Message.Kind.POLL)
        serializer = PollVoteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        option_ids = sorted(set(serializer.validated_data['option_ids']))
        with transaction.atomic():
            poll = Poll.objects.select_for_update().get(message=message)
            if poll.closed_at is not None:
                return Response({'detail': 'This poll is closed.'}, status=status.HTTP_409_CONFLICT)
            if not poll.allow_multiple and len(option_ids) > 1:
                raise serializers.ValidationError({'option_ids': ['Choose only one option.']})
            valid_ids = set(poll.options.filter(pk__in=option_ids).values_list('pk', flat=True))
            if valid_ids != set(option_ids):
                raise serializers.ValidationError({'option_ids': ['Choose options from this poll.']})
            PollVote.objects.filter(poll=poll, user=request.user).delete()
            PollVote.objects.bulk_create(
                PollVote(poll=poll, option_id=option_id, user=request.user) for option_id in option_ids
            )
        return Response({'poll': publish_poll_update(message, request.user.pk)})


class MessageSearchView(APIView):
    def get(self, request, pk):
        conversation, _ = member_context(request, pk)
        term = request.query_params.get('q', '').strip()[:100]
        if not term:
            raise serializers.ValidationError({'q': ['Enter a word or phrase to search for.']})
        messages = (
            with_reply_visibility(visible_messages(conversation, request.user), request.user)
            .filter(
                kind__in=[Message.Kind.TEXT, Message.Kind.AAC_SPEECH],
                body__icontains=term,
            )
            .prefetch_related(*MESSAGE_PREFETCH)
            .order_by('-id')[:30]
        )
        return Response({'results': [message_payload(m, request.user, request) for m in messages]})


class ConversationReadView(APIView):
    def post(self, request, pk):
        conversation, _ = member_context(request, pk)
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
        if message.kind == Message.Kind.SYSTEM:
            raise PermissionDenied('System messages cannot be deleted.')
        if message.sender_id != request.user.pk:
            raise PermissionDenied('Only the sender can delete this message.')
        conversation = message.conversation
        message_id = message.pk
        was_pinned = message.pinned_at is not None
        message.delete()
        publish_room(conversation.pk, 'message.deleted', {'id': message_id, 'conversation_id': conversation.pk})
        if was_pinned:
            publish_pins_changed(conversation)
        groups.publish_changed(conversation)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MessageReactionView(APIView):
    def put(self, request, pk):
        message = get_object_or_404(member_messages(request.user), pk=pk)
        if message.kind == Message.Kind.SYSTEM:
            raise serializers.ValidationError({'detail': ['System messages cannot be reacted to.']})
        serializer = ReactionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        MessageReaction.objects.update_or_create(
            message=message,
            user=request.user,
            defaults={'emoji': serializer.validated_data['emoji']},
        )
        return self._publish_and_respond(message)

    def delete(self, request, pk):
        message = get_object_or_404(member_messages(request.user), pk=pk)
        MessageReaction.objects.filter(message=message, user=request.user).delete()
        return self._publish_and_respond(message)

    def _publish_and_respond(self, message):
        reactions = reactions_payload(message)
        publish_room(
            message.conversation_id,
            'message.reactions',
            {'id': message.pk, 'conversation_id': message.conversation_id, 'reactions': reactions},
        )
        return Response({'reactions': reactions})


def pinned_payload(conversation, user, request):
    pinned = with_reply_visibility(
        visible_messages(conversation, user).filter(pinned_at__isnull=False),
        user,
    )
    pinned = pinned.prefetch_related(*MESSAGE_PREFETCH).order_by('-pinned_at', '-id')
    return {'results': [message_payload(message, user, request) for message in pinned]}


def publish_pins_changed(conversation):
    publish_room(conversation.pk, 'message.pins', {'conversation_id': conversation.pk})


class PinnedMessagesView(APIView):
    def get(self, request, pk):
        conversation, _ = member_context(request, pk)
        return Response(pinned_payload(conversation, request.user, request))


class MessagePinView(APIView):
    def put(self, request, pk):
        message = get_object_or_404(member_messages(request.user), pk=pk)
        conversation, me = member_context(request, message.conversation_id)
        if conversation.kind == Conversation.Kind.GROUP:
            groups.require_admin(me, 'Only admins can pin messages in this group.')
        if message.kind == Message.Kind.SYSTEM:
            raise serializers.ValidationError({'detail': ['System notices cannot be pinned.']})

        with transaction.atomic():
            Conversation.objects.select_for_update().get(pk=conversation.pk)
            if message.pinned_at is None:
                pinned_count = Message.objects.filter(conversation=conversation, pinned_at__isnull=False).count()
                if pinned_count >= PINNED_MESSAGE_LIMIT:
                    raise serializers.ValidationError({
                        'detail': [f'You can pin up to {PINNED_MESSAGE_LIMIT} messages. Unpin one first.'],
                    })
                message.pinned_at = timezone.now()
                message.pinned_by = request.user
                message.save(update_fields=['pinned_at', 'pinned_by'])
                publish_pins_changed(conversation)
        return Response(pinned_payload(conversation, request.user, request))

    def delete(self, request, pk):
        message = get_object_or_404(member_messages(request.user), pk=pk)
        conversation, me = member_context(request, message.conversation_id)
        if conversation.kind == Conversation.Kind.GROUP:
            groups.require_admin(me, 'Only admins can unpin messages in this group.')
        if message.pinned_at is not None:
            message.pinned_at = None
            message.pinned_by = None
            message.save(update_fields=['pinned_at', 'pinned_by'])
            publish_pins_changed(conversation)
        return Response(pinned_payload(conversation, request.user, request))


class MessageMediaView(APIView):
    def get(self, request, pk):
        message = get_object_or_404(member_messages(request.user), pk=pk)
        if not message.media:
            raise Http404
        response = media_response(request, message.media, message.mime_type)
        response['Cache-Control'] = 'private, no-store'
        return response
