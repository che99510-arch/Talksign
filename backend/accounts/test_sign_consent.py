from django.utils import timezone

from ai_bridge.models import SignFeedback
from common.testing import BridgeTestCase

from .models import User

PASSWORD = 'Sign-language-2026!'
ME = '/api/auth/me/'
FEEDBACK = '/api/ai/feedback/'


class SignContributionConsentTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.ada = User.objects.create_user(email='ada@example.com', password=PASSWORD)
        self.sign_in(self.ada)

    def feedback(self, **extra):
        return self.client.post(
            FEEDBACK,
            {
                'reference_text': 'hello',
                'predicted_text': 'hi',
                'kind': 'was_wrong',
                'model_version': 'v0',
                **extra,
            },
            format='json',
        )

    def test_consent_is_not_asked_until_the_user_answers(self):
        profile = self.client.get(ME).json()
        self.assertIsNone(profile['sign_contribution_consent'])

    def test_granting_consent_records_when_it_was_given(self):
        res = self.client.patch(ME, {'sign_contribution_consent': True}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.ada.profile.refresh_from_db()
        self.assertTrue(self.ada.profile.sign_contribution_consent)
        self.assertIsNotNone(self.ada.profile.sign_contribution_consent_at)

    def test_repeating_the_same_answer_keeps_the_original_timestamp(self):
        self.client.patch(ME, {'sign_contribution_consent': True}, format='json')
        self.ada.profile.refresh_from_db()
        first = self.ada.profile.sign_contribution_consent_at

        self.client.patch(ME, {'sign_contribution_consent': True}, format='json')
        self.ada.profile.refresh_from_db()
        self.assertEqual(self.ada.profile.sign_contribution_consent_at, first)

    def test_feedback_cannot_contribute_without_profile_consent(self):
        res = self.feedback(consent_to_contribute=True)
        self.assertEqual(res.status_code, 201, res.content)
        self.assertFalse(SignFeedback.objects.get().consent_to_contribute)

    def test_landmarks_are_refused_when_profile_consent_is_unanswered(self):
        res = self.feedback(include_landmarks=True, consent_to_contribute=True)
        self.assertEqual(res.status_code, 400)
        self.assertIn('consent_to_contribute', res.json())

    def test_feedback_contributes_once_consent_is_granted(self):
        self.client.patch(ME, {'sign_contribution_consent': True}, format='json')
        res = self.feedback(include_landmarks=True, consent_to_contribute=True)
        self.assertEqual(res.status_code, 201, res.content)
        self.assertTrue(SignFeedback.objects.get(pk=res.json()['id']).consent_to_contribute)

    def test_withdrawing_consent_stops_existing_feedback_contributions(self):
        self.client.patch(ME, {'sign_contribution_consent': True}, format='json')
        self.feedback(consent_to_contribute=True)
        self.assertTrue(SignFeedback.objects.get().consent_to_contribute)

        before = timezone.now()
        res = self.client.patch(ME, {'sign_contribution_consent': False}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertFalse(SignFeedback.objects.get().consent_to_contribute)
        self.ada.profile.refresh_from_db()
        self.assertFalse(self.ada.profile.sign_contribution_consent)
        self.assertGreaterEqual(self.ada.profile.sign_contribution_consent_at, before)

    def test_withdrawal_leaves_other_users_feedback_alone(self):
        ben = User.objects.create_user(email='ben@example.com', password=PASSWORD)
        ben.profile.sign_contribution_consent = True
        ben.profile.save()
        SignFeedback.objects.create(
            user=ben,
            reference_text='hi',
            predicted_text='hi',
            kind='was_right',
            model_version='v0',
            consent_to_contribute=True,
        )
        self.client.patch(ME, {'sign_contribution_consent': True}, format='json')
        self.client.patch(ME, {'sign_contribution_consent': False}, format='json')
        self.assertTrue(SignFeedback.objects.get(user=ben).consent_to_contribute)
