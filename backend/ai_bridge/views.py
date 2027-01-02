from django.shortcuts import get_object_or_404
from django.urls import reverse
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.media import media_response

from .capabilities import capabilities
from .models import SignClip
from .serializers import SignFeedbackSerializer
from .text import term_key, tokenize

MAX_TEXT_CHARACTERS = 500


def verified_term_lookup():
    lookup = {}
    for clip in SignClip.objects.filter(verified=True).order_by('id'):
        for term in clip.terms:
            key = term_key(term)
            if key:
                lookup.setdefault(key, clip)
    return lookup


class TextToSignView(APIView):
    throttle_scope = 'ai_text_to_sign'

    def post(self, request):
        text = request.data.get('text', '')
        if not isinstance(text, str) or len(text) > MAX_TEXT_CHARACTERS:
            raise serializers.ValidationError(
                {'text': [f'Send text up to {MAX_TEXT_CHARACTERS} characters.']}
            )

        tokens = tokenize(text)
        lookup = verified_term_lookup()
        longest = max((len(key.split()) for key in lookup), default=1)

        clips = []
        unknown = []
        index = 0
        while index < len(tokens):
            for size in range(min(longest, len(tokens) - index), 0, -1):
                phrase = ' '.join(tokens[index:index + size])
                clip = lookup.get(phrase)
                if clip is not None:
                    clips.append({
                        'term': phrase,
                        'gloss': clip.gloss,
                        'clip_id': clip.pk,
                        'duration_ms': clip.duration_ms,
                        'url': request.build_absolute_uri(reverse('clip-media', args=[clip.pk])),
                    })
                    index += size
                    break
            else:
                unknown.append(tokens[index])
                index += 1
        return Response({'clips': clips, 'unknown': unknown})


class ClipMediaView(APIView):
    def get(self, request, pk):
        clip = get_object_or_404(SignClip, pk=pk, verified=True)
        response = media_response(request, clip.video, clip.mime_type)
        response['Cache-Control'] = 'private, max-age=3600'
        return response


class SignFeedbackView(APIView):
    throttle_scope = 'ai_feedback'

    def post(self, request):
        serializer = SignFeedbackSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        consent = serializer.validated_data.get('consent_to_contribute', False) and (
            request.user.profile.sign_contribution_consent is True
        )
        if serializer.validated_data.get('include_landmarks') and not consent:
            raise serializers.ValidationError({'consent_to_contribute': ['Consent is required to include landmarks.']})
        feedback = serializer.save(user=request.user, consent_to_contribute=consent)
        return Response({'id': feedback.pk, 'saved': True}, status=status.HTTP_201_CREATED)


class CapabilitiesView(APIView):
    def get(self, request):
        return Response({'capabilities': capabilities()})
