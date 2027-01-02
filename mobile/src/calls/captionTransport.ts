import type { PreferredLanguage } from '../api/types';

export const CAPTIONS_TOPIC = 'captions';
export const CAPTION_PREFS_TOPIC = 'caption-prefs';
export const CAPTION_PREFS_HEARTBEAT_MS = 3000;
export const CAPTION_WORKER_SILENT_MS = 10_000;
export const CAPTION_PREFS_STALE_MS = 9_000;

export type CaptionEnvelope = { event: string; data: unknown };

export function decodeCaptionEnvelope(payload: Uint8Array): CaptionEnvelope | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(payload));
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const { event, data } = parsed as Record<string, unknown>;
  if (typeof event !== 'string') return null;
  return { event, data };
}

export type CaptionPrefs = { enabled: boolean; language: PreferredLanguage; shareSpeech: boolean };

export function encodeCaptionPrefs(
  enabled: boolean,
  language: PreferredLanguage,
  shareSpeech: boolean = true,
): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(JSON.stringify({ enabled, language, share_speech: shareSpeech }));
}

export function parseCaptionPrefs(payload: Uint8Array): CaptionPrefs | null {
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(payload));
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const { enabled, language, share_speech: shareSpeech } = body as Record<string, unknown>;
  if (typeof enabled !== 'boolean' || (language !== 'en' && language !== 'fr')) return null;
  return { enabled, language, shareSpeech: typeof shareSpeech === 'boolean' ? shareSpeech : true };
}
