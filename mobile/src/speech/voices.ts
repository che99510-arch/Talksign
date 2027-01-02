export type VoiceOption = {
  identifier: string;
  name: string;
  language: string;
  quality?: string;
};

export function voicesForLocale<T extends VoiceOption>(voices: ReadonlyArray<T>, locale: string): T[] {
  const wanted = locale.split('-')[0].toLowerCase();
  return voices.filter((voice) => voice.language.split(/[-_]/)[0].toLowerCase() === wanted);
}

export function chooseVoice<T extends VoiceOption>(voices: ReadonlyArray<T>, voiceId: string | null | undefined): T | undefined {
  if (!voiceId) return undefined;
  return voices.find((voice) => voice.identifier === voiceId);
}

export const VOICE_SAMPLES: Record<'en' | 'fr', string> = {
  en: 'Hello. This is the voice BridgeSign uses to speak your phrases.',
  fr: 'Bonjour. Voici la voix que BridgeSign utilise pour dire vos phrases.',
};
