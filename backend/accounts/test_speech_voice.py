from common.testing import BridgeTestCase

from .models import User

PASSWORD = 'Speech-voice-2026!'


class SpeechVoiceSettingTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.user = User.objects.create_user(email='ada@example.com', password=PASSWORD)
        self.sign_in(self.user)

    def test_chosen_voice_is_saved_with_accessibility_settings(self):
        res = self.client.patch(
            '/api/auth/me/',
            {'accessibility_settings': {'speech_voice': 'com.apple.voice.compact.en-US.Samantha'}},
            format='json',
        )
        self.assertEqual(res.status_code, 200)
        self.user.profile.refresh_from_db()
        self.assertEqual(
            self.user.profile.accessibility_settings['speech_voice'],
            'com.apple.voice.compact.en-US.Samantha',
        )

    def test_empty_voice_means_device_default(self):
        self.client.patch('/api/auth/me/', {'accessibility_settings': {'speech_voice': ''}}, format='json')
        self.user.profile.refresh_from_db()
        self.assertEqual(self.user.profile.accessibility_settings['speech_voice'], '')

    def test_overlong_voice_identifier_is_rejected(self):
        res = self.client.patch(
            '/api/auth/me/',
            {'accessibility_settings': {'speech_voice': 'x' * 201}},
            format='json',
        )
        self.assertEqual(res.status_code, 400)
