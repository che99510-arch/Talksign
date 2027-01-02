import asyncio
import json
import wave
from pathlib import Path

from channels.layers import channel_layers, get_channel_layer
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from django.test import SimpleTestCase, TransactionTestCase, override_settings
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import User
from calls.models import CallLog
from common.realtime import user_group
from config.routing import websocket_urlpatterns

from .consumers import AudioBudget, _parse_auth_frame
from .stt import BYTES_PER_SECOND, FasterWhisperEngine, keep_segment, pcm_to_samples

FIXTURE = Path(__file__).parent / 'fixtures' / 'jfk_16k_mono.wav'
PASSWORD = 'Caption-test-pw-2026!'
CAPTION_PATH = '/ws/calls/{}/captions/'


def read_fixture_pcm():
    with wave.open(str(FIXTURE)) as wav:
        assert wav.getnchannels() == 1 and wav.getframerate() == 16000 and wav.getsampwidth() == 2
        return wav.readframes(wav.getnframes())


class AudioBudgetTests(SimpleTestCase):
    def test_allows_burst_up_to_capacity_then_refuses(self):
        clock = [0.0]
        budget = AudioBudget(100, 10, clock=lambda: clock[0])
        self.assertTrue(budget.take(60))
        self.assertTrue(budget.take(40))
        self.assertFalse(budget.take(1))

    def test_refills_at_configured_rate_and_caps_at_capacity(self):
        clock = [0.0]
        budget = AudioBudget(100, 10, clock=lambda: clock[0])
        budget.take(100)
        clock[0] = 5.0
        self.assertTrue(budget.take(50))
        self.assertFalse(budget.take(1))
        clock[0] = 1000.0
        self.assertFalse(budget.take(101))
        self.assertTrue(budget.take(100))


class SegmentFilterTests(SimpleTestCase):
    def test_drops_blank_text(self):
        self.assertFalse(keep_segment('   ', 0.0))

    def test_drops_segments_the_model_judges_silent(self):
        self.assertFalse(keep_segment('thank you', 0.9))

    def test_keeps_speech(self):
        self.assertTrue(keep_segment('ask not', 0.1))

    def test_pcm_samples_are_normalised(self):
        samples = pcm_to_samples(b'\xff\x7f' + b'\x00\x80')
        self.assertAlmostEqual(float(samples[0]), 32767 / 32768, places=5)
        self.assertEqual(float(samples[1]), -1.0)


class AuthFrameTests(SimpleTestCase):
    def test_accepts_auth_frame_with_token(self):
        frame = _parse_auth_frame(json.dumps({'type': 'auth', 'token': 'abc', 'language': 'fr'}))
        self.assertEqual(frame['token'], 'abc')
        self.assertEqual(frame['language'], 'fr')

    def test_rejects_malformed_frames(self):
        self.assertIsNone(_parse_auth_frame(None))
        self.assertIsNone(_parse_auth_frame('not json'))
        self.assertIsNone(_parse_auth_frame(json.dumps({'type': 'typing', 'token': 'abc'})))
        self.assertIsNone(_parse_auth_frame(json.dumps({'type': 'auth', 'token': ''})))
        self.assertIsNone(_parse_auth_frame(json.dumps({'type': 'auth', 'token': 7})))


class FasterWhisperRealModelTests(SimpleTestCase):
    def test_transcribes_real_speech_with_language_and_confidence(self):
        engine = FasterWhisperEngine('base', 'cpu', 'int8')
        pcm = read_fixture_pcm()
        segments = engine.transcribe(pcm, 0, 'en')
        text = ' '.join(segment.text for segment in segments).lower()
        self.assertIn('country', text)
        self.assertTrue(segments)
        for segment in segments:
            self.assertEqual(segment.language, 'EN')
            self.assertGreater(segment.confidence, 0.0)
            self.assertLessEqual(segment.confidence, 1.0)
            self.assertGreaterEqual(segment.start_ms, 0)
            self.assertGreater(segment.end_ms, segment.start_ms)


class CaptionSocketTests(TransactionTestCase):
    def setUp(self):
        channel_layers.backends.clear()
        self.caller = User.objects.create_user('caller-cap@example.com', PASSWORD)
        self.callee = User.objects.create_user('callee-cap@example.com', PASSWORD)
        self.outsider = User.objects.create_user('outsider-cap@example.com', PASSWORD)
        self.call = CallLog.objects.create(
            caller=self.caller, callee=self.callee, status=CallLog.Status.ACTIVE,
        )
        self.router = URLRouter(websocket_urlpatterns)
        self.tokens = {
            user.pk: str(RefreshToken.for_user(user).access_token)
            for user in (self.caller, self.callee, self.outsider)
        }

    def token(self, user):
        return self.tokens[user.pk]

    def communicator(self):
        return WebsocketCommunicator(self.router, CAPTION_PATH.format(self.call.pk))

    async def listen(self, user):
        layer = get_channel_layer()
        channel = await layer.new_channel()
        await layer.group_add(user_group(user.pk), channel)
        return channel

    async def next_event(self, channel, event, timeout=60):
        layer = get_channel_layer()
        while True:
            message = await asyncio.wait_for(layer.receive(channel), timeout)
            if message['event'] == event:
                return message['data']

    async def next_status(self, channel, state, timeout=60):
        while True:
            data = await self.next_event(channel, 'call.caption.status', timeout)
            if data['state'] == state:
                return data

    async def test_rejects_invalid_token_with_unauthorized(self):
        communicator = self.communicator()
        await communicator.connect()
        await communicator.send_to(text_data=json.dumps({'type': 'auth', 'token': 'bogus'}))
        output = await communicator.receive_output()
        self.assertEqual(output['type'], 'websocket.close')
        self.assertEqual(output['code'], 4401)

    async def test_rejects_non_participant_with_forbidden(self):
        communicator = self.communicator()
        await communicator.connect()
        await communicator.send_to(text_data=json.dumps({
            'type': 'auth', 'token': self.token(self.outsider),
        }))
        output = await communicator.receive_output()
        self.assertEqual(output['code'], 4403)

    @override_settings(STT_PROVIDER='')
    async def test_reports_unavailable_when_no_speech_engine_is_configured(self):
        caller_channel = await self.listen(self.caller)
        communicator = self.communicator()
        await communicator.connect()
        await communicator.send_to(text_data=json.dumps({
            'type': 'auth', 'token': self.token(self.caller),
        }))
        status = await self.next_status(caller_channel, 'unavailable')
        self.assertEqual(status['reason'], 'not_configured')
        self.assertEqual(status['speaker_id'], self.caller.pk)
        output = await communicator.receive_output()
        self.assertEqual(output['code'], 4503)

    @override_settings(STT_PROVIDER='faster_whisper', STT_MODEL_SIZE='base',
                       STT_DEVICE='cpu', STT_COMPUTE_TYPE='int8')
    async def test_streams_real_speech_into_captions_for_both_participants(self):
        caller_channel = await self.listen(self.caller)
        callee_channel = await self.listen(self.callee)
        communicator = self.communicator()
        await communicator.connect()
        await communicator.send_to(text_data=json.dumps({
            'type': 'auth', 'token': self.token(self.caller), 'language': 'en',
        }))
        await self.next_status(caller_channel, 'live')

        pcm = read_fixture_pcm() + b'\x00' * (2 * BYTES_PER_SECOND)
        frame_bytes = BYTES_PER_SECOND // 2
        for start in range(0, len(pcm), frame_bytes):
            await communicator.send_to(bytes_data=pcm[start:start + frame_bytes])
            await asyncio.sleep(0.4)

        captions = []
        while not any('country' in c['text'].lower() for c in captions):
            captions.append(await self.next_event(caller_channel, 'call.caption'))
        for caption in captions:
            self.assertEqual(caption['speaker_id'], self.caller.pk)
            self.assertEqual(caption['call_id'], self.call.pk)
            self.assertEqual(caption['language'], 'EN')
            self.assertTrue(0.0 < caption['confidence'] <= 1.0)
            self.assertIn('sent_at', caption)
        callee_caption = await self.next_event(callee_channel, 'call.caption')
        self.assertEqual(callee_caption['speaker_id'], self.caller.pk)

        await communicator.disconnect()
