import math
import threading
from dataclasses import dataclass
from functools import lru_cache

import numpy as np
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured

SAMPLE_RATE = 16000
BYTES_PER_SECOND = SAMPLE_RATE * 2
NO_SPEECH_THRESHOLD = 0.6


@dataclass(frozen=True)
class TranscriptSegment:
    text: str
    language: str
    confidence: float
    start_ms: int
    end_ms: int


def pcm_to_samples(pcm16le):
    return np.frombuffer(pcm16le, dtype='<i2').astype(np.float32) / 32768.0


def keep_segment(text, no_speech_probability):
    return bool(text.strip()) and no_speech_probability < NO_SPEECH_THRESHOLD


class FasterWhisperEngine:
    def __init__(self, model_size, device, compute_type):
        from faster_whisper import WhisperModel

        self._model = WhisperModel(model_size, device=device, compute_type=compute_type)
        self._lock = threading.Lock()

    def transcribe(self, pcm16le, offset_ms, language=None):
        samples = pcm_to_samples(pcm16le)
        with self._lock:
            segments, info = self._model.transcribe(
                samples,
                language=language,
                beam_size=1,
                vad_filter=True,
                condition_on_previous_text=False,
            )
            kept = list(segments)
        language = (info.language or '').upper()
        return [
            TranscriptSegment(
                text=segment.text.strip(),
                language=language,
                confidence=min(1.0, max(0.0, math.exp(segment.avg_logprob))),
                start_ms=offset_ms + int(segment.start * 1000),
                end_ms=offset_ms + int(segment.end * 1000),
            )
            for segment in kept
            if keep_segment(segment.text, segment.no_speech_prob)
        ]


_load_lock = threading.Lock()


@lru_cache(maxsize=4)
def _load_engine(provider, model_size, device, compute_type):
    if provider == 'faster_whisper':
        return FasterWhisperEngine(model_size, device, compute_type)
    raise ImproperlyConfigured(f'Unknown STT_PROVIDER {provider!r}.')


def speech_engine():
    provider = settings.STT_PROVIDER
    if not provider:
        return None
    with _load_lock:
        return _load_engine(
            provider,
            settings.STT_MODEL_SIZE,
            settings.STT_DEVICE,
            settings.STT_COMPUTE_TYPE,
        )
