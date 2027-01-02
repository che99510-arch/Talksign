import json

from asgiref.sync import async_to_sync
from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from accounts.models import User
from calls.models import GroupCall, GroupCallParticipant
from chat.models import Conversation, Participant

from .caption_worker import CallCaptions, active_sessions, caption_data, encode_event, parse_prefs, user_id_from_identity
from .stt import TranscriptSegment


class PrefsTests(SimpleTestCase):
    def test_valid_prefs_parse(self):
        prefs = parse_prefs(json.dumps({'enabled': True, 'language': 'fr'}).encode())
        self.assertTrue(prefs.enabled)
        self.assertEqual(prefs.language, 'fr')

    def test_invalid_prefs_are_ignored(self):
        for payload in (
            b'not json',
            b'[]',
            b'{"enabled": "yes", "language": "en"}',
            b'{"enabled": true, "language": "de"}',
            b'{"enabled": true, "language": "en", "share_speech": "no"}',
        ):
            self.assertIsNone(parse_prefs(payload), payload)

    def test_speech_is_shared_unless_a_member_opts_out(self):
        self.assertTrue(parse_prefs(json.dumps({'enabled': True, 'language': 'en'}).encode()).share_speech)
        opted_out = parse_prefs(json.dumps({'enabled': True, 'language': 'en', 'share_speech': False}).encode())
        self.assertFalse(opted_out.share_speech)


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


class GroupSessionTests(TestCase):
    def setUp(self):
        self.alice, self.bob, self.dave = (
            User.objects.create_user(email=f'{name}@example.com', password='Correct-horse-battery-9')
            for name in ('alice', 'bob', 'dave')
        )
        self.group = Conversation.objects.create(kind=Conversation.Kind.GROUP, title='Crew')
        for user in (self.alice, self.bob, self.dave):
            Participant.objects.create(conversation=self.group, user=user)

    def start_call(self, status=GroupCall.Status.ACTIVE):
        call = GroupCall.objects.create(conversation=self.group, started_by=self.alice, media='audio', status=status)
        GroupCallParticipant.objects.create(call=call, user=self.alice)
        return call

    def test_live_group_members_form_a_session(self):
        call = self.start_call()
        GroupCallParticipant.objects.create(call=call, user=self.bob)
        GroupCallParticipant.objects.create(call=call, user=self.dave, left_at=timezone.now())
        sessions = async_to_sync(active_sessions)()
        self.assertEqual(sessions, {('group', call.pk): frozenset({self.alice.pk, self.bob.pk})})

    def test_ended_group_calls_are_not_sessions(self):
        self.start_call(status=GroupCall.Status.ENDED)
        self.assertEqual(async_to_sync(active_sessions)(), {})


class SpeechConsentTests(SimpleTestCase):
    class FakeEngine:
        def __init__(self):
            self.calls = 0

        def transcribe(self, window, offset_ms, language):
            self.calls += 1
            return []

    def session_with(self, *, speaker_share, viewer_enabled=True):
        engine = self.FakeEngine()
        worker = type('Worker', (), {'engine': engine, 'engine_reason': None})()
        session = CallCaptions(worker=worker, key=('group', 9), participant_ids={1, 2})
        session.prefs = {
            2: parse_prefs(json.dumps({'enabled': viewer_enabled, 'language': 'en'}).encode()),
            1: parse_prefs(json.dumps({'enabled': True, 'language': 'en', 'share_speech': speaker_share}).encode()),
        }
        session._set_state = lambda *args, **kwargs: _noop()
        return session, engine

    def test_opted_out_speaker_is_not_transcribed(self):
        session, engine = self.session_with(speaker_share=False)
        async_to_sync(session._handle_window)(1, b'\x00' * 32000, 0)
        self.assertEqual(engine.calls, 0)

    def test_sharing_speaker_is_transcribed(self):
        session, engine = self.session_with(speaker_share=True)
        async_to_sync(session._handle_window)(1, b'\x00' * 32000, 0)
        self.assertEqual(engine.calls, 1)


async def _noop():
    return None


class GroupCaptionNamingTests(SimpleTestCase):
    def test_group_sessions_use_their_own_room_and_events(self):
        session = CallCaptions(worker=None, key=('group', 7), participant_ids={1, 2})
        self.assertEqual(session.room_name, 'group-call-7')
        self.assertEqual(session.event_prefix, 'group.caption')

    def test_one_to_one_sessions_keep_their_room_and_events(self):
        session = CallCaptions(worker=None, key=('call', 7), participant_ids={1, 2})
        self.assertEqual(session.room_name, 'call-7')
        self.assertEqual(session.event_prefix, 'call.caption')
