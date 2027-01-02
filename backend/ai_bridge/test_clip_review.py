from django.core.files.uploadedfile import SimpleUploadedFile

from accounts.models import User
from common.testing import MP4_BYTES, BridgeTestCase

from .models import ClipReview, SignClip

PASSWORD = 'Clip-review-2026!'
TEXT_TO_SIGN = '/api/ai/text-to-sign/'
CAPABILITIES = '/api/ai/capabilities/'


class ClipReviewTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.clip = SignClip.objects.create(
            gloss='HELLO',
            terms=['hello'],
            video=SimpleUploadedFile('hello.mp4', MP4_BYTES),
            mime_type='video/mp4',
            duration_ms=1000,
        )
        self.riya = self.make_reviewer('riya@example.com', 'Riya', deaf=True)
        self.sam = self.make_reviewer('sam@example.com', 'Sam', deaf=True)
        self.hearing = User.objects.create_user(email='hal@example.com', password=PASSWORD)

    def make_reviewer(self, email, name, *, deaf):
        user = User.objects.create_user(email=email, password=PASSWORD)
        user.profile.display_name = name
        user.profile.deaf_reviewer = deaf
        user.profile.save()
        return user

    def review(self, reviewer, decision):
        ClipReview.objects.update_or_create(clip=self.clip, reviewer=reviewer, defaults={'decision': decision})
        self.clip.apply_reviews()
        self.clip.refresh_from_db()

    def test_one_approval_is_not_enough(self):
        self.review(self.riya, ClipReview.Decision.APPROVED)
        self.assertFalse(self.clip.verified)
        self.assertEqual(self.clip.validated_by, '')

    def test_two_approvals_verify_the_clip_and_credit_both_reviewers(self):
        self.review(self.riya, ClipReview.Decision.APPROVED)
        self.review(self.sam, ClipReview.Decision.APPROVED)
        self.assertTrue(self.clip.verified)
        self.assertEqual(self.clip.validated_by, 'Riya, Sam')

    def test_a_rejection_blocks_verification(self):
        self.review(self.riya, ClipReview.Decision.APPROVED)
        self.review(self.sam, ClipReview.Decision.APPROVED)
        self.review(self.sam, ClipReview.Decision.REJECTED)
        self.assertFalse(self.clip.verified)
        self.assertEqual(self.clip.validated_by, '')

    def test_a_reviewer_can_change_an_earlier_rejection(self):
        self.review(self.riya, ClipReview.Decision.REJECTED)
        self.review(self.riya, ClipReview.Decision.APPROVED)
        self.review(self.sam, ClipReview.Decision.APPROVED)
        self.assertTrue(self.clip.verified)

    def test_verified_clip_is_used_for_text_to_sign(self):
        self.review(self.riya, ClipReview.Decision.APPROVED)
        self.review(self.sam, ClipReview.Decision.APPROVED)
        self.sign_in(self.hearing)
        body = self.client.post(TEXT_TO_SIGN, {'text': 'hello'}, format='json').json()
        self.assertEqual([clip['gloss'] for clip in body['clips']], ['HELLO'])

    def test_reviewer_flag_cannot_be_set_through_the_api(self):
        self.sign_in(self.hearing)
        res = self.client.patch('/api/auth/me/', {'deaf_reviewer': True}, format='json')
        self.assertEqual(res.status_code, 200)
        self.hearing.profile.refresh_from_db()
        self.assertFalse(self.hearing.profile.deaf_reviewer)

    def test_capabilities_describe_each_feature_with_its_tier(self):
        self.sign_in(self.hearing)
        body = self.client.get(CAPABILITIES).json()['capabilities']
        by_id = {item['id']: item for item in body}
        self.assertEqual(set(by_id), {'text_to_sign', 'interpreter', 'speech_captions', 'sign_recognition', 'sign_practice'})
        self.assertFalse(by_id['text_to_sign']['available'])
        self.assertEqual(by_id['sign_recognition']['tier'], 'unavailable')
        self.assertFalse(by_id['sign_recognition']['available'])
        self.assertEqual(by_id['interpreter']['tier'], 'human')

    def test_text_to_sign_is_available_once_a_clip_is_verified(self):
        self.review(self.riya, ClipReview.Decision.APPROVED)
        self.review(self.sam, ClipReview.Decision.APPROVED)
        self.sign_in(self.hearing)
        by_id = {item['id']: item for item in self.client.get(CAPABILITIES).json()['capabilities']}
        self.assertTrue(by_id['text_to_sign']['available'])
