from django.urls import reverse
from rest_framework import serializers

from accounts.serializers import profile_summary
from common.uploads import MB, SIGN_VIDEO_TYPES, VOICE_NOTE_TYPES, UploadRejected, validate_media_upload

from .models import Conversation, Message

TEXT_KINDS = {Message.Kind.TEXT, Message.Kind.AAC_SPEECH}
MEDIA_RULES = {
    Message.Kind.SIGN_VIDEO: {'types': SIGN_VIDEO_TYPES, 'max_bytes': 25 * MB, 'max_duration_ms': 60_000},
    Message.Kind.VOICE_NOTE: {'types': VOICE_NOTE_TYPES, 'max_bytes': 10 * MB, 'max_duration_ms': 300_000},
}
MEDIA_CAPTION_MAX = 500


def conversation_payload(conversation, user, request, unread_count=0, last_message=None):
    members = sorted(conversation.participants.all(), key=lambda p: (p.joined_at, p.pk))
    return {
        'id': conversation.pk,
        'kind': conversation.kind,
        'title': conversation.title,
        'participants': [
            profile_summary(participant.user.profile, request)
            for participant in members
            if participant.user_id != user.pk
        ],
        'members': [
            {
                **profile_summary(participant.user.profile, request),
                'is_admin': participant.user_id == conversation.created_by_id,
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
        'created_at': message.created_at,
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
    title = serializers.CharField(max_length=80, required=False)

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


class MessageCreateSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=Message.Kind.choices)
    body = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    file = serializers.FileField(required=False)
    duration_ms = serializers.IntegerField(required=False, min_value=1, max_value=300_000)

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
