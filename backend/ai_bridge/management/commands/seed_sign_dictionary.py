import json
from pathlib import Path

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from common.storage import delete_stored_file
from common.uploads import SIGN_VIDEO_TYPES, UploadRejected, validate_media_upload

from ...dictionary import SIGN_CLIP_MAX_BYTES, find_term_clashes, normalize_terms
from ...models import SignClip


class EntryRejected(Exception):
    pass


class Command(BaseCommand):
    help = (
        'Load sign clips from a JSON manifest. Clip files resolve relative to the manifest. '
        'An entry is served only when "verified" is true and "validated_by" names the reviewer.'
    )

    def add_arguments(self, parser):
        parser.add_argument('manifest', help='Path to the manifest JSON file.')

    def handle(self, *args, **options):
        manifest = Path(options['manifest']).resolve()
        try:
            entries = json.loads(manifest.read_text(encoding='utf-8'))['entries']
        except (OSError, ValueError, KeyError, TypeError) as exc:
            raise CommandError(f'Cannot read manifest {manifest}: {exc}')
        if not isinstance(entries, list):
            raise CommandError('"entries" must be a list.')

        failed = 0
        for number, entry in enumerate(entries, start=1):
            try:
                outcome = self.load_entry(entry, manifest.parent)
            except EntryRejected as exc:
                failed += 1
                self.stderr.write(f'entry {number}: rejected: {exc}')
                continue
            self.stdout.write(f'entry {number}: {outcome}')

        if failed:
            raise CommandError(f'{failed} of {len(entries)} entries were rejected; the others were loaded.')

    def load_entry(self, entry, base):
        if not isinstance(entry, dict):
            raise EntryRejected('each entry must be an object')

        gloss = entry.get('gloss')
        if not isinstance(gloss, str) or not gloss.strip():
            raise EntryRejected('"gloss" is required')
        gloss = gloss.strip().upper()
        if len(gloss) > 40:
            raise EntryRejected('"gloss" must be 40 characters or fewer')

        terms = entry.get('terms')
        if not isinstance(terms, list) or not all(isinstance(t, str) for t in terms):
            raise EntryRejected('"terms" must be a list of strings')
        keys = normalize_terms(terms)
        if not keys:
            raise EntryRejected('"terms" needs at least one English word or phrase')

        duration_ms = entry.get('duration_ms')
        if isinstance(duration_ms, bool) or not isinstance(duration_ms, int) or duration_ms <= 0:
            raise EntryRejected('"duration_ms" must be a positive integer')

        validated_by = entry.get('validated_by') or ''
        if not isinstance(validated_by, str):
            raise EntryRejected('"validated_by" must be a string')
        validated_by = validated_by.strip()[:120]
        verified = entry.get('verified', False)
        if not isinstance(verified, bool):
            raise EntryRejected('"verified" must be true or false')
        if verified and not validated_by:
            raise EntryRejected(f'{gloss}: a verified clip needs "validated_by"')

        path = self.clip_path(entry.get('file'), base, gloss)
        data = path.read_bytes()
        if len(data) > SIGN_CLIP_MAX_BYTES:
            raise EntryRejected(f'{gloss}: clip is larger than the 25 MB limit')
        upload = SimpleUploadedFile(path.name, data)
        try:
            mime = validate_media_upload(upload, SIGN_VIDEO_TYPES, SIGN_CLIP_MAX_BYTES)
        except UploadRejected as exc:
            raise EntryRejected(f'{gloss}: {path.name}: {exc}')

        existing = SignClip.objects.filter(gloss=gloss).first()
        if verified:
            clashes = find_term_clashes(keys, exclude_pk=existing.pk if existing else None)
            if clashes:
                other, overlap = clashes[0]
                raise EntryRejected(f'{gloss}: {", ".join(overlap)} already maps to {other}')

        clip = existing or SignClip(gloss=gloss)
        previous_video = clip.video if existing else None
        with transaction.atomic():
            clip.terms = keys
            clip.duration_ms = duration_ms
            clip.verified = verified
            clip.validated_by = validated_by if verified else ''
            clip.mime_type = mime
            clip.video = upload
            clip.save()
            if previous_video and previous_video.name != clip.video.name:
                delete_stored_file(previous_video)

        action = 'updated' if existing else 'created'
        state = 'verified' if verified else 'unverified (not served until verified)'
        return f'{action} {gloss} as {state}'

    def clip_path(self, relative, base, gloss):
        if not isinstance(relative, str) or not relative:
            raise EntryRejected(f'{gloss}: "file" is required')
        path = (base / relative).resolve()
        if not path.is_relative_to(base):
            raise EntryRejected(f'{gloss}: "file" must stay inside the manifest folder')
        if not path.is_file():
            raise EntryRejected(f'{gloss}: file not found: {relative}')
        return path
