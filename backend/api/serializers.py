from rest_framework import serializers

from .models import FeedbackReport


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
