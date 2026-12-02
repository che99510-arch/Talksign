import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


def default_accessibility_settings():
    return {
        'caption_font_size': 16,
        'high_contrast': False,
        'auto_play_sign_clips': True,
        'aac_quick_phrases': [],
    }


def profile_picture_upload_to(instance, filename):
    return f'profile_pictures/{instance.user_id}/{uuid.uuid4().hex}.jpg'


class TourStatus(models.TextChoices):
    PENDING = 'pending', 'Pending'
    COMPLETED = 'completed', 'Completed'
    SKIPPED = 'skipped', 'Skipped'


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
    class CommMode(models.TextChoices):
        DEAF = 'deaf', 'Deaf / sign language user'
        NON_SPEAKING = 'non_speaking', 'Non-speaking user (AAC)'
        HEARING = 'hearing', 'Hearing & speaking user'

    class PreferredLanguage(models.TextChoices):
        EN = 'en', 'English'
        FR = 'fr', 'French'

    class SignSystem(models.TextChoices):
        CSL_ASL = 'csl_asl', 'CSL / ASL'
        LSF = 'lsf', 'LSF'

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='profile',
    )
    full_name = models.CharField(max_length=150, blank=True)
    phone_number = models.CharField(max_length=16, unique=True, null=True, blank=True)
    photo_url = models.TextField(blank=True, default='')
    comm_mode = models.CharField(
        max_length=16,
        choices=CommMode.choices,
        null=True,
        blank=True,
        default=None,
    )
    preferred_language = models.CharField(
        max_length=2,
        choices=PreferredLanguage.choices,
        default=PreferredLanguage.EN,
    )
    sign_system = models.CharField(
        max_length=16,
        choices=SignSystem.choices,
        default=SignSystem.CSL_ASL,
    )
    accessibility_settings = models.JSONField(default=default_accessibility_settings)
    onboarding_completed = models.BooleanField(default=False)
    display_name = models.CharField(max_length=50, blank=True, default='')
    username = models.CharField(max_length=30, unique=True, null=True, blank=True, default=None)
    profile_picture = models.ImageField(upload_to=profile_picture_upload_to, null=True, blank=True)
    tour_status = models.CharField(
        max_length=16,
        choices=TourStatus.choices,
        default=TourStatus.PENDING,
    )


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
