import uuid

from django.conf import settings
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver
from django.utils import timezone

from common.storage import delete_stored_file


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError('An email address is required.')
        user = self.model(email=self.normalize_email(email).lower(), **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', False)
        extra_fields.setdefault('is_superuser', False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        return self._create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    email = models.EmailField(max_length=150, unique=True)
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    date_joined = models.DateTimeField(default=timezone.now)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = []

    def __str__(self):
        return self.email


def default_accessibility_settings():
    return {
        'caption_font_size': 16,
        'high_contrast': False,
        'auto_play_sign_clips': True,
        'auto_speak_typed_messages': False,
        'aac_quick_phrases': [
            'Yes',
            'No',
            'Thank you',
            'Please',
            'Hello',
            'One moment, please',
            'Can you repeat that?',
            'I need a break',
        ],
    }


def profile_picture_upload_to(instance, filename):
    return f'profile_pictures/{instance.user_id}/{uuid.uuid4().hex}.jpg'


class Profile(models.Model):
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

    class TourStatus(models.TextChoices):
        PENDING = 'pending', 'Pending'
        COMPLETED = 'completed', 'Completed'
        SKIPPED = 'skipped', 'Skipped'

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='profile',
    )
    full_name = models.CharField(max_length=150, blank=True, default='')
    display_name = models.CharField(max_length=50, blank=True, default='')
    username = models.CharField(max_length=30, unique=True, null=True, blank=True, default=None)
    phone_number = models.CharField(max_length=16, unique=True, null=True, blank=True, default=None)
    discoverable = models.BooleanField(default=False)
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
    tour_status = models.CharField(
        max_length=16,
        choices=TourStatus.choices,
        default=TourStatus.PENDING,
    )
    sign_contribution_consent = models.BooleanField(null=True, blank=True, default=None)
    sign_contribution_consent_at = models.DateTimeField(null=True, blank=True)
    deaf_reviewer = models.BooleanField(
        default=False,
        help_text='Set only by staff after confirming the reviewer is a Deaf sign language user with the competence to approve clips.',
    )
    profile_picture = models.FileField(upload_to=profile_picture_upload_to, null=True, blank=True)

    def __str__(self):
        return self.username or self.user.email


class PushToken(models.Model):
    class Platform(models.TextChoices):
        IOS = 'ios', 'iOS'
        ANDROID = 'android', 'Android'

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='push_tokens')
    token = models.CharField(max_length=255, unique=True)
    platform = models.CharField(max_length=16, choices=Platform.choices)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'{self.platform} token for user {self.user_id}'


@receiver(post_save, sender=User)
def create_profile_for_new_user(sender, instance, created, **kwargs):
    if created:
        Profile.objects.create(user=instance)


@receiver(post_delete, sender=Profile)
def delete_profile_picture(sender, instance, **kwargs):
    delete_stored_file(instance.profile_picture)
