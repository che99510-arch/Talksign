from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase

from accounts.models import User
from common.testing import MP4_BYTES, BridgeTestCase

from .admin import SignClipAdminForm
from .models import SignClip, SignFeedback
from .text import term_key, tokenize

TEXT_TO_SIGN = '/api/ai/text-to-sign/'
FEEDBACK = '/api/ai/feedback/'
PASSWORD = 'Sign-language-2026!'


def make_clip(gloss, terms, verified=True, data=MP4_BYTES, duration_ms=4000):
    return SignClip.objects.create(
        gloss=gloss,
        terms=terms,
        video=SimpleUploadedFile(f'{gloss.lower()}.mp4', data),
        mime_type='video/mp4',
        duration_ms=duration_ms,
        verified=verified,
    )


class TextTokenTests(TestCase):
    def test_tokenize_lowercases_and_keeps_apostrophes(self):
        self.assertEqual(tokenize("Don’t stop, THANK you!"), ["don't", 'stop', 'thank', 'you'])

    def test_term_key_normalizes_phrases(self):
        self.assertEqual(term_key('  Thank   YOU '), 'thank you')


class TextToSignTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.user = User.objects.create_user(email='ada@example.com', password=PASSWORD)
        self.sign_in(self.user)
        self.thanks = make_clip('THANK-YOU', ['thank you', 'thanks'])
        self.hello = make_clip('HELLO', ['hello', 'hi'])
        make_clip('DRAFT', ['water'], verified=False)

    def test_matches_verified_clips_and_reports_unknown_words(self):
        body = self.client.post(TEXT_TO_SIGN, {'text': 'Hello, thank you very much'}, format='json').json()
        self.assertEqual([c['gloss'] for c in body['clips']], ['HELLO', 'THANK-YOU'])
        self.assertEqual(body['unknown'], ['very', 'much'])
        self.assertEqual(body['clips'][1]['term'], 'thank you')
        self.assertTrue(body['clips'][0]['url'].endswith(f"/api/ai/clips/{self.hello.pk}/media/"))

    def test_unverified_clips_are_never_used(self):
        body = self.client.post(TEXT_TO_SIGN, {'text': 'water'}, format='json').json()
        self.assertEqual(body['clips'], [])
        self.assertEqual(body['unknown'], ['water'])

    def test_rejects_long_or_non_string_text(self):
        self.assertEqual(self.client.post(TEXT_TO_SIGN, {'text': 'x' * 501}, format='json').status_code, 400)
        self.assertEqual(self.client.post(TEXT_TO_SIGN, {'text': ['hi']}, format='json').status_code, 400)

    def test_requires_authentication(self):
        self.client.credentials()
        self.assertEqual(self.client.post(TEXT_TO_SIGN, {'text': 'hi'}, format='json').status_code, 401)

    def test_clip_media_is_served_only_when_verified(self):
        res = self.client.get(f'/api/ai/clips/{self.hello.pk}/media/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res['Content-Type'], 'video/mp4')
        self.assertEqual(b''.join(res.streaming_content), MP4_BYTES)

        draft = make_clip('DRAFT2', ['tea'], verified=False)
        self.assertEqual(self.client.get(f'/api/ai/clips/{draft.pk}/media/').status_code, 404)

        self.client.credentials()
        self.assertEqual(self.client.get(f'/api/ai/clips/{self.hello.pk}/media/').status_code, 401)

    def test_clip_media_supports_byte_ranges_for_video_seeking(self):
        url = f'/api/ai/clips/{self.hello.pk}/media/'
        size = len(MP4_BYTES)

        partial = self.client.get(url, HTTP_RANGE='bytes=4-11')
        self.assertEqual(partial.status_code, 206)
        self.assertEqual(partial['Content-Range'], f'bytes 4-11/{size}')
        self.assertEqual(partial['Content-Length'], '8')
        self.assertEqual(b''.join(partial.streaming_content), MP4_BYTES[4:12])

        tail = self.client.get(url, HTTP_RANGE='bytes=-6')
        self.assertEqual(b''.join(tail.streaming_content), MP4_BYTES[-6:])

        open_ended = self.client.get(url, HTTP_RANGE=f'bytes={size - 3}-')
        self.assertEqual(b''.join(open_ended.streaming_content), MP4_BYTES[-3:])

        unsatisfiable = self.client.get(url, HTTP_RANGE=f'bytes={size}-')
        self.assertEqual(unsatisfiable.status_code, 416)
        self.assertEqual(unsatisfiable['Content-Range'], f'bytes */{size}')

        self.assertEqual(self.client.get(url, HTTP_RANGE='items=0-1').status_code, 416)


class SignFeedbackTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.user = User.objects.create_user(email='ada@example.com', password=PASSWORD)
        self.sign_in(self.user)

    def payload(self, **extra):
        return {
            'reference_text': 'hello',
            'predicted_text': 'hi',
            'kind': 'was_wrong',
            'model_version': 'v0',
            **extra,
        }

    def test_feedback_is_saved_for_the_signed_in_user(self):
        res = self.client.post(FEEDBACK, self.payload(), format='json')
        self.assertEqual(res.status_code, 201)
        feedback = SignFeedback.objects.get()
        self.assertEqual(feedback.user, self.user)
        self.assertFalse(feedback.include_landmarks)

    def test_landmarks_require_explicit_consent(self):
        refused = self.client.post(FEEDBACK, self.payload(include_landmarks=True), format='json')
        self.assertEqual(refused.status_code, 400)
        self.assertIn('consent_to_contribute', refused.json())

        self.user.profile.sign_contribution_consent = True
        self.user.profile.save()
        accepted = self.client.post(
            FEEDBACK,
            self.payload(include_landmarks=True, consent_to_contribute=True),
            format='json',
        )
        self.assertEqual(accepted.status_code, 201)
        self.assertTrue(SignFeedback.objects.get(pk=accepted.json()['id']).consent_to_contribute)

    def test_feedback_rejects_unknown_kind(self):
        self.assertEqual(self.client.post(FEEDBACK, self.payload(kind='wasWrong'), format='json').status_code, 400)


class SignClipAdminFormTests(BridgeTestCase):
    def form(self, **data):
        base = {
            'gloss': 'thank-you',
            'terms': '["thanks"]',
            'duration_ms': 4000,
            'verified': True,
            'validated_by': 'Reviewer',
        }
        return SignClipAdminForm(data={**base, **data}, files={'video': SimpleUploadedFile('a.mp4', MP4_BYTES)})

    def test_terms_must_not_clash_with_another_verified_clip(self):
        make_clip('THANK-YOU', ['thanks'])
        form = self.form(gloss='thanks-again')
        self.assertFalse(form.is_valid())
        self.assertIn('terms', form.errors)

    def test_valid_clip_is_normalized(self):
        form = self.form()
        self.assertTrue(form.is_valid(), form.errors)
        self.assertEqual(form.cleaned_data['gloss'], 'THANK-YOU')
        self.assertEqual(form.cleaned_data['terms'], ['thanks'])

    def test_verification_is_not_set_from_the_form(self):
        form = self.form(verified=True, validated_by='Someone')
        self.assertNotIn('verified', form.fields)
        self.assertNotIn('validated_by', form.fields)

    def test_video_must_be_a_supported_video(self):
        form = SignClipAdminForm(
            data={'gloss': 'X', 'terms': '["x"]', 'duration_ms': 1000, 'verified': True},
            files={'video': SimpleUploadedFile('a.mp4', b'<html><script>alert(1)</script></html>')},
        )
        self.assertFalse(form.is_valid())
        self.assertIn('video', form.errors)
