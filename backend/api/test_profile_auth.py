from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework_simplejwt.tokens import RefreshToken

from .models import UserProfile

User = get_user_model()

REGISTER_URL = '/api/auth/register/'
LOGIN_URL = '/api/auth/login/'
REFRESH_URL = '/api/auth/token/refresh/'
ME_URL = '/api/auth/me/'

VALID_PASSWORD = 'Sign-language-2026!'


class ProfileAuthTestCase(TestCase):
    def setUp(self):
        cache.clear()

    def register(self, **overrides):
        payload = {
            'email': 'Ada@Example.com',
            'password': VALID_PASSWORD,
            'full_name': 'Ada Lovelace',
            'phone_number': '+447911123456',
        }
        payload.update(overrides)
        return self.client.post(REGISTER_URL, payload, content_type='application/json')

    def auth_header(self, access):
        return {'HTTP_AUTHORIZATION': f'Bearer {access}'}


class RegisterTests(ProfileAuthTestCase):
    def test_register_creates_user_and_default_profile(self):
        res = self.register()
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertTrue(body['access'])
        self.assertTrue(body['refresh'])
        self.assertEqual(body['user']['email'], 'ada@example.com')
        self.assertEqual(body['user']['full_name'], 'Ada Lovelace')
        self.assertIsNone(body['user']['comm_mode'])
        self.assertEqual(body['user']['preferred_language'], 'en')
        self.assertEqual(body['user']['sign_system'], 'csl_asl')
        self.assertFalse(body['user']['onboarding_completed'])
        self.assertEqual(
            body['user']['accessibility_settings'],
            {
                'caption_font_size': 16,
                'high_contrast': False,
                'auto_play_sign_clips': True,
                'aac_quick_phrases': [],
            },
        )
        self.assertTrue(User.objects.filter(email='ada@example.com').exists())

    def test_register_rejects_weak_password_with_field_errors(self):
        res = self.register(password='123')
        self.assertEqual(res.status_code, 400)
        self.assertIn('password', res.json())

    def test_register_rejects_duplicate_email(self):
        self.register()
        res = self.register(phone_number='+33612345678')
        self.assertEqual(res.status_code, 400)
        self.assertIn('email', res.json())

    def test_register_rejects_duplicate_phone(self):
        self.register()
        res = self.register(email='other@example.com')
        self.assertEqual(res.status_code, 400)
        self.assertIn('phone_number', res.json())

    def test_register_without_phone_is_allowed(self):
        res = self.register(phone_number='')
        self.assertEqual(res.status_code, 201)
        self.assertIsNone(res.json()['user']['phone_number'])

    def test_register_requires_full_name(self):
        res = self.register(full_name='')
        self.assertEqual(res.status_code, 400)
        self.assertIn('full_name', res.json())


class LoginTests(ProfileAuthTestCase):
    def setUp(self):
        super().setUp()
        self.register()

    def test_login_with_email(self):
        res = self.client.post(LOGIN_URL, {'identifier': 'ADA@example.com', 'password': VALID_PASSWORD}, content_type='application/json')
        self.assertEqual(res.status_code, 200)
        self.assertIn('access', res.json())
        self.assertIn('refresh', res.json())
        self.assertEqual(res.json()['user']['email'], 'ada@example.com')

    def test_login_with_phone_number(self):
        res = self.client.post(LOGIN_URL, {'identifier': '+44 7911 123456', 'password': VALID_PASSWORD}, content_type='application/json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['user']['phone_number'], '+447911123456')

    def test_login_rejects_wrong_password(self):
        res = self.client.post(LOGIN_URL, {'identifier': 'ada@example.com', 'password': 'wrong-password'}, content_type='application/json')
        self.assertEqual(res.status_code, 401)
        self.assertEqual(res.json()['detail'], 'Incorrect email/phone or password.')

    def test_login_rejects_unknown_phone_without_leaking_detail(self):
        res = self.client.post(LOGIN_URL, {'identifier': '+33612345678', 'password': VALID_PASSWORD}, content_type='application/json')
        self.assertEqual(res.status_code, 401)

    def test_otp_only_account_cannot_log_in_with_password(self):
        UserProfile.objects.create(
            user=User.objects.create_user(username='+33699999999', email='', password=None),
            phone_number='+33699999999',
        )
        res = self.client.post(LOGIN_URL, {'identifier': '+33699999999', 'password': VALID_PASSWORD}, content_type='application/json')
        self.assertEqual(res.status_code, 401)


class RefreshTests(ProfileAuthTestCase):
    def test_refresh_returns_new_access_and_rotates_refresh(self):
        tokens = self.register().json()
        res = self.client.post(REFRESH_URL, {'refresh': tokens['refresh']}, content_type='application/json')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json()['access'])
        self.assertIn('refresh', res.json())

    def test_rotated_refresh_token_cannot_be_reused(self):
        tokens = self.register().json()
        first = self.client.post(REFRESH_URL, {'refresh': tokens['refresh']}, content_type='application/json')
        self.assertEqual(first.status_code, 200)
        reused = self.client.post(REFRESH_URL, {'refresh': tokens['refresh']}, content_type='application/json')
        self.assertEqual(reused.status_code, 401)

    def test_refresh_rejects_access_token(self):
        tokens = self.register().json()
        res = self.client.post(REFRESH_URL, {'refresh': tokens['access']}, content_type='application/json')
        self.assertEqual(res.status_code, 401)


class MeTests(ProfileAuthTestCase):
    def setUp(self):
        super().setUp()
        self.tokens = self.register().json()

    def test_me_requires_authentication(self):
        self.assertEqual(self.client.get(ME_URL).status_code, 401)

    def test_me_returns_profile(self):
        res = self.client.get(ME_URL, **self.auth_header(self.tokens['access']))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['email'], 'ada@example.com')

    def test_patch_updates_profile_fields(self):
        res = self.client.patch(
            ME_URL,
            {
                'comm_mode': 'non_speaking',
                'preferred_language': 'fr',
                'sign_system': 'lsf',
                'onboarding_completed': True,
            },
            content_type='application/json',
            **self.auth_header(self.tokens['access']),
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body['comm_mode'], 'non_speaking')
        self.assertEqual(body['preferred_language'], 'fr')
        self.assertEqual(body['sign_system'], 'lsf')
        self.assertTrue(body['onboarding_completed'])

        stored = UserProfile.objects.get(user__email='ada@example.com')
        self.assertEqual(stored.comm_mode, 'non_speaking')
        self.assertTrue(stored.onboarding_completed)

    def test_patch_rejects_invalid_comm_mode(self):
        res = self.client.patch(
            ME_URL,
            {'comm_mode': 'communities'},
            content_type='application/json',
            **self.auth_header(self.tokens['access']),
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn('comm_mode', res.json())

    def test_patch_merges_accessibility_settings(self):
        res = self.client.patch(
            ME_URL,
            {'accessibility_settings': {'high_contrast': True}},
            content_type='application/json',
            **self.auth_header(self.tokens['access']),
        )
        self.assertEqual(res.status_code, 200)
        settings_body = res.json()['accessibility_settings']
        self.assertTrue(settings_body['high_contrast'])
        self.assertEqual(settings_body['caption_font_size'], 16)
        self.assertTrue(settings_body['auto_play_sign_clips'])

    def test_patch_rejects_out_of_range_font_size(self):
        res = self.client.patch(
            ME_URL,
            {'accessibility_settings': {'caption_font_size': 500}},
            content_type='application/json',
            **self.auth_header(self.tokens['access']),
        )
        self.assertEqual(res.status_code, 400)

    def test_patch_ignores_read_only_fields(self):
        res = self.client.patch(
            ME_URL,
            {'phone_number': '+33611111111', 'photo_url': 'data:image/png;base64,AAAA'},
            content_type='application/json',
            **self.auth_header(self.tokens['access']),
        )
        self.assertEqual(res.status_code, 200)
        stored = UserProfile.objects.get(user__email='ada@example.com')
        self.assertEqual(stored.phone_number, '+447911123456')
        self.assertEqual(stored.photo_url, '')


class LegacySessionTests(ProfileAuthTestCase):
    def test_legacy_session_now_includes_refresh_token(self):
        self.register()
        res = self.client.post('/v1/auth/login', {'email': 'ada@example.com', 'password': VALID_PASSWORD}, content_type='application/json')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json()['refreshToken'])
        RefreshToken(res.json()['refreshToken'])
