import tempfile

from django.test import override_settings

from accounts.models import User
from common.testing import BridgeTestCase

from .capabilities import capabilities

CAPABILITIES = '/api/ai/capabilities/'
PASSWORD = 'Sign-practice-2026!'


def practice(items):
    return next(item for item in items if item['id'] == 'sign_practice')


class SignPracticeGateTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.user = User.objects.create_user(email='pat@example.com', password=PASSWORD)

    def test_practice_is_off_without_a_model_and_license(self):
        with override_settings(SIGN_PRACTICE_MODEL_PATH='', SIGN_PRACTICE_LICENSE=''):
            item = practice(capabilities())
        self.assertFalse(item['available'])
        self.assertEqual(item['tier'], 'automatic')

    def test_practice_stays_off_when_the_license_is_missing(self):
        with tempfile.NamedTemporaryFile(suffix='.onnx') as model:
            with override_settings(SIGN_PRACTICE_MODEL_PATH=model.name, SIGN_PRACTICE_LICENSE=''):
                self.assertFalse(practice(capabilities())['available'])

    def test_practice_stays_off_when_the_model_file_is_missing(self):
        with override_settings(SIGN_PRACTICE_MODEL_PATH='/nonexistent/model.onnx', SIGN_PRACTICE_LICENSE='MIT'):
            self.assertFalse(practice(capabilities())['available'])

    def test_practice_turns_on_with_a_model_file_and_a_license(self):
        with tempfile.NamedTemporaryFile(suffix='.onnx') as model:
            with override_settings(SIGN_PRACTICE_MODEL_PATH=model.name, SIGN_PRACTICE_LICENSE='MIT'):
                item = practice(capabilities())
        self.assertTrue(item['available'])
        self.assertIn('not for communication', item['summary'])

    def test_the_api_reports_practice(self):
        self.sign_in(self.user)
        items = self.client.get(CAPABILITIES).json()['capabilities']
        self.assertIn('sign_practice', {item['id'] for item in items})
