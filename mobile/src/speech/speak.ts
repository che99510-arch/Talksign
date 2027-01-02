import * as Speech from 'expo-speech';

import type { PreferredLanguage } from '../api/types';
import { hasVoiceFor, speechLocaleFor } from './language';
import { chooseVoice } from './voices';

export async function speakText(
  text: string,
  language: PreferredLanguage,
  voiceId?: string | null,
): Promise<{ defaultVoice: boolean }> {
  const locale = speechLocaleFor(language);
  const voices = await Speech.getAvailableVoicesAsync().catch((): Speech.Voice[] => []);
  const chosen = chooseVoice(voices, voiceId);
  const defaultVoice = voices.length > 0 && !chosen && !hasVoiceFor(voices, locale);
  await new Promise<void>((resolve, reject) => {
    Speech.speak(text, {
      voice: chosen?.identifier,
      language: chosen || defaultVoice ? undefined : locale,
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: (error) => reject(new Error(`Speech failed: ${error.message || 'unknown error'}`)),
    });
  });
  return { defaultVoice };
}

export function stopSpeaking(): void {
  Speech.stop();
}
