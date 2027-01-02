import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { errorMessage } from '../api/client';
import type { PreferredLanguage } from '../api/types';
import { AiNotice } from '../components/AiNotice';
import { ErrorText } from '../components/ui';
import { useSession } from '../session/SessionProvider';
import { readAccessibility } from '../settings/accessibility';
import type { CaptionLine } from '../speech/captions';
import { DEFAULT_VOICE_NOTICE } from '../speech/language';
import { speakText, stopSpeaking } from '../speech/speak';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

export function GroupCaptionsPanel({
  lines,
  names,
  banner,
  captionsOn,
  onCaptionsChange,
  shareSpeech,
  onShareSpeechChange,
  fontSize,
}: {
  lines: CaptionLine[];
  names: Record<number, string>;
  banner: string | null;
  captionsOn: boolean;
  onCaptionsChange: (on: boolean) => void;
  shareSpeech: boolean;
  onShareSpeechChange: (share: boolean) => void;
  fontSize: number;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  return (
    <ScrollView style={styles.panel} contentContainerStyle={styles.panelContent}>
      <View style={styles.row}>
        <Text style={styles.cardTitle}>Live captions</Text>
        <Switch
          value={captionsOn}
          onValueChange={onCaptionsChange}
          accessibilityLabel="Live captions"
          trackColor={{ true: colors.primary, false: colors.track }}
        />
      </View>
      <View style={styles.row}>
        <Text style={styles.hint}>Share my speech in captions</Text>
        <Switch
          value={shareSpeech}
          onValueChange={onShareSpeechChange}
          accessibilityLabel="Share my speech in captions"
          trackColor={{ true: colors.primary, false: colors.track }}
        />
      </View>
      {banner ? (
        <Text accessibilityLiveRegion="polite" style={styles.banner}>
          {banner}
        </Text>
      ) : null}
      <AiNotice />
      {!shareSpeech ? <Text style={styles.hint}>Your speech is not transcribed for captions.</Text> : null}
      {!captionsOn ? (
        <Text style={styles.hint}>Captions are off. Turn them on to read what everyone says.</Text>
      ) : lines.length === 0 ? (
        <Text style={[styles.caption, { fontSize, lineHeight: Math.round(fontSize * 1.35) }]}>
          Captions appear here as people speak.
        </Text>
      ) : (
        lines.map((line) => (
          <Text key={line.id} style={[styles.caption, { fontSize, lineHeight: Math.round(fontSize * 1.35) }]}>
            <Text style={styles.speaker}>{names[line.speakerId] ?? 'Member'}: </Text>
            {line.text}
          </Text>
        ))
      )}
    </ScrollView>
  );
}

export function GroupPhrasesPanel({
  phrases,
  conversationId,
  language,
}: {
  phrases: string[];
  conversationId: number;
  language: PreferredLanguage;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { chat, profile } = useSession();
  const [sendToChat, setSendToChat] = useState(true);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function tapPhrase(phrase: string) {
    setError(null);
    setSent(null);
    setVoiceNotice(null);
    stopSpeaking();
    setSpeaking(phrase);
    const aloud = speakText(phrase, language, readAccessibility(profile?.accessibility_settings).speechVoice)
      .then(({ defaultVoice }) => {
        if (defaultVoice) setVoiceNotice(DEFAULT_VOICE_NOTICE);
      })
      .catch((caught: unknown) => setError(errorMessage(caught)))
      .finally(() => setSpeaking((current) => (current === phrase ? null : current)));
    if (sendToChat) {
      try {
        await chat.sendAacSpeech(conversationId, phrase);
        setSent(phrase);
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
    await aloud;
  }

  return (
    <ScrollView style={styles.panel} contentContainerStyle={styles.panelContent}>
      <View style={styles.row}>
        <Text style={styles.cardTitle}>Quick phrases</Text>
        <View style={styles.switchGroup}>
          <Text style={styles.hint}>Also send to group chat</Text>
          <Switch
            value={sendToChat}
            onValueChange={setSendToChat}
            accessibilityLabel="Also send phrases to the group chat"
            trackColor={{ true: colors.primary, false: colors.track }}
          />
        </View>
      </View>
      {phrases.length === 0 ? (
        <Text style={styles.hint}>No phrases yet. Add some in Profile settings.</Text>
      ) : (
        <View style={styles.phrases}>
          {phrases.map((phrase) => (
            <Pressable
              key={phrase}
              accessibilityRole="button"
              accessibilityLabel={`Say: ${phrase}`}
              accessibilityState={{ busy: speaking === phrase }}
              onPress={() => tapPhrase(phrase)}
              style={[styles.phrase, speaking === phrase && styles.phraseActive]}
            >
              <Text style={styles.phraseText}>{phrase}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {sent ? <Text style={styles.hint}>Sent to the group chat: {sent}</Text> : null}
      {voiceNotice ? <Text style={styles.hint}>{voiceNotice}</Text> : null}
      <ErrorText message={error} />
    </ScrollView>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  panel: { maxHeight: 260, borderRadius: radius.lg, backgroundColor: colors.body },
  panelContent: { padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  switchGroup: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  cardTitle: { ...type.display, fontSize: 17, color: colors.onPrimary },
  banner: { fontSize: 14, color: colors.onPrimary, backgroundColor: colors.muted, padding: spacing.sm, borderRadius: radius.md },
  hint: { fontSize: 14, color: colors.dot },
  caption: { color: colors.onPrimary },
  speaker: { fontWeight: '700', color: colors.onPrimary },
  phrases: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  phrase: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.muted,
  },
  phraseActive: { backgroundColor: colors.primary },
  phraseText: { fontSize: 16, color: colors.onPrimary, fontWeight: '600' },
});
