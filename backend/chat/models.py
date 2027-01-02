import uuid

from django.conf import settings
from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver

from common.storage import delete_stored_file, private_storage
from common.uploads import EXTENSIONS


def message_media_upload_to(instance, filename):
    extension = EXTENSIONS.get(instance.mime_type, '')
    return f'chat/{instance.conversation_id}/{uuid.uuid4().hex}{extension}'


def group_icon_upload_to(instance, filename):
    return f'group_icons/{instance.pk}/{uuid.uuid4().hex}.jpg'


class Conversation(models.Model):
    class Kind(models.TextChoices):
        DIRECT = 'direct', 'Direct'
        GROUP = 'group', 'Group'

    kind = models.CharField(max_length=8, choices=Kind.choices)
    title = models.CharField(max_length=100, blank=True, default='')
    description = models.CharField(max_length=2048, blank=True, default='')
    icon = models.FileField(upload_to=group_icon_upload_to, null=True, blank=True)
    direct_key = models.CharField(max_length=40, unique=True, null=True, blank=True, default=None)
    invite_code = models.CharField(max_length=32, unique=True, null=True, blank=True, default=None)
    edit_info_admins_only = models.BooleanField(default=False)
    send_admins_only = models.BooleanField(default=False)
    add_admins_only = models.BooleanField(default=False)
    invite_admins_only = models.BooleanField(default=False)
    approve_new_members = models.BooleanField(default=False)
    disappearing_seconds = models.PositiveIntegerField(null=True, blank=True, default=None)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='+',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at', '-id']


class Participant(models.Model):
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name='participants')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='chat_participations',
    )
    is_admin = models.BooleanField(default=False)
    last_read_id = models.PositiveBigIntegerField(default=0)
    history_start_id = models.PositiveBigIntegerField(default=0)
    muted_until = models.DateTimeField(null=True, blank=True)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['conversation', 'user'], name='unique_conversation_participant'),
        ]


class JoinRequest(models.Model):
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name='join_requests')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='+')
    added_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='+',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at', 'pk']
        constraints = [
            models.UniqueConstraint(fields=['conversation', 'user'], name='unique_join_request'),
        ]


PINNED_MESSAGE_LIMIT = 3
DISAPPEARING_TIMERS = {86400: '24 hours', 604800: '7 days', 7776000: '90 days'}


class Message(models.Model):
    class Kind(models.TextChoices):
        TEXT = 'text', 'Text'
        AAC_SPEECH = 'aac_speech', 'AAC speech'
        SIGN_VIDEO = 'sign_video', 'Sign video'
        VOICE_NOTE = 'voice_note', 'Voice note'
        POLL = 'poll', 'Poll'
        SYSTEM = 'system', 'System'

    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='sent_messages',
    )
    kind = models.CharField(max_length=16, choices=Kind.choices)
    body = models.CharField(max_length=2000, blank=True, default='')
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)
    media = models.FileField(
        upload_to=message_media_upload_to,
        storage=private_storage,
        null=True,
        blank=True,
    )
    mime_type = models.CharField(max_length=32, blank=True, default='')
    byte_size = models.PositiveIntegerField(null=True, blank=True)
    duration_ms = models.PositiveIntegerField(null=True, blank=True)
    reply_to = models.ForeignKey(
        'self',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='replies',
    )
    pinned_at = models.DateTimeField(null=True, blank=True)
    pinned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='+',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-id']
        indexes = [models.Index(fields=['conversation', 'id'])]


REACTION_EMOJI = ('👍', '❤️', '😂', '😮', '😢', '🙏')


POLL_QUESTION_MAX = 255
POLL_OPTION_MAX = 100
POLL_OPTIONS_MAX = 12


class Poll(models.Model):
    message = models.OneToOneField(Message, on_delete=models.CASCADE, related_name='poll')
    question = models.CharField(max_length=POLL_QUESTION_MAX)
    allow_multiple = models.BooleanField(default=False)
    anonymous = models.BooleanField(default=False)
    closed_at = models.DateTimeField(null=True, blank=True)


class PollOption(models.Model):
    poll = models.ForeignKey(Poll, on_delete=models.CASCADE, related_name='options')
    text = models.CharField(max_length=POLL_OPTION_MAX)
    position = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ['position', 'id']


class PollVote(models.Model):
    poll = models.ForeignKey(Poll, on_delete=models.CASCADE, related_name='votes')
    option = models.ForeignKey(PollOption, on_delete=models.CASCADE, related_name='votes')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='poll_votes')

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['option', 'user'], name='unique_poll_vote'),
        ]


class MessageReaction(models.Model):
    message = models.ForeignKey(Message, on_delete=models.CASCADE, related_name='reactions')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='message_reactions',
    )
    emoji = models.CharField(max_length=16)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['message', 'user'], name='unique_message_reaction'),
        ]


@receiver(post_delete, sender=Message)
def delete_message_media(sender, instance, **kwargs):
    delete_stored_file(instance.media)


@receiver(post_delete, sender=Conversation)
def delete_group_icon(sender, instance, **kwargs):
    delete_stored_file(instance.icon)
