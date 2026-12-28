import uuid

from django.conf import settings
from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver

from common.storage import PrivateFileSystemStorage, delete_stored_file
from common.uploads import EXTENSIONS


def sign_clip_upload_to(instance, filename):
    extension = EXTENSIONS.get(instance.mime_type, '')
    return f'sign_clips/{uuid.uuid4().hex}{extension}'


class SignClip(models.Model):
    gloss = models.CharField(max_length=40, unique=True)
    terms = models.JSONField(default=list, blank=True)
    video = models.FileField(upload_to=sign_clip_upload_to, storage=PrivateFileSystemStorage())
    mime_type = models.CharField(max_length=32, blank=True, default='', editable=False)
    duration_ms = models.PositiveIntegerField()
    verified = models.BooleanField(default=False)
    validated_by = models.CharField(max_length=120, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['gloss']

    def __str__(self):
        return self.gloss


class SignFeedback(models.Model):
    class Kind(models.TextChoices):
        WAS_WRONG = 'was_wrong', 'Was wrong'
        WAS_RIGHT = 'was_right', 'Was right'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='sign_feedback',
    )
    reference_text = models.CharField(max_length=500)
    predicted_text = models.CharField(max_length=500)
    kind = models.CharField(max_length=16, choices=Kind.choices)
    model_version = models.CharField(max_length=100)
    include_landmarks = models.BooleanField(default=False)
    consent_to_contribute = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


@receiver(post_delete, sender=SignClip)
def delete_sign_clip_video(sender, instance, **kwargs):
    delete_stored_file(instance.video)
