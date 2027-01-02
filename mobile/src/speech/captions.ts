export type CaptionLine = {
  id: string;
  callId: number;
  speakerId: number;
  text: string;
  language: string;
  confidence: number;
  startMs: number;
  endMs: number;
  sentAt: string;
};

export type CaptionStatus = {
  callId: number;
  speakerId: number;
  state: 'loading' | 'live' | 'unavailable' | 'ended';
  reason: string | null;
};

export const MAX_CAPTION_LINES = 6;

const REASON_TEXT: Record<string, string> = {
  not_configured: 'speech recognition is not set up on the server',
  model_load_failed: 'the speech model failed to load on the server',
  transcription_failed: 'the server could not transcribe the last few seconds',
  transcription_behind: 'the server is falling behind, so some speech was skipped',
  rate_limited: 'audio is arriving faster than it can be sent',
  microphone: 'this device could not open the microphone',
};

export function captionReasonText(reason: string | null): string {
  if (!reason) return 'the connection to the caption service was lost';
  return REASON_TEXT[reason] ?? 'the caption service reported an error';
}

export function confidencePercent(confidence: number): string {
  return `${Math.round(Math.min(1, Math.max(0, confidence)) * 100)}%`;
}

export function parseCaptionLine(data: unknown): CaptionLine | null {
  if (!isRecord(data)) return null;
  const { call_id, speaker_id, text, language, confidence, start_ms, end_ms, sent_at } = data;
  if (
    typeof call_id !== 'number' ||
    typeof speaker_id !== 'number' ||
    typeof text !== 'string' ||
    !text.trim() ||
    typeof language !== 'string' ||
    typeof confidence !== 'number' ||
    typeof start_ms !== 'number' ||
    typeof end_ms !== 'number' ||
    typeof sent_at !== 'string'
  ) {
    return null;
  }
  return {
    id: `${call_id}-${speaker_id}-${start_ms}-${end_ms}-${sent_at}`,
    callId: call_id,
    speakerId: speaker_id,
    text: text.trim(),
    language,
    confidence,
    startMs: start_ms,
    endMs: end_ms,
    sentAt: sent_at,
  };
}

export function parseCaptionStatus(data: unknown): CaptionStatus | null {
  if (!isRecord(data)) return null;
  const { call_id, speaker_id, state, reason } = data;
  if (typeof call_id !== 'number' || typeof speaker_id !== 'number') return null;
  if (state !== 'loading' && state !== 'live' && state !== 'unavailable' && state !== 'ended') return null;
  return {
    callId: call_id,
    speakerId: speaker_id,
    state,
    reason: typeof reason === 'string' ? reason : null,
  };
}

export function captionBanner({
  connectionOk,
  enabled,
  captionError,
  workerSilent,
  selfStatus,
  peerStatus,
  peerName,
}: {
  connectionOk: boolean;
  enabled: boolean;
  captionError: string | null;
  workerSilent: boolean;
  selfStatus: CaptionStatus | null;
  peerStatus: CaptionStatus | null;
  peerName: string;
}): string | null {
  if (!connectionOk) return 'Reconnecting. Live captions pause until the connection returns.';
  if (!enabled) return null;
  if (captionError) return `Captions stopped: ${captionError}`;
  if (workerSilent) return 'The caption service has not responded. Captions will not appear until it is running.';
  if (selfStatus?.state === 'unavailable') {
    return `Your captions are unavailable: ${captionReasonText(selfStatus.reason)}.`;
  }
  if (peerStatus?.state === 'unavailable') {
    return `Captions from ${peerName} are unavailable: ${captionReasonText(peerStatus.reason)}.`;
  }
  if (!selfStatus || selfStatus.state === 'loading') return 'Starting live captions.';
  return null;
}

export function groupCaptionBanner({
  connectionOk,
  enabled,
  hasRoom,
  captionError,
  workerSilent,
  statuses,
  selfId,
  nameOf,
}: {
  connectionOk: boolean;
  enabled: boolean;
  hasRoom: boolean;
  captionError: string | null;
  workerSilent: boolean;
  statuses: Record<number, CaptionStatus>;
  selfId: number;
  nameOf: (userId: number) => string;
}): string | null {
  if (connectionOk && enabled && !hasRoom) return 'Captions start once the call media connects.';
  const unavailablePeer =
    Object.values(statuses).find((status) => status.speakerId !== selfId && status.state === 'unavailable') ?? null;
  return captionBanner({
    connectionOk,
    enabled,
    captionError,
    workerSilent,
    selfStatus: statuses[selfId] ?? null,
    peerStatus: unavailablePeer,
    peerName: unavailablePeer ? nameOf(unavailablePeer.speakerId) : '',
  });
}

export function appendCaptionLine(lines: CaptionLine[], line: CaptionLine): CaptionLine[] {
  if (lines.some((existing) => existing.id === line.id)) return lines;
  return [...lines, line].slice(-MAX_CAPTION_LINES);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
