import os
from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from unittest import mock

from django.db import OperationalError
from django.test import SimpleTestCase, TestCase, override_settings
from storages.backends.s3 import S3Storage
from PIL import Image

from .images import ImageRejected, process_profile_photo
from .storage import PrivateFileSystemStorage, delete_stored_file, private_storage
from .testing import M4A_BYTES, MP4_BYTES, OGG_BYTES, WEBM_BYTES
from .uploads import MB, UploadRejected, sniff_mime, validate_media_upload

PNG_HEADER = b'\x89PNG\r\n\x1a\n' + b'\x00' * 32


class PrivacyPolicyPageTests(TestCase):
    def test_renders_the_policy_as_html(self):
        res = self.client.get('/privacy/')
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, '<h1')
        self.assertContains(res, 'che44367@gmail.com')
        self.assertNotContains(res, '**')


class SniffMimeTests(SimpleTestCase):
    def test_recognizes_supported_containers(self):
        cases = {
            b'\xff\xd8\xff\xe0' + b'\x00' * 8: 'image/jpeg',
            PNG_HEADER: 'image/png',
            b'RIFF\x00\x00\x00\x00WEBPVP8 ': 'image/webp',
            b'RIFF\x00\x00\x00\x00WAVEfmt ': 'audio/wav',
            OGG_BYTES: 'audio/ogg',
            b'ID3\x03\x00': 'audio/mpeg',
            M4A_BYTES: 'audio/mp4',
            MP4_BYTES: 'video/mp4',
            WEBM_BYTES: 'video/webm',
        }
        for head, expected in cases.items():
            self.assertEqual(sniff_mime(head), expected, head[:12])

    def test_rejects_text_markup_and_spoofed_extensions(self):
        self.assertIsNone(sniff_mime(b'<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'))
        self.assertIsNone(sniff_mime(b'<html><script>alert(1)</script></html>'))
        self.assertIsNone(sniff_mime(b'not really a png'))


class ValidateMediaUploadTests(SimpleTestCase):
    def upload(self, data, name='clip.mp4'):
        return SimpleUploadedFile(name, data, content_type='application/octet-stream')

    def test_accepts_allowed_type_and_rewinds(self):
        uploaded = self.upload(MP4_BYTES)
        self.assertEqual(validate_media_upload(uploaded, {'video/mp4'}, 1024), 'video/mp4')
        self.assertEqual(uploaded.tell(), 0)

    def test_rejects_wrong_type_empty_and_oversized_files(self):
        with self.assertRaisesMessage(UploadRejected, 'Unsupported file type.'):
            validate_media_upload(self.upload(WEBM_BYTES), {'video/mp4'}, 1024)
        with self.assertRaisesMessage(UploadRejected, 'The file is empty.'):
            validate_media_upload(self.upload(b''), {'video/mp4'}, 1024)
        with self.assertRaisesMessage(UploadRejected, 'File must be 1 MB or smaller.'):
            validate_media_upload(self.upload(MP4_BYTES + b'0' * MB), {'video/mp4'}, MB)


class PrivateStorageTests(TestCase):
    def test_location_follows_private_media_root(self):
        storage = PrivateFileSystemStorage()
        with override_settings(PRIVATE_MEDIA_ROOT='/tmp/bt-private-check'):
            self.assertEqual(storage.location, os.path.abspath('/tmp/bt-private-check'))

    def test_delete_stored_file_ignores_empty_fields(self):
        class Empty:
            name = None

        delete_stored_file(Empty())


class PrivateStorageBackendTests(SimpleTestCase):
    def test_local_mode_uses_the_private_filesystem(self):
        with override_settings(MEDIA_STORAGE='local'):
            self.assertIsInstance(private_storage(), PrivateFileSystemStorage)

    def test_s3_mode_signs_urls_for_the_configured_bucket(self):
        s3_settings = dict(
            MEDIA_STORAGE='s3',
            AWS_STORAGE_BUCKET_NAME='bridgesign-private',
            AWS_S3_ENDPOINT_URL='https://r2.example.test',
            AWS_S3_REGION_NAME='auto',
            AWS_ACCESS_KEY_ID='test-key',
            AWS_SECRET_ACCESS_KEY='test-secret',
            AWS_QUERYSTRING_AUTH=True,
            AWS_QUERYSTRING_EXPIRE=600,
        )
        with override_settings(**s3_settings):
            storage = private_storage()
            self.assertIsInstance(storage, S3Storage)
            url = storage.url('chat/voice/clip.m4a')
        self.assertIn('bridgesign-private', url)
        self.assertIn('X-Amz-Expires=600', url)
        self.assertIn('X-Amz-Signature=', url)


class HealthCheckTests(TestCase):
    def test_reports_ok_when_the_database_answers(self):
        res = self.client.get('/health')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {'ok': True})

    def test_reports_unavailable_when_the_database_is_down(self):
        with mock.patch('common.views.connection.cursor', side_effect=OperationalError('down')):
            res = self.client.get('/health')
        self.assertEqual(res.status_code, 503)
        self.assertEqual(res.json(), {'ok': False, 'database': False})


class ProfilePhotoTests(SimpleTestCase):
    def test_transparent_png_is_flattened_to_jpeg(self):
        buffer = BytesIO()
        Image.new('RGBA', (900, 900), (0, 0, 0, 0)).save(buffer, format='PNG')
        result = process_profile_photo(SimpleUploadedFile('a.png', buffer.getvalue(), content_type='image/png'))
        image = Image.open(BytesIO(result.read()))
        self.assertEqual(image.format, 'JPEG')
        self.assertEqual(image.getpixel((0, 0)), (255, 255, 255))
        self.assertLessEqual(max(image.size), 512)

    def test_non_image_is_rejected(self):
        with self.assertRaises(ImageRejected):
            process_profile_photo(SimpleUploadedFile('a.png', b'hello', content_type='image/png'))
