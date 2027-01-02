import type { AccessibilitySettings, ProfilePatch } from '../api/types';

export const MIN_CAPTION_SIZE = 12;
export const MAX_CAPTION_SIZE = 32;
export const DEFAULT_CAPTION_SIZE = 18;
export const CAPTION_SIZE_STEP = 2;
export const MAX_AAC_PHRASES = 50;
export const MAX_PHRASE_LENGTH = 80;

export const DEFAULT_AAC_PHRASES = [
  'Yes',
  'No',
  'Thank you',
  'Please',
  'Hello',
  'One moment, please',
  'Can you repeat that?',
  'I need a break',
];

export function clampCaptionSize(size: number): number {
  return Math.min(MAX_CAPTION_SIZE, Math.max(MIN_CAPTION_SIZE, Math.round(size)));
}

export function readAccessibility(settings: Partial<AccessibilitySettings> | undefined): {
  captionFontSize: number;
  aacPhrases: string[];
  autoSpeakTypedMessages: boolean;
  autoPlaySignClips: boolean;
  highContrast: boolean;
  speechVoice: string | null;
} {
  return {
    captionFontSize: clampCaptionSize(settings?.caption_font_size ?? DEFAULT_CAPTION_SIZE),
    aacPhrases: settings?.aac_quick_phrases ?? DEFAULT_AAC_PHRASES,
    autoSpeakTypedMessages: settings?.auto_speak_typed_messages ?? false,
    autoPlaySignClips: settings?.auto_play_sign_clips ?? true,
    highContrast: settings?.high_contrast ?? false,
    speechVoice: settings?.speech_voice || null,
  };
}

export function normalizePhrases(input: string[]): string[] {
  const seen = new Set<string>();
  const phrases: string[] = [];
  for (const raw of input) {
    const phrase = raw.trim().slice(0, MAX_PHRASE_LENGTH);
    const key = phrase.toLowerCase();
    if (!phrase || seen.has(key)) continue;
    seen.add(key);
    phrases.push(phrase);
    if (phrases.length === MAX_AAC_PHRASES) break;
  }
  return phrases;
}

export function accessibilityPatch(
  current: Partial<AccessibilitySettings> | undefined,
  changes: Partial<AccessibilitySettings>,
): ProfilePatch {
  return { accessibility_settings: { ...current, ...changes } };
}
