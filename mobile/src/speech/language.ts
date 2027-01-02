import type { PreferredLanguage } from '../api/types';

export const SPEECH_LOCALES: Record<PreferredLanguage, string> = {
  en: 'en-US',
  fr: 'fr-FR',
};

export function speechLocaleFor(language: PreferredLanguage): string {
  return SPEECH_LOCALES[language];
}

export function captionTagFor(language: string): string {
  return language.toUpperCase();
}

export const DEFAULT_VOICE_NOTICE = 'No voice for this language is installed on this device, so the default voice was used.';

export function hasVoiceFor(voices: ReadonlyArray<{ language: string }>, locale: string): boolean {
  const wanted = locale.split('-')[0].toLowerCase();
  return voices.some((voice) => voice.language.split(/[-_]/)[0].toLowerCase() === wanted);
}
