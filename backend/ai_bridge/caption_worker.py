import asyncio
import json
import logging
from dataclasses import dataclass

from asgiref.sync import sync_to_async
from django.utils import timezone
from livekit import rtc

from calls.media import media_provider
from calls.models import CallLog, GroupCall, GroupCallParticipant

from .stt import BYTES_PER_SECOND, speech_engine

logger = logging.getLogger(__name__)

WORKER_IDENTITY = 'captions-worker'
PREFS_TOPIC = 'caption-prefs'
CAPTIONS_TOPIC = 'captions'
POLL_SECONDS = 2
WINDOW_BYTES = 2 * BYTES_PER_SECOND
SAMPLE_RATE = 16000
SUPPORTED_LANGUAGES = ('en', 'fr')
DEFAULT_LANGUAGE = 'en'
ROOM_NAMES = {'call': 'call-{}', 'group': 'group-call-{}'}
EVENT_PREFIXES = {'call': 'call.caption', 'group': 'group.caption'}


@dataclass(frozen=True)
class CaptionPrefs:
    enabled: bool
    language: str
    share_speech: bool = True


def parse_prefs(payload):
    try:
        body = json.loads(payload)
    except (ValueError, TypeError):
        return None
    if not isinstance(body, dict):
        return None
    enabled = body.get('enabled')
    language = body.get('language')
    share_speech = body.get('share_speech', True)
    if not isinstance(enabled, bool) or language not in SUPPORTED_LANGUAGES or not isinstance(share_speech, bool):
        return None
    return CaptionPrefs(enabled=enabled, language=language, share_speech=share_speech)


def user_id_from_identity(identity):
    if not identity or not identity.startswith('user-'):
        return None
    suffix = identity[len('user-'):]
    return int(suffix) if suffix.isdigit() else None


def encode_event(event, data):
    return json.dumps({'event': event, 'data': data}).encode()


def caption_data(call_id, speaker_id, segment):
    return {
        'call_id': call_id,
        'speaker_id': speaker_id,
        'text': segment.text,
        'language': segment.language,
        'confidence': round(segment.confidence, 3),
        'start_ms': segment.start_ms,
        'end_ms': segment.end_ms,
        'sent_at': timezone.now().isoformat(),
    }


async def load_engine():
    try:
        engine = await asyncio.to_thread(speech_engine)
    except Exception:
        logger.exception('caption engine failed to load')
        return None, 'model_load_failed'
    if engine is None:
        return None, 'not_configured'
    return engine, None


@sync_to_async
def active_sessions():
    sessions = {}
    rows = CallLog.objects.filter(status=CallLog.Status.ACTIVE).values_list('pk', 'caller_id', 'callee_id')
    for pk, caller, callee in rows:
        sessions[('call', pk)] = frozenset((caller, callee))
    members = {}
    rows = GroupCallParticipant.objects.filter(
        call__status=GroupCall.Status.ACTIVE,
        left_at__isnull=True,
    ).values_list('call_id', 'user_id')
    for call_id, user_id in rows:
        members.setdefault(call_id, set()).add(user_id)
    for call_id, user_ids in members.items():
        sessions[('group', call_id)] = frozenset(user_ids)
    return sessions


class CallCaptions:
    def __init__(self, worker, key, participant_ids):
        self.worker = worker
        self.kind, self.call_id = key
        self.room_name = ROOM_NAMES[self.kind].format(self.call_id)
        self.event_prefix = EVENT_PREFIXES[self.kind]
        self.participant_ids = frozenset(participant_ids)
        self.room = rtc.Room()
        self.prefs = {}
        self.speakers = {}
        self.states = {}
        self.room.on('track_subscribed', self._on_track_subscribed)
        self.room.on('track_unsubscribed', self._on_track_unsubscribed)
        self.room.on('data_received', self._on_data)
        self.room.on('participant_disconnected', self._on_participant_disconnected)

    async def start(self):
        credentials = media_provider().credentials(
            room=self.room_name,
            identity=WORKER_IDENTITY,
            name='Captions',
            can_publish=False,
            hidden=True,
        )
        await self.room.connect(credentials.url, credentials.token)
        logger.info('captions.joined kind=%s id=%s', self.kind, self.call_id)

    async def stop(self):
        for task in self.speakers.values():
            task.cancel()
        self.speakers.clear()
        await self.room.disconnect()
        logger.info('captions.left kind=%s id=%s', self.kind, self.call_id)

    def update_participants(self, participant_ids):
        participant_ids = frozenset(participant_ids)
        for speaker_id in self.participant_ids - participant_ids:
            self._forget(speaker_id)
        self.participant_ids = participant_ids

    def _on_track_subscribed(self, track, publication, participant):
        if track.kind != rtc.TrackKind.KIND_AUDIO:
            return
        speaker_id = user_id_from_identity(participant.identity)
        if speaker_id not in self.participant_ids:
            return
        self._cancel_speaker(speaker_id)
        self.speakers[speaker_id] = asyncio.create_task(self._transcribe(speaker_id, track))

    def _on_track_unsubscribed(self, track, publication, participant):
        speaker_id = user_id_from_identity(participant.identity)
        self._cancel_speaker(speaker_id)

    def _on_participant_disconnected(self, participant):
        self._forget(user_id_from_identity(participant.identity))

    def _forget(self, speaker_id):
        self._cancel_speaker(speaker_id)
        self.prefs.pop(speaker_id, None)

    def _on_data(self, packet):
        if packet.topic != PREFS_TOPIC or packet.participant is None:
            return
        user_id = user_id_from_identity(packet.participant.identity)
        if user_id not in self.participant_ids:
            return
        first_contact = user_id not in self.prefs
        prefs = parse_prefs(packet.data)
        if prefs is None:
            return
        self.prefs[user_id] = prefs
        if first_contact:
            asyncio.create_task(self._replay_to_newcomers())

    def _cancel_speaker(self, speaker_id):
        task = self.speakers.pop(speaker_id, None)
        if task is not None:
            task.cancel()

    def _captions_wanted(self):
        return any(prefs.enabled for prefs in self.prefs.values())

    async def _transcribe(self, speaker_id, track):
        stream = rtc.AudioStream(track, sample_rate=SAMPLE_RATE, num_channels=1)
        buffer = bytearray()
        offset_bytes = 0
        try:
            async for event in stream:
                buffer.extend(bytes(event.frame.data))
                while len(buffer) >= WINDOW_BYTES:
                    window = bytes(buffer[:WINDOW_BYTES])
                    del buffer[:WINDOW_BYTES]
                    offset_ms = offset_bytes * 1000 // BYTES_PER_SECOND
                    offset_bytes += WINDOW_BYTES
                    await self._handle_window(speaker_id, window, offset_ms)
        finally:
            await stream.aclose()

    async def _handle_window(self, speaker_id, window, offset_ms):
        if not self._captions_wanted():
            return
        speaker_prefs = self.prefs.get(speaker_id)
        if speaker_prefs is not None and not speaker_prefs.share_speech:
            return
        engine = self.worker.engine
        if engine is None:
            return await self._set_state(speaker_id, 'unavailable', self.worker.engine_reason)
        language = speaker_prefs.language if speaker_prefs else DEFAULT_LANGUAGE
        try:
            segments = await asyncio.to_thread(engine.transcribe, window, offset_ms, language)
        except Exception:
            logger.exception('transcription failed call=%s speaker=%s', self.call_id, speaker_id)
            return await self._set_state(speaker_id, 'unavailable', 'transcription_failed')
        await self._set_state(speaker_id, 'live')
        for segment in segments:
            await self._publish(self.event_prefix, caption_data(self.call_id, speaker_id, segment))

    async def _set_state(self, speaker_id, state, reason=None):
        if self.states.get(speaker_id) == (state, reason):
            return
        self.states[speaker_id] = (state, reason)
        await self._publish_status(speaker_id, state, reason)

    async def _publish_status(self, speaker_id, state, reason):
        await self._publish(f'{self.event_prefix}.status', {
            'call_id': self.call_id,
            'speaker_id': speaker_id,
            'state': state,
            'reason': reason,
        })

    async def _replay_to_newcomers(self):
        await self._publish(f'{self.event_prefix}.worker', {'call_id': self.call_id, 'state': 'ready'})
        for speaker_id, (state, reason) in self.states.items():
            await self._publish_status(speaker_id, state, reason)

    async def _publish(self, event, data):
        await self.room.local_participant.publish_data(
            encode_event(event, data),
            reliable=True,
            topic=CAPTIONS_TOPIC,
            destination_identities=[f'user-{user_id}' for user_id in self.participant_ids],
        )


class CaptionWorker:
    def __init__(self, engine, engine_reason):
        self.engine = engine
        self.engine_reason = engine_reason
        self.calls = {}

    async def run(self):
        while True:
            sessions = await active_sessions()
            for key, participant_ids in sessions.items():
                if key in self.calls:
                    self.calls[key].update_participants(participant_ids)
                    continue
                session = CallCaptions(self, key, participant_ids)
                self.calls[key] = session
                try:
                    await session.start()
                except Exception:
                    logger.exception('captions could not join kind=%s id=%s', *key)
                    del self.calls[key]
            for key in list(self.calls):
                if key not in sessions:
                    await self.calls.pop(key).stop()
            await asyncio.sleep(POLL_SECONDS)
