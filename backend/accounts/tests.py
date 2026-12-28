from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from PIL import Image
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken

from common.testing import BridgeTestCase

from .models import Profile, User

REGISTER_URL = '/api/auth/register/'
LOGIN_URL = '/api/auth/login/'
REFRESH_URL = '/api/auth/token/refresh/'
BLACKLIST_URL = '/api/auth/token/blacklist/'
ME_URL = '/api/auth/me/'
PICTURE_URL = '/api/auth/me/picture/'
USERNAME_CHECK_URL = '/api/auth/username/check/'
CONTACT_SEARCH_URL = '/api/auth/contacts/search/'
DELETE_URL = '/api/auth/account/delete/'
PASSWORD = 'Sign-language-2026!'
PHONE = '+447911123456'


def png_bytes(size=(1200, 800), color=(10, 124, 255)):
    buffer = BytesIO()
    Image.new('RGB', size, color).save(buffer, format='PNG')
    return buffer.getvalue()


class UserModelTests(TestCase):
    def test_email_is_normalized_and_profile_created(self):
        user = User.objects.create_user(email='  Ada@Example.COM ', password=PASSWORD)
        self.assertEqual(user.email, 'ada@example.com')
        self.assertTrue(Profile.objects.filter(user=user).exists())

    def test_email_is_required(self):
        with self.assertRaises(ValueError):
            User.objects.create_user(email='', password=PASSWORD)


class AuthTests(BridgeTestCase):
    def register(self, email='ada@example.com', **extra):
        payload = {'email': email, 'password': PASSWORD, 'full_name': 'Ada Lovelace', **extra}
        return self.client.post(REGISTER_URL, payload, format='json')

    def test_register_returns_tokens_and_profile(self):
        res = self.register(phone_number='+44 7911 123456')
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertTrue(body['access'])
        self.assertTrue(body['refresh'])
        self.assertEqual(body['user']['email'], 'ada@example.com')
        self.assertEqual(body['user']['display_name'], 'Ada Lovelace')
        self.assertEqual(body['user']['phone_number'], PHONE)
        self.assertFalse(body['user']['discoverable'])

    def test_register_rejects_duplicate_email_case_insensitively(self):
        self.register()
        res = self.register(email='ADA@example.com')
        self.assertEqual(res.status_code, 400)
        self.assertIn('email', res.json())

    def test_register_rejects_weak_password(self):
        res = self.client.post(
            REGISTER_URL,
            {'email': 'weak@example.com', 'password': '12345678', 'full_name': 'Weak'},
            format='json',
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn('password', res.json())

    def test_register_rejects_invalid_and_duplicate_phone(self):
        self.assertIn('phone_number', self.register(phone_number='07911123456').json())
        self.assertEqual(self.register(phone_number=PHONE).status_code, 201)
        res = self.register(email='second@example.com', phone_number=PHONE)
        self.assertEqual(res.status_code, 400)
        self.assertIn('phone_number', res.json())

    def test_login_with_email_returns_tokens(self):
        self.register()
        res = self.client.post(LOGIN_URL, {'email': 'ADA@example.com', 'password': PASSWORD}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertIn('access', res.json())

    def test_login_rejects_wrong_password(self):
        self.register()
        res = self.client.post(LOGIN_URL, {'email': 'ada@example.com', 'password': 'wrong-password-1'}, format='json')
        self.assertEqual(res.status_code, 401)
        self.assertNotIn('access', res.json())

    def test_login_does_not_accept_phone_numbers(self):
        self.register(phone_number=PHONE)
        res = self.client.post(LOGIN_URL, {'email': PHONE, 'password': PASSWORD}, format='json')
        self.assertEqual(res.status_code, 401)

    def test_refresh_rotates_and_old_refresh_token_is_rejected(self):
        first = self.register().json()
        rotated = self.client.post(REFRESH_URL, {'refresh': first['refresh']}, format='json')
        self.assertEqual(rotated.status_code, 200)
        self.assertNotEqual(rotated.json()['refresh'], first['refresh'])

        reused = self.client.post(REFRESH_URL, {'refresh': first['refresh']}, format='json')
        self.assertEqual(reused.status_code, 401)

    def test_blacklist_revokes_refresh_token(self):
        body = self.register().json()
        self.sign_in_with(body['access'])
        res = self.client.post(BLACKLIST_URL, {'refresh': body['refresh']}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(BlacklistedToken.objects.count(), 1)
        self.assertEqual(self.client.post(REFRESH_URL, {'refresh': body['refresh']}, format='json').status_code, 401)

    def test_protected_endpoints_require_a_token(self):
        self.assertEqual(self.client.get(ME_URL).status_code, 401)
        self.assertEqual(self.client.get(USERNAME_CHECK_URL, {'username': 'ada'}).status_code, 401)
        self.assertEqual(self.client.get(CONTACT_SEARCH_URL, {'q': 'ada'}).status_code, 401)

    def sign_in_with(self, access):
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')


class AccountDeleteWebTests(TestCase):
    def setUp(self):
        self.ada = User.objects.create_user(email='ada@example.com', password=PASSWORD)

    def test_form_is_served_without_signing_in(self):
        res = self.client.get('/delete-account/')
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, 'name="password"')

    def test_wrong_password_keeps_the_account(self):
        res = self.client.post('/delete-account/', {'email': 'ada@example.com', 'password': 'not-it-at-all'})
        self.assertEqual(res.status_code, 400)
        self.assertContains(res, 'Email or password is incorrect.', status_code=400)
        self.assertTrue(User.objects.filter(pk=self.ada.pk).exists())

    def test_correct_credentials_delete_the_account(self):
        res = self.client.post('/delete-account/', {'email': 'ada@example.com', 'password': PASSWORD})
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, 'has been deleted')
        self.assertFalse(User.objects.filter(pk=self.ada.pk).exists())


class ProfileTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.ada = User.objects.create_user(email='ada@example.com', password=PASSWORD)
        self.ada.profile.full_name = 'Ada Lovelace'
        self.ada.profile.save()
        self.sign_in(self.ada)

    def make_user(self, username, discoverable=True, email=None, phone=None):
        user = User.objects.create_user(email=email or f'{username}@example.com', password=PASSWORD)
        profile = user.profile
        profile.username = username
        profile.display_name = username.title()
        profile.discoverable = discoverable
        profile.phone_number = phone
        profile.save()
        return user

    def test_new_user_defaults(self):
        body = self.client.get(ME_URL).json()
        self.assertEqual(body['tour_status'], 'pending')
        self.assertIsNone(body['username'])
        self.assertIsNone(body['profile_picture_url'])
        self.assertFalse(body['discoverable'])
        self.assertTrue(body['accessibility_settings']['auto_play_sign_clips'])

    def test_patch_username_normalizes_and_allows_keeping_own_name(self):
        res = self.client.patch(ME_URL, {'username': '@Ada_Dev'}, format='json')
        self.assertEqual(res.json()['username'], 'ada_dev')
        self.assertEqual(self.client.patch(ME_URL, {'username': 'ada_dev'}, format='json').status_code, 200)

    def test_patch_username_rejects_duplicates_and_invalid_values(self):
        self.make_user('taken_name')
        dup = self.client.patch(ME_URL, {'username': 'TAKEN_NAME'}, format='json')
        self.assertEqual(dup.status_code, 400)
        self.assertIn('username', dup.json())
        self.assertEqual(self.client.patch(ME_URL, {'username': 'no'}, format='json').status_code, 400)

    def test_patch_username_can_be_cleared(self):
        self.client.patch(ME_URL, {'username': 'ada_dev'}, format='json')
        cleared = self.client.patch(ME_URL, {'username': ''}, format='json')
        self.assertIsNone(cleared.json()['username'])

    def test_patch_merges_accessibility_settings(self):
        res = self.client.patch(
            ME_URL,
            {'accessibility_settings': {'caption_font_size': 24, 'aac_quick_phrases': ['Hello']}},
            format='json',
        )
        settings_body = res.json()['accessibility_settings']
        self.assertEqual(settings_body['caption_font_size'], 24)
        self.assertEqual(settings_body['aac_quick_phrases'], ['Hello'])
        self.assertTrue(settings_body['auto_play_sign_clips'])

    def test_patch_rejects_out_of_range_accessibility_values(self):
        res = self.client.patch(ME_URL, {'accessibility_settings': {'caption_font_size': 99}}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_patch_display_name_tour_status_and_discoverable(self):
        res = self.client.patch(
            ME_URL,
            {'display_name': '  Ada  ', 'tour_status': 'skipped', 'discoverable': True},
            format='json',
        )
        body = res.json()
        self.assertEqual(body['display_name'], 'Ada')
        self.assertEqual(body['tour_status'], 'skipped')
        self.assertTrue(body['discoverable'])

    def test_patch_rejects_unknown_tour_status_and_ignores_phone(self):
        self.assertEqual(self.client.patch(ME_URL, {'tour_status': 'maybe'}, format='json').status_code, 400)
        res = self.client.patch(ME_URL, {'phone_number': PHONE}, format='json')
        self.assertIsNone(res.json()['phone_number'])

    def test_username_check_reports_available_taken_and_invalid(self):
        available = self.client.get(USERNAME_CHECK_URL, {'username': '@JohnDoe'}).json()
        self.assertTrue(available['available'])
        self.assertEqual(available['username'], 'johndoe')

        self.make_user('johndoe')
        taken = self.client.get(USERNAME_CHECK_URL, {'username': 'JOHNDOE'}).json()
        self.assertFalse(taken['available'])
        self.assertEqual(taken['reason'], 'That username is already taken.')

        for value in ['ab', 'has space', 'bad-dash', 'x' * 31, '']:
            body = self.client.get(USERNAME_CHECK_URL, {'username': value}).json()
            self.assertFalse(body['available'], value)
            self.assertIn('3 to 30', body['reason'])

    def test_picture_is_reencoded_resized_and_served_from_media(self):
        upload = SimpleUploadedFile('me.png', png_bytes(), content_type='image/png')
        res = self.client.post(PICTURE_URL, {'photo': upload}, format='multipart')
        self.assertEqual(res.status_code, 200)
        url = res.json()['profile_picture_url']
        self.assertTrue(url.startswith('http://testserver/media/profile_pictures/'))
        self.assertTrue(url.endswith('.jpg'))

        profile = Profile.objects.get(user=self.ada)
        with profile.profile_picture.open('rb') as stored:
            image = Image.open(stored)
            self.assertEqual(image.format, 'JPEG')
            self.assertLessEqual(max(image.size), 512)

    def test_replacing_picture_removes_previous_file(self):
        first = SimpleUploadedFile('a.png', png_bytes(), content_type='image/png')
        self.client.post(PICTURE_URL, {'photo': first}, format='multipart')
        old_name = Profile.objects.get(user=self.ada).profile_picture.name

        second = SimpleUploadedFile('b.png', png_bytes(color=(255, 0, 0)), content_type='image/png')
        self.assertEqual(self.client.post(PICTURE_URL, {'photo': second}, format='multipart').status_code, 200)

        profile = Profile.objects.get(user=self.ada)
        self.assertNotEqual(profile.profile_picture.name, old_name)
        self.assertFalse(profile.profile_picture.storage.exists(old_name))

    def test_remove_picture_clears_field_and_file(self):
        upload = SimpleUploadedFile('a.png', png_bytes(), content_type='image/png')
        self.client.post(PICTURE_URL, {'photo': upload}, format='multipart')
        name = Profile.objects.get(user=self.ada).profile_picture.name

        res = self.client.delete(PICTURE_URL)
        self.assertEqual(res.status_code, 200)
        self.assertIsNone(res.json()['profile_picture_url'])
        profile = Profile.objects.get(user=self.ada)
        self.assertFalse(profile.profile_picture)
        self.assertFalse(profile.profile_picture.storage.exists(name))

    def test_picture_upload_rejects_non_images_oversized_and_missing_files(self):
        text = SimpleUploadedFile('notes.png', b'not really a png', content_type='image/png')
        res = self.client.post(PICTURE_URL, {'photo': text}, format='multipart')
        self.assertEqual(res.status_code, 400)
        self.assertIn('photo', res.json())

        big = SimpleUploadedFile('big.png', b'0' * (5 * 1024 * 1024 + 1), content_type='image/png')
        res = self.client.post(PICTURE_URL, {'photo': big}, format='multipart')
        self.assertEqual(res.json()['photo'], ['Photo must be 5 MB or smaller.'])

        self.assertEqual(self.client.post(PICTURE_URL, {}, format='multipart').status_code, 400)

    def test_contact_search_finds_only_discoverable_users(self):
        self.make_user('hidden_bob', discoverable=False, email='bob@example.com', phone=PHONE)
        self.assertEqual(self.client.get(CONTACT_SEARCH_URL, {'q': 'hidden_bob'}).json()['results'], [])
        self.assertEqual(self.client.get(CONTACT_SEARCH_URL, {'q': 'bob@example.com'}).json()['results'], [])
        self.assertEqual(self.client.get(CONTACT_SEARCH_URL, {'q': PHONE}).json()['results'], [])

    def test_contact_search_matches_exact_username_email_and_phone(self):
        carol = self.make_user('carol', email='carol@example.com', phone=PHONE)

        by_username = self.client.get(CONTACT_SEARCH_URL, {'q': '@Carol'}).json()['results']
        self.assertEqual([r['id'] for r in by_username], [carol.pk])
        self.assertEqual(by_username[0]['username'], 'carol')
        self.assertIn('comm_mode', by_username[0])
        self.assertIs(by_username[0]['online'], False)
        self.assertNotIn('email', by_username[0])

        by_email = self.client.get(CONTACT_SEARCH_URL, {'q': 'CAROL@example.com'}).json()['results']
        self.assertEqual([r['id'] for r in by_email], [carol.pk])

        by_phone = self.client.get(CONTACT_SEARCH_URL, {'q': '+44 7911-123456'}).json()['results']
        self.assertEqual([r['id'] for r in by_phone], [carol.pk])

    def test_contact_search_requires_exact_matches_and_excludes_self(self):
        self.make_user('carol')
        self.assertEqual(self.client.get(CONTACT_SEARCH_URL, {'q': 'car'}).json()['results'], [])
        self.assertEqual(self.client.get(CONTACT_SEARCH_URL, {'q': '123456789'}).json()['results'], [])

        self.client.patch(ME_URL, {'username': 'ada_me', 'discoverable': True}, format='json')
        self.assertEqual(self.client.get(CONTACT_SEARCH_URL, {'q': '@ada_me'}).json()['results'], [])

    def test_delete_account_requires_correct_password(self):
        res = self.client.post(DELETE_URL, {'password': 'not-it-at-all'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertTrue(User.objects.filter(pk=self.ada.pk).exists())

    def test_delete_account_removes_user_profile_and_picture(self):
        upload = SimpleUploadedFile('a.png', png_bytes(), content_type='image/png')
        self.client.post(PICTURE_URL, {'photo': upload}, format='multipart')
        profile = Profile.objects.get(user=self.ada)
        storage = profile.profile_picture.storage
        name = profile.profile_picture.name

        res = self.client.post(DELETE_URL, {'password': PASSWORD}, format='json')
        self.assertEqual(res.status_code, 204)
        self.assertFalse(User.objects.filter(pk=self.ada.pk).exists())
        self.assertFalse(Profile.objects.filter(user_id=self.ada.pk).exists())
        self.assertFalse(storage.exists(name))
