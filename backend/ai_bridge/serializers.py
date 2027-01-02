from rest_framework import serializers

from .models import SignFeedback


class SignFeedbackSerializer(serializers.ModelSerializer):
    class Meta:
        model = SignFeedback
        fields = (
            'id',
            'reference_text',
            'predicted_text',
            'kind',
            'model_version',
            'include_landmarks',
            'consent_to_contribute',
            'created_at',
        )
        read_only_fields = ('id', 'created_at')

    def validate(self, attrs):
        if attrs.get('include_landmarks') and not attrs.get('consent_to_contribute'):
            raise serializers.ValidationError(
                {'consent_to_contribute': ['Consent is required to include landmarks.']}
            )
        return attrs
