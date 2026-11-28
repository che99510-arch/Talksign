from django.conf import settings
from django.db import models
from django.utils import timezone


class OTPChallenge(models.Model):
    phone_number = models.CharField(max_length=16)
    code = models.CharField(max_length=6)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used = models.BooleanField(default=False)

    class Meta:
        ordering = ['-created_at']

    def is_valid(self):
        return not self.used and timezone.now() < self.expires_at


class UserProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='profile',
    )
    full_name = models.CharField(max_length=150, blank=True)
    phone_number = models.CharField(max_length=16, unique=True, null=True, blank=True)
    photo_url = models.TextField(blank=True, default='')


class FeedbackReport(models.Model):
    class Kind(models.TextChoices):
        WAS_WRONG = 'wasWrong', 'Was wrong'
        WAS_RIGHT = 'wasRight', 'Was right'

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
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
