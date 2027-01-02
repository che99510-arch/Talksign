import re

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework import serializers

from ai_bridge.models import SignFeedback
from common.presence import is_online

from .models import Profile, PushToken, User
from .phone import normalize_phone
from .usernames import normalize_username, username_problem


class AccessibilitySettingsSerializer(serializers.Serializer):
    caption_font_size = serializers.IntegerField(min_value=12, max_value=32, required=False)
    high_contrast = serializers.BooleanField(required=False)
    auto_play_sign_clips = serializers.BooleanField(required=False)
    auto_speak_typed_messages = serializers.BooleanField(required=False)
    aac_quick_phrases = serializers.ListField(
        child=serializers.CharField(max_length=80),
        max_length=50,
        required=False,
    )
    speech_voice = serializers.CharField(max_length=200, allow_blank=True, required=False)


def picture_url(profile, request):
    if not profile.profile_picture:
        return None
    url = profile.profile_picture.url
    return request.build_absolute_uri(url) if request else url


def profile_summary(profile, request=None):
    return {
        'id': profile.user_id,
        'display_name': profile.display_name or profile.full_name,
        'username': profile.username,
        'comm_mode': profile.comm_mode,
        'profile_picture_url': picture_url(profile, request),
        'online': is_online(profile.user_id),
    }


class ProfileSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(source='user.id', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    display_name = serializers.CharField(max_length=50, required=False, allow_blank=True)
    username = serializers.CharField(max_length=31, required=False, allow_blank=True, allow_null=True)
    profile_picture_url = serializers.SerializerMethodField()
    accessibility_settings = AccessibilitySettingsSerializer(required=False)
    tour_status = serializers.ChoiceField(choices=Profile.TourStatus.choices, required=False)

    class Meta:
        model = Profile
        fields = (
            'id',
            'email',
            'phone_number',
            'full_name',
            'display_name',
            'username',
            'discoverable',
            'profile_picture_url',
            'comm_mode',
            'preferred_language',
            'sign_system',
            'accessibility_settings',
            'onboarding_completed',
            'tour_status',
            'sign_contribution_consent',
        )
        read_only_fields = ('phone_number',)

    def get_profile_picture_url(self, obj):
        return picture_url(obj, self.context.get('request'))

    def validate_username(self, value):
        username = normalize_username(value)
        if not username:
            return None
        problem = username_problem(username, exclude_pk=self.instance.pk if self.instance else None)
        if problem:
            raise serializers.ValidationError(problem)
        return username

    def update(self, instance, validated_data):
        settings_patch = validated_data.pop('accessibility_settings', None)
        if settings_patch is not None:
            instance.accessibility_settings = {
                **instance.accessibility_settings,
                **settings_patch,
            }
        changed = 'sign_contribution_consent' in validated_data and (
            validated_data['sign_contribution_consent'] != instance.sign_contribution_consent
        )
        if changed:
            validated_data['sign_contribution_consent_at'] = timezone.now()
        withdrawn = changed and validated_data['sign_contribution_consent'] is False
        profile = super().update(instance, validated_data)
        if withdrawn:
            SignFeedback.objects.filter(user=profile.user, consent_to_contribute=True).update(consent_to_contribute=False)
        return profile


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    full_name = serializers.CharField(max_length=150)
    phone_number = serializers.CharField(max_length=16, required=False, allow_blank=True, allow_null=True)

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return value

    def validate_phone_number(self, value):
        if not value:
            return None
        try:
            phone = normalize_phone(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages[0])
        if Profile.objects.filter(phone_number=phone).exists():
            raise serializers.ValidationError('This phone number is already in use.')
        return phone

    def validate(self, attrs):
        candidate = User(email=attrs['email'])
        try:
            validate_password(attrs['password'], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': exc.messages})
        return attrs


EXPO_TOKEN_PATTERN = re.compile(r'^Expo(?:nent)?PushToken\[[^\]\s]+\]$')


class PushTokenSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=255)
    platform = serializers.ChoiceField(choices=PushToken.Platform.choices)

    def validate_token(self, value):
        if not EXPO_TOKEN_PATTERN.match(value):
            raise serializers.ValidationError('Use an Expo push token.')
        return value


class PushTokenDeleteSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=255)


class LoginSerializer(serializers.Serializer):
    email = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_email(self, value):
        return value.strip().lower()
