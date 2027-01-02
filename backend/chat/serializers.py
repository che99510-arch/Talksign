from django.urls import reverse
from rest_framework import serializers

from accounts.serializers import profile_summary
from common.uploads import MB, SIGN_VIDEO_TYPES, VOICE_NOTE_TYPES, UploadRejected, validate_media_upload

from .models import (
    DISAPPEARING_TIMERS,
    POLL_OPTION_MAX,
    POLL_OPTIONS_MAX,
    POLL_QUESTION_MAX,
    REACTION_EMOJI,
    Conversation,
    Message,
)

TEXT_KINDS = {Message.Kind.TEXT, Message.Kind.AAC_SPEECH}
USER_KINDS = [choice for choice in Message.Kind.choices if choice[0] not in (Message.Kind.SYSTEM, Message.Kind.POLL)]
GROUP_SETTING_FIELDS = (
    'edit_info_admins_only',
    'send_admins_only',
    'add_admins_only',
    'invite_admins_only',
    'approve_new_members',
)
MEDIA_RULES = {
    Message.Kind.SIGN_VIDEO: {'types': SIGN_VIDEO_TYPES, 'max_bytes': 25 * MB, 'max_duration_ms': 60_000},
    Message.Kind.VOICE_NOTE: {'types': VOICE_NOTE_TYPES, 'max_bytes': 10 * MB, 'max_duration_ms': 300_000},
}
MEDIA_CAPTION_MAX = 500


def file_url(field_file, request):
    if not field_file:
        return None
    url = field_file.url
    return request.build_absolute_uri(url) if request else url


def conversation_payload(conversation, user, request, unread_count=0, last_message=None):
    members = sorted(conversation.participants.all(), key=lambda p: (p.joined_at, p.pk))
    me = next((p for p in members if p.user_id == user.pk), None)
    return {
        'id': conversation.pk,
        'kind': conversation.kind,
        'title': conversation.title,
        'description': conversation.description,
        'icon_url': file_url(conversation.icon, request),
        'created_by_id': conversation.created_by_id,
        'settings': {field: getattr(conversation, field) for field in GROUP_SETTING_FIELDS},
        'is_admin': bool(me and me.is_admin),
        'muted_until': me.muted_until if me else None,
        'disappearing_seconds': conversation.disappearing_seconds,
        'participants': [
            profile_summary(participant.user.profile, request)
            for participant in members
            if participant.user_id != user.pk
        ],
        'members': [
            {
                **profile_summary(participant.user.profile, request),
                'is_admin': participant.is_admin,
            }
            for participant in members
        ],
        'unread_count': unread_count,
        'last_message': message_payload(last_message, user, request) if last_message else None,
        'updated_at': conversation.updated_at,
        'created_at': conversation.created_at,
    }


def message_payload(message, user, request):
    media_url = None
    if message.media:
        media_url = request.build_absolute_uri(reverse('message-media', args=[message.pk]))
    return {
        'id': message.pk,
        'conversation_id': message.conversation_id,
        'sender_id': message.sender_id,
        'mine': message.sender_id == user.pk,
        'kind': message.kind,
        'body': message.body,
        'media_url': media_url,
        'mime_type': message.mime_type,
        'byte_size': message.byte_size,
        'duration_ms': message.duration_ms,
        'reactions': reactions_payload(message),
        'poll': hide_voters(poll_payload(message), user.pk),
        **reply_fields(message, getattr(message, 'reply_visible', False)),
        'created_at': message.created_at,
    }


def reply_fields(message, reply_visible):
    if not reply_visible:
        return {'reply_to_id': None, 'reply_to': None}
    return {'reply_to_id': message.reply_to_id, 'reply_to': reply_preview(message.reply_to)}


def reply_preview(target):
    if target is None:
        return None
    return {'id': target.pk, 'sender_id': target.sender_id, 'kind': target.kind, 'body': target.body}


def reactions_payload(message):
    return [{'user_id': reaction.user_id, 'emoji': reaction.emoji} for reaction in message.reactions.all()]


def poll_payload(message):
    if message.kind != Message.Kind.POLL:
        return None
    poll = getattr(message, 'poll', None)
    if poll is None:
        return None
    votes = list(poll.votes.all())
    return {
        'id': message.pk,
        'question': poll.question,
        'allow_multiple': poll.allow_multiple,
        'anonymous': poll.anonymous,
        'closed': poll.closed_at is not None,
        'options': [{'id': option.pk, 'text': option.text} for option in poll.options.all()],
        'votes': [{'user_id': vote.user_id, 'option_id': vote.option_id} for vote in votes],
        'voter_count': len({vote.user_id for vote in votes}),
    }


def hide_voters(poll_data, viewer_id):
    if poll_data is None or not poll_data['anonymous']:
        return poll_data
    return {
        **poll_data,
        'votes': [
            {'user_id': vote['user_id'] if vote['user_id'] == viewer_id else None, 'option_id': vote['option_id']}
            for vote in poll_data['votes']
        ],
    }


def message_event_payload(message):
    return {
        'id': message.pk,
        'conversation_id': message.conversation_id,
        'sender_id': message.sender_id,
        'kind': message.kind,
        'body': message.body,
        'mime_type': message.mime_type,
        'byte_size': message.byte_size,
        'duration_ms': message.duration_ms,
        'reactions': [],
        'poll': hide_voters(poll_payload(message), None),
        'reply_to_id': message.reply_to_id,
        'created_at': message.created_at,
    }


class ConversationCreateSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=Conversation.Kind.choices)
    user_id = serializers.IntegerField(required=False)
    user_ids = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        min_length=2,
        max_length=20,
    )
    title = serializers.CharField(max_length=100, required=False)

    def validate(self, attrs):
        if attrs['kind'] == Conversation.Kind.DIRECT:
            if 'user_id' not in attrs or 'user_ids' in attrs or 'title' in attrs:
                raise serializers.ValidationError('A direct conversation needs exactly one user_id.')
        else:
            if 'user_ids' not in attrs or 'title' not in attrs or 'user_id' in attrs:
                raise serializers.ValidationError('A group needs a title and user_ids.')
            if not attrs['title'].strip():
                raise serializers.ValidationError({'title': ['Give the group a name.']})
            attrs['title'] = attrs['title'].strip()
        return attrs


class GroupMembersSerializer(serializers.Serializer):
    user_ids = serializers.ListField(child=serializers.IntegerField(), min_length=1, max_length=20)


class GroupSettingsSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=100, required=False)
    description = serializers.CharField(max_length=2048, required=False, allow_blank=True)
    edit_info_admins_only = serializers.BooleanField(required=False)
    send_admins_only = serializers.BooleanField(required=False)
    add_admins_only = serializers.BooleanField(required=False)
    invite_admins_only = serializers.BooleanField(required=False)
    approve_new_members = serializers.BooleanField(required=False)

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Give the group a name.')
        return value

    def validate_description(self, value):
        return value.strip()


class MuteSerializer(serializers.Serializer):
    duration = serializers.ChoiceField(choices=['8h', '1w', 'always', 'off'])


class DisappearingSerializer(serializers.Serializer):
    seconds = serializers.ChoiceField(choices=list(DISAPPEARING_TIMERS), allow_null=True)


class PollCreateSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=POLL_QUESTION_MAX)
    options = serializers.ListField(
        child=serializers.CharField(max_length=POLL_OPTION_MAX),
        min_length=2,
        max_length=POLL_OPTIONS_MAX,
    )
    allow_multiple = serializers.BooleanField(required=False, default=False)
    anonymous = serializers.BooleanField(required=False, default=False)
    reply_to_id = serializers.IntegerField(required=False, min_value=1)

    def validate_options(self, values):
        if len({value.casefold() for value in values}) != len(values):
            raise serializers.ValidationError('Each option must be different.')
        return values


class PollVoteSerializer(serializers.Serializer):
    option_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        max_length=POLL_OPTIONS_MAX,
        allow_empty=True,
    )


class ReactionSerializer(serializers.Serializer):
    emoji = serializers.ChoiceField(choices=REACTION_EMOJI)


class MessageCreateSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=USER_KINDS)
    body = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    file = serializers.FileField(required=False)
    duration_ms = serializers.IntegerField(required=False, min_value=1, max_value=300_000)
    reply_to_id = serializers.IntegerField(required=False, min_value=1)

    def validate(self, attrs):
        kind = attrs['kind']
        body = attrs.get('body', '').strip()
        upload = attrs.get('file')
        attrs['body'] = body

        if kind in TEXT_KINDS:
            if not body:
                raise serializers.ValidationError({'body': ['Write a message first.']})
            if upload is not None or 'duration_ms' in attrs:
                raise serializers.ValidationError({'file': ['Text messages cannot include media.']})
            return attrs

        if upload is None:
            raise serializers.ValidationError({'file': ['Attach a file for this message type.']})
        if len(body) > MEDIA_CAPTION_MAX:
            raise serializers.ValidationError({'body': [f'Captions must be {MEDIA_CAPTION_MAX} characters or fewer.']})

        rules = MEDIA_RULES[kind]
        duration = attrs.get('duration_ms')
        if duration is None or duration > rules['max_duration_ms']:
            seconds = rules['max_duration_ms'] // 1000
            raise serializers.ValidationError({'duration_ms': [f'Provide a duration up to {seconds} seconds.']})
        try:
            attrs['mime_type'] = validate_media_upload(upload, rules['types'], rules['max_bytes'])
        except UploadRejected as exc:
            raise serializers.ValidationError({'file': [str(exc)]})
        return attrs
