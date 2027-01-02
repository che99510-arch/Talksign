import { useEffect, useState } from 'react';
import * as Speech from 'expo-speech';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '../api/client';
import type { PreferredLanguage } from '../api/types';
import { ErrorText, TextButton } from '../components/ui';
import { speakText, stopSpeaking } from '../speech/speak';
import { speechLocaleFor } from '../speech/language';
import { chooseVoice, voicesForLocale, VOICE_SAMPLES, type VoiceOption } from '../speech/voices';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

const DEVICE_DEFAULT = '';

export function VoicePicker({
  language,
  selected,
  disabled,
  onSelect,
}: {
  language: PreferredLanguage;
  selected: string | null;
  disabled: boolean;
  onSelect: (voiceId: string) => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    let active = true;
    Speech.getAvailableVoicesAsync()
      .then((all) => {
        if (active) setVoices(voicesForLocale(all, speechLocaleFor(language)));
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught));
      });
    return () => {
      active = false;
    };
  }, [language]);

  const chosen = chooseVoice(voices, selected);

  async function preview() {
    setError(null);
    setPreviewing(true);
    stopSpeaking();
    try {
      await speakText(VOICE_SAMPLES[language], language, selected);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPreviewing(false);
    }
  }

  const options: { id: string; label: string }[] = [
    { id: DEVICE_DEFAULT, label: 'Device default' },
    ...voices.map((voice) => ({
      id: voice.identifier,
      label: voice.quality ? `${voice.name} (${voice.quality.toLowerCase()})` : voice.name,
    })),
  ];

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Spoken voice</Text>
      <Text style={styles.hint}>
        Voices installed on this device for your language. Voices you create in your device settings, such as iOS Personal
        Voice, appear here when the device lists them.
      </Text>
      <View accessibilityRole="radiogroup" style={styles.options}>
        {options.map((option) => {
          const checked = option.id === DEVICE_DEFAULT ? !chosen : chosen?.identifier === option.id;
          return (
            <Pressable
              key={option.id || 'default'}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked, disabled }}
              disabled={disabled}
              onPress={() => onSelect(option.id)}
              style={[styles.option, checked && styles.optionChecked]}
            >
              <Text style={[styles.optionText, checked && { color: colors.primary, fontWeight: '700' }]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextButton label={previewing ? 'Playing sample' : 'Play sample'} onPress={preview} disabled={previewing || disabled} />
      <ErrorText message={error} />
    </View>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  wrap: { gap: spacing.sm },
  label: { fontSize: 15, fontWeight: '700', color: colors.ink },
  hint: { ...type.caption, lineHeight: 18 },
  options: { gap: spacing.xs },
  option: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionChecked: { borderColor: colors.primary, backgroundColor: colors.selectedSurface },
  optionText: { fontSize: 15, color: colors.ink },
});
