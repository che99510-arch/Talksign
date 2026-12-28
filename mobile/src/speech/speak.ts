import * as Speech from 'expo-speech';

import type { PreferredLanguage } from '../api/types';
import { hasVoiceFor, speechLocaleFor } from './language';

export async function speakText(text: string, language: PreferredLanguage): Promise<{ defaultVoice: boolean }> {
  const locale = speechLocaleFor(language);
  const voices = await Speech.getAvailableVoicesAsync().catch((): Speech.Voice[] => []);
  const defaultVoice = voices.length > 0 && !hasVoiceFor(voices, locale);
  await new Promise<void>((resolve, reject) => {
    Speech.speak(text, {
      language: defaultVoice ? undefined : locale,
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
