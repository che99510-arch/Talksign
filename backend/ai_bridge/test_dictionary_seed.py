import json
import shutil
import tempfile
from io import StringIO
from pathlib import Path

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from accounts.models import User
from common.testing import MP4_BYTES, BridgeTestCase

from .models import SignClip

TEXT_TO_SIGN = '/api/ai/text-to-sign/'
PASSWORD = 'Sign-language-2026!'


class SeedSignDictionaryTests(BridgeTestCase):
    def setUp(self):
        super().setUp()
        self.user = User.objects.create_user(email='ada@example.com', password=PASSWORD)
        self.sign_in(self.user)
        self.folder = Path(tempfile.mkdtemp(prefix='bt-manifest-'))
        self.addCleanup(shutil.rmtree, self.folder, True)
        (self.folder / 'hello.mp4').write_bytes(MP4_BYTES)
        (self.folder / 'water.mp4').write_bytes(MP4_BYTES)
        (self.folder / 'fake.mp4').write_bytes(b'<html><script>alert(1)</script></html>')

    def manifest(self, *entries):
        path = self.folder / 'manifest.json'
        path.write_text(json.dumps({'entries': list(entries)}), encoding='utf-8')
        return str(path)

    def run_seed(self, path):
        out, err = StringIO(), StringIO()
        try:
            call_command('seed_sign_dictionary', path, stdout=out, stderr=err)
            failed = None
        except CommandError as exc:
            failed = str(exc)
        return out.getvalue(), err.getvalue(), failed

    def entry(self, **overrides):
        return {
            'gloss': 'HELLO',
            'terms': ['hello', 'hi'],
            'file': 'hello.mp4',
            'duration_ms': 3000,
            'verified': True,
            'validated_by': 'Dr. Reviewer',
            **overrides,
        }

    def test_verified_entry_is_served_by_text_to_sign(self):
        _, _, failed = self.run_seed(self.manifest(self.entry()))
        self.assertIsNone(failed)
        clip = SignClip.objects.get(gloss='HELLO')
        self.assertTrue(clip.verified)
        self.assertEqual(clip.validated_by, 'Dr. Reviewer')
        self.assertEqual(clip.mime_type, 'video/mp4')
        self.assertEqual(clip.terms, ['hello', 'hi'])

        body = self.client.post(TEXT_TO_SIGN, {'text': 'Hi there'}, format='json').json()
        self.assertEqual([c['gloss'] for c in body['clips']], ['HELLO'])
        self.assertEqual(body['unknown'], ['there'])

    def test_verified_entry_without_validator_is_rejected(self):
        out, err, failed = self.run_seed(self.manifest(self.entry(validated_by='')))
        self.assertIn('needs "validated_by"', err)
        self.assertIsNotNone(failed)
        self.assertFalse(SignClip.objects.exists())

    def test_unverified_entry_is_stored_but_never_served(self):
        self.run_seed(self.manifest(self.entry(verified=False, validated_by='')))
        clip = SignClip.objects.get(gloss='HELLO')
        self.assertFalse(clip.verified)
        body = self.client.post(TEXT_TO_SIGN, {'text': 'hello'}, format='json').json()
        self.assertEqual(body['clips'], [])

    def test_rerunning_the_manifest_updates_instead_of_duplicating(self):
        self.run_seed(self.manifest(self.entry()))
        first = SignClip.objects.get(gloss='HELLO')
        out, _, failed = self.run_seed(self.manifest(self.entry(duration_ms=4500)))
        self.assertIsNone(failed)
        self.assertIn('updated HELLO', out)
        self.assertEqual(SignClip.objects.filter(gloss='HELLO').count(), 1)
        self.assertEqual(SignClip.objects.get(pk=first.pk).duration_ms, 4500)

    def test_file_that_is_not_a_video_is_rejected(self):
        _, err, failed = self.run_seed(self.manifest(self.entry(file='fake.mp4')))
        self.assertIn('Unsupported file type', err)
        self.assertIsNotNone(failed)
        self.assertFalse(SignClip.objects.exists())

    def test_missing_file_and_path_escape_are_rejected(self):
        _, err, _ = self.run_seed(self.manifest(self.entry(file='missing.mp4'), self.entry(gloss='X', file='../hello.mp4')))
        self.assertIn('file not found', err)
        self.assertIn('must stay inside the manifest folder', err)
        self.assertFalse(SignClip.objects.exists())

    def test_term_already_used_by_a_verified_clip_is_rejected(self):
        self.run_seed(self.manifest(self.entry()))
        _, err, failed = self.run_seed(
            self.manifest(self.entry(gloss='WATER', terms=['hi', 'water'], file='water.mp4'))
        )
        self.assertIn('hi already maps to HELLO', err)
        self.assertIsNotNone(failed)
        self.assertFalse(SignClip.objects.filter(gloss='WATER').exists())

    def test_good_entries_load_even_when_another_is_rejected(self):
        _, err, failed = self.run_seed(
            self.manifest(self.entry(file='missing.mp4', gloss='BAD'), self.entry(gloss='WATER', terms=['water'], file='water.mp4'))
        )
        self.assertIsNotNone(failed)
        self.assertIn('1 of 2 entries were rejected', failed)
        self.assertTrue(SignClip.objects.filter(gloss='WATER', verified=True).exists())
        self.assertFalse(SignClip.objects.filter(gloss='BAD').exists())

    def test_unreadable_manifest_fails_clearly(self):
        bad = self.folder / 'broken.json'
        bad.write_text('{"clips": []}', encoding='utf-8')
        with self.assertRaisesMessage(CommandError, 'Cannot read manifest'):
            call_command('seed_sign_dictionary', str(bad), stdout=StringIO(), stderr=StringIO())


class SeedSignDictionaryNoServerTests(TestCase):
    def test_empty_manifest_loads_nothing_and_succeeds(self):
        folder = Path(tempfile.mkdtemp(prefix='bt-manifest-'))
        self.addCleanup(shutil.rmtree, folder, True)
        path = folder / 'manifest.json'
        path.write_text('{"entries": []}', encoding='utf-8')
        out = StringIO()
        call_command('seed_sign_dictionary', str(path), stdout=out, stderr=StringIO())
        self.assertEqual(out.getvalue(), '')
        self.assertFalse(SignClip.objects.exists())
