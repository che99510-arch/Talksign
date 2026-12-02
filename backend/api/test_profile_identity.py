import shutil
import tempfile
from io import BytesIO

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image

from .models import UserProfile

REGISTER_URL = '/api/auth/register/'
ME_URL = '/api/auth/me/'
USERNAME_CHECK_URL = '/api/auth/username/check/'
PICTURE_URL = '/api/auth/me/picture/'
PASSWORD = 'Sign-language-2026!'

MEDIA_ROOT = tempfile.mkdtemp(prefix='toksign-media-')


def png_bytes(size=(1200, 800), color=(10, 124, 255)):
    buffer = BytesIO()
    Image.new('RGB', size, color).save(buffer, format='PNG')
    return buffer.getvalue()


@override_settings(MEDIA_ROOT=MEDIA_ROOT)
class ProfileIdentityTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA_ROOT, ignore_errors=True)

    def setUp(self):
        cache.clear()
        res = self.client.post(
            REGISTER_URL,
            {'email': 'ada@example.com', 'password': PASSWORD, 'full_name': 'Ada Lovelace'},
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 201)
        self.access = res.json()['access']

    def auth(self):
        return {'HTTP_AUTHORIZATION': f'Bearer {self.access}'}

    def patch_me(self, payload):
        return self.client.patch(ME_URL, payload, content_type='application/json', **self.auth())

    def other_user_with(self, username):
        res = self.client.post(
            REGISTER_URL,
            {'email': f'{username}@example.com', 'password': PASSWORD, 'full_name': 'Other'},
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 201)
        profile = UserProfile.objects.get(user__email=f'{username}@example.com')
        profile.username = username
        profile.save(update_fields=['username'])

    def test_new_user_defaults_to_pending_tour_and_no_username(self):
        body = self.client.get(ME_URL, **self.auth()).json()
        self.assertEqual(body['tour_status'], 'pending')
        self.assertIsNone(body['username'])
        self.assertEqual(body['display_name'], '')
        self.assertIsNone(body['profile_picture_url'])

    def test_unauthenticated_requests_are_rejected(self):
        self.assertEqual(self.client.get(USERNAME_CHECK_URL, {'username': 'johndoe'}).status_code, 401)
        self.assertEqual(self.client.post(PICTURE_URL).status_code, 401)

    def test_username_check_reports_available_and_taken(self):
        available = self.client.get(USERNAME_CHECK_URL, {'username': '@JohnDoe'}, **self.auth()).json()
        self.assertTrue(available['available'])
        self.assertEqual(available['username'], 'johndoe')

        self.other_user_with('johndoe')
        taken = self.client.get(USERNAME_CHECK_URL, {'username': 'JOHNDOE'}, **self.auth()).json()
        self.assertFalse(taken['available'])
        self.assertEqual(taken['reason'], 'That username is already taken.')

    def test_username_check_rejects_invalid_values(self):
        for value in ['ab', 'has space', 'bad-dash', 'x' * 31]:
            body = self.client.get(USERNAME_CHECK_URL, {'username': value}, **self.auth()).json()
            self.assertFalse(body['available'], value)
            self.assertIn('3 to 30', body['reason'])

        empty = self.client.get(USERNAME_CHECK_URL, {'username': ''}, **self.auth()).json()
        self.assertFalse(empty['available'])

    def test_patch_username_normalizes_and_allows_keeping_own_name(self):
        res = self.patch_me({'username': '@Ada_Dev'})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['username'], 'ada_dev')

        again = self.patch_me({'username': 'ada_dev'})
        self.assertEqual(again.status_code, 200)

    def test_patch_username_rejects_duplicates_and_invalid_values(self):
        self.other_user_with('taken_name')
        dup = self.patch_me({'username': 'TAKEN_NAME'})
        self.assertEqual(dup.status_code, 400)
        self.assertIn('username', dup.json())

        bad = self.patch_me({'username': 'no'})
        self.assertEqual(bad.status_code, 400)

    def test_patch_username_can_be_cleared(self):
        self.patch_me({'username': 'ada_dev'})
        cleared = self.patch_me({'username': ''})
        self.assertEqual(cleared.status_code, 200)
        self.assertIsNone(cleared.json()['username'])

    def test_patch_display_name_and_tour_status(self):
        res = self.patch_me({'display_name': '  Ada  ', 'tour_status': 'skipped'})
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body['display_name'], 'Ada')
        self.assertEqual(body['tour_status'], 'skipped')
        self.assertEqual(body['full_name'], 'Ada Lovelace')

    def test_patch_rejects_unknown_tour_status(self):
        res = self.patch_me({'tour_status': 'maybe'})
        self.assertEqual(res.status_code, 400)

    def test_profile_picture_is_reencoded_resized_and_served_from_media(self):
        upload = SimpleUploadedFile('me.png', png_bytes(), content_type='image/png')
        res = self.client.post(PICTURE_URL, {'photo': upload}, **self.auth())
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body['profile_picture_url'].startswith('http://testserver/media/profile_pictures/'))
        self.assertTrue(body['profile_picture_url'].endswith('.jpg'))

        profile = UserProfile.objects.get(user__email='ada@example.com')
        with profile.profile_picture.open('rb') as stored:
            image = Image.open(stored)
            self.assertEqual(image.format, 'JPEG')
            self.assertLessEqual(max(image.size), 512)

    def test_replacing_picture_removes_previous_file(self):
        first = SimpleUploadedFile('a.png', png_bytes(), content_type='image/png')
        self.client.post(PICTURE_URL, {'photo': first}, **self.auth())
        old_name = UserProfile.objects.get(user__email='ada@example.com').profile_picture.name

        second = SimpleUploadedFile('b.png', png_bytes(color=(255, 0, 0)), content_type='image/png')
        self.assertEqual(self.client.post(PICTURE_URL, {'photo': second}, **self.auth()).status_code, 200)

        profile = UserProfile.objects.get(user__email='ada@example.com')
        self.assertNotEqual(profile.profile_picture.name, old_name)
        self.assertFalse(profile.profile_picture.storage.exists(old_name))

    def test_remove_picture_clears_field_and_file(self):
        upload = SimpleUploadedFile('a.png', png_bytes(), content_type='image/png')
        self.client.post(PICTURE_URL, {'photo': upload}, **self.auth())
        name = UserProfile.objects.get(user__email='ada@example.com').profile_picture.name

        res = self.client.delete(PICTURE_URL, **self.auth())
        self.assertEqual(res.status_code, 200)
        self.assertIsNone(res.json()['profile_picture_url'])
        self.assertFalse(UserProfile.objects.get(user__email='ada@example.com').profile_picture)
        self.assertFalse(UserProfile.objects.get(user__email='ada@example.com').profile_picture.storage.exists(name))

    def test_picture_upload_rejects_non_images_and_oversized_files(self):
        text = SimpleUploadedFile('notes.png', b'not really a png', content_type='image/png')
        res = self.client.post(PICTURE_URL, {'photo': text}, **self.auth())
        self.assertEqual(res.status_code, 400)
        self.assertIn('photo', res.json())

        big = SimpleUploadedFile('big.png', b'0' * (5 * 1024 * 1024 + 1), content_type='image/png')
        res = self.client.post(PICTURE_URL, {'photo': big}, **self.auth())
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['photo'], ['Photo must be 5 MB or smaller.'])

    def test_picture_upload_requires_a_file(self):
        res = self.client.post(PICTURE_URL, {}, **self.auth())
        self.assertEqual(res.status_code, 400)
