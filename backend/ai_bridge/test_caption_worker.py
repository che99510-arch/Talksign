import json

from django.test import SimpleTestCase

from .caption_worker import caption_data, encode_event, parse_prefs, user_id_from_identity
from .stt import TranscriptSegment


class PrefsTests(SimpleTestCase):
    def test_valid_prefs_parse(self):
        prefs = parse_prefs(json.dumps({'enabled': True, 'language': 'fr'}).encode())
        self.assertTrue(prefs.enabled)
        self.assertEqual(prefs.language, 'fr')

    def test_invalid_prefs_are_ignored(self):
        for payload in (b'not json', b'[]', b'{"enabled": "yes", "language": "en"}', b'{"enabled": true, "language": "de"}'):
            self.assertIsNone(parse_prefs(payload), payload)


class IdentityTests(SimpleTestCase):
    def test_user_identity_maps_to_user_id(self):
        self.assertEqual(user_id_from_identity('user-42'), 42)

    def test_other_identities_are_not_users(self):
        for identity in ('captions-worker', 'user-', 'user-abc', '', None):
            self.assertIsNone(user_id_from_identity(identity), identity)


class EventEncodingTests(SimpleTestCase):
    def test_event_round_trips(self):
        body = json.loads(encode_event('call.caption.status', {'state': 'live', 'reason': None}))
        self.assertEqual(body, {'event': 'call.caption.status', 'data': {'state': 'live', 'reason': None}})

    def test_caption_data_matches_client_contract(self):
        segment = TranscriptSegment(text='hello there', language='en', confidence=0.91234, start_ms=0, end_ms=800)
        data = caption_data(7, 3, segment)
        self.assertEqual(data['text'], 'hello there')
        self.assertEqual(data['confidence'], 0.912)
        self.assertIsInstance(data['sent_at'], str)
        self.assertEqual(set(data), {'call_id', 'speaker_id', 'text', 'language', 'confidence', 'start_ms', 'end_ms', 'sent_at'})
