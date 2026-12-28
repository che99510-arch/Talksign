import uuid

from django.conf import settings
from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver

from common.storage import PrivateFileSystemStorage, delete_stored_file
from common.uploads import EXTENSIONS


def message_media_upload_to(instance, filename):
    extension = EXTENSIONS.get(instance.mime_type, '')
    return f'chat/{instance.conversation_id}/{uuid.uuid4().hex}{extension}'


class Conversation(models.Model):
    class Kind(models.TextChoices):
        DIRECT = 'direct', 'Direct'
        GROUP = 'group', 'Group'

    kind = models.CharField(max_length=8, choices=Kind.choices)
    title = models.CharField(max_length=80, blank=True, default='')
    direct_key = models.CharField(max_length=40, unique=True, null=True, blank=True, default=None)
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
    last_read_id = models.PositiveBigIntegerField(default=0)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['conversation', 'user'], name='unique_conversation_participant'),
        ]


class Message(models.Model):
    class Kind(models.TextChoices):
        TEXT = 'text', 'Text'
        AAC_SPEECH = 'aac_speech', 'AAC speech'
        SIGN_VIDEO = 'sign_video', 'Sign video'
        VOICE_NOTE = 'voice_note', 'Voice note'

    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='sent_messages',
    )
    kind = models.CharField(max_length=16, choices=Kind.choices)
    body = models.CharField(max_length=2000, blank=True, default='')
    media = models.FileField(
        upload_to=message_media_upload_to,
        storage=PrivateFileSystemStorage(),
        null=True,
        blank=True,
    )
    mime_type = models.CharField(max_length=32, blank=True, default='')
    byte_size = models.PositiveIntegerField(null=True, blank=True)
    duration_ms = models.PositiveIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-id']
        indexes = [models.Index(fields=['conversation', 'id'])]


@receiver(post_delete, sender=Message)
def delete_message_media(sender, instance, **kwargs):
    delete_stored_file(instance.media)
