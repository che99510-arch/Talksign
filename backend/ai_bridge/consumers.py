import asyncio
import json
import logging
import time

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.utils import timezone

from calls.models import CallLog
from common.realtime import publish_user
from common.ws import FORBIDDEN, UNAUTHORIZED, SessionGuard, validate_access_token

from .stt import BYTES_PER_SECOND, speech_engine

logger = logging.getLogger(__name__)

UNAVAILABLE = 4503
WINDOW_BYTES = 2 * BYTES_PER_SECOND
MAX_FRAME_BYTES = BYTES_PER_SECOND
MAX_PENDING_WINDOWS = 3
SUPPORTED_LANGUAGES = {'en': 'en', 'fr': 'fr'}


class AudioBudget:
    def __init__(self, capacity_bytes, rate_bytes_per_second, clock=time.monotonic):
        self.capacity = capacity_bytes
        self.rate = rate_bytes_per_second
        self.clock = clock
        self.tokens = float(capacity_bytes)
        self.updated = clock()

    def take(self, amount):
        now = self.clock()
        self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.rate)
        self.updated = now
        if amount > self.tokens:
            return False
        self.tokens -= amount
        return True


class CaptionConsumer(SessionGuard, AsyncWebsocketConsumer):
    async def connect(self):
        self.init_session()
        self.call_id = self.scope['url_route']['kwargs']['call_id']
        self.participants = ()
        self.language = None
        self.state = None
        self.buffer = bytearray()
        self.window_offset_bytes = 0
        self.pending = asyncio.Queue(maxsize=MAX_PENDING_WINDOWS)
        self.budget = AudioBudget(2 * BYTES_PER_SECOND, BYTES_PER_SECOND * 1.25)
        await self.accept()

    async def disconnect(self, code):
        await self.release_session()

    async def receive(self, text_data=None, bytes_data=None):
        if self.user is None:
            return await self._authenticate(text_data)
        if bytes_data is None:
            return
        await self._accept_audio(bytes_data)

    async def _authenticate(self, text_data):
        frame = _parse_auth_frame(text_data)
        if frame is None:
            return await self.close(code=UNAUTHORIZED)
        user, expires_at = await validate_access_token(frame['token'])
        if user is None:
            return await self.close(code=UNAUTHORIZED)
        participants = await self._participants(user.pk)
        if participants is None:
            return await self.close(code=FORBIDDEN)
        self.user = user
        self.participants = participants
        await self.guard_session(user.pk, expires_at)
        self.language = SUPPORTED_LANGUAGES.get(frame.get('language'))
        await self._set_state('loading')
        try:
            engine = await asyncio.to_thread(speech_engine)
        except Exception:
            logger.exception('caption engine failed to load call_id=%s', self.call_id)
            await self._set_state('unavailable', 'model_load_failed')
            return await self.close(code=UNAVAILABLE)
        if engine is None:
            await self._set_state('unavailable', 'not_configured')
            return await self.close(code=UNAVAILABLE)
        self.tasks.append(asyncio.create_task(self._transcribe_windows(engine)))
        await self._set_state('live')

    @database_sync_to_async
    def _participants(self, user_id):
        call = CallLog.objects.filter(pk=self.call_id, status=CallLog.Status.ACTIVE).first()
        if call is None or user_id not in (call.caller_id, call.callee_id):
            return None
        return (call.caller_id, call.callee_id)

    @database_sync_to_async
    def _call_active(self):
        return CallLog.objects.filter(pk=self.call_id, status=CallLog.Status.ACTIVE).exists()

    async def _accept_audio(self, frame):
        if len(frame) > MAX_FRAME_BYTES or len(frame) % 2:
            return await self.close(code=1009)
        if not self.budget.take(len(frame)):
            await self._set_state('live', 'rate_limited')
            return
        self.buffer.extend(frame)
        while len(self.buffer) >= WINDOW_BYTES:
            window = bytes(self.buffer[:WINDOW_BYTES])
            del self.buffer[:WINDOW_BYTES]
            offset_ms = self.window_offset_bytes * 1000 // BYTES_PER_SECOND
            self.window_offset_bytes += WINDOW_BYTES
            try:
                self.pending.put_nowait((offset_ms, window))
            except asyncio.QueueFull:
                await self._set_state('live', 'transcription_behind')

    async def _transcribe_windows(self, engine):
        while True:
            offset_ms, window = await self.pending.get()
            if not await self._call_active():
                await self._set_state('ended')
                return await self.close(code=1000)
            try:
                segments = await asyncio.to_thread(engine.transcribe, window, offset_ms, self.language)
            except Exception:
                logger.exception('transcription failed call_id=%s', self.call_id)
                await self._set_state('unavailable', 'transcription_failed')
                continue
            await self._set_state('live')
            for segment in segments:
                await self._fan_out('call.caption', {
                    'call_id': self.call_id,
                    'speaker_id': self.user.pk,
                    'text': segment.text,
                    'language': segment.language,
                    'confidence': round(segment.confidence, 3),
                    'start_ms': segment.start_ms,
                    'end_ms': segment.end_ms,
                    'sent_at': timezone.now().isoformat(),
                })

    async def _set_state(self, state, reason=None):
        if (state, reason) == self.state:
            return
        self.state = (state, reason)
        await self._fan_out('call.caption.status', {
            'call_id': self.call_id,
            'speaker_id': self.user.pk,
            'state': state,
            'reason': reason,
        })

    @database_sync_to_async
    def _fan_out(self, event, data):
        for user_id in self.participants:
            publish_user(user_id, event, data)


def _parse_auth_frame(text_data):
    if not text_data:
        return None
    try:
        frame = json.loads(text_data)
    except ValueError:
        return None
    if not isinstance(frame, dict) or frame.get('type') != 'auth':
        return None
    token = frame.get('token')
    if not isinstance(token, str) or not token:
        return None
    return frame
