from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import FeedbackReport, UserProfile
from .phone import normalize_phone


User = get_user_model()


class FeedbackReportSerializer(serializers.ModelSerializer):
    referenceText = serializers.CharField(source='reference_text', max_length=500)
    predictedText = serializers.CharField(source='predicted_text', max_length=500)
    modelVersion = serializers.CharField(source='model_version', max_length=100)
    includeLandmarks = serializers.BooleanField(
        source='include_landmarks',
        required=False,
        default=False,
    )
    at = serializers.DateTimeField(source='created_at', read_only=True)

    class Meta:
        model = FeedbackReport
        fields = (
            'id',
            'referenceText',
            'predictedText',
            'kind',
            'modelVersion',
            'includeLandmarks',
            'at',
        )
        read_only_fields = ('id', 'at')


class AccessibilitySettingsSerializer(serializers.Serializer):
    caption_font_size = serializers.IntegerField(min_value=12, max_value=32, required=False)
    high_contrast = serializers.BooleanField(required=False)
    auto_play_sign_clips = serializers.BooleanField(required=False)
    aac_quick_phrases = serializers.ListField(
        child=serializers.CharField(max_length=80),
        max_length=50,
        required=False,
    )


class UserSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(source='user.id', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    accessibility_settings = AccessibilitySettingsSerializer(required=False)

    class Meta:
        model = UserProfile
        fields = (
            'id',
            'email',
            'phone_number',
            'full_name',
            'photo_url',
            'comm_mode',
            'preferred_language',
            'sign_system',
            'accessibility_settings',
            'onboarding_completed',
        )
        read_only_fields = ('phone_number', 'photo_url')

    def update(self, instance, validated_data):
        settings_patch = validated_data.pop('accessibility_settings', None)
        if settings_patch is not None:
            instance.accessibility_settings = {
                **instance.accessibility_settings,
                **settings_patch,
            }
        return super().update(instance, validated_data)


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    full_name = serializers.CharField(max_length=150)
    phone_number = serializers.CharField(max_length=16, required=False, allow_blank=True, allow_null=True)

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return value

    def validate_phone_number(self, value):
        if not value:
            return None
        try:
            phone = normalize_phone(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages[0])
        if UserProfile.objects.filter(phone_number=phone).exists():
            raise serializers.ValidationError('This phone number is already in use.')
        return phone

    def validate(self, attrs):
        candidate = User(username=attrs['email'], email=attrs['email'])
        try:
            validate_password(attrs['password'], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': exc.messages})
        return attrs


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
