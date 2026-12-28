import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { X } from 'lucide-react-native';

import { errorMessage } from '../api/client';
import type { TextToSignResult } from '../api/ai';
import { AiNotice } from '../components/AiNotice';
import { ErrorText, PrimaryButton, TextButton } from '../components/ui';
import { SignClipPlayer } from '../media/SignClipPlayer';
import { buildSignFeedback } from '../sign/feedback';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { formatTimer } from './format';

const MAX_PHRASE = 500;
const NO_CLIPS = '(no sign clips)';

type Translation = { phrase: string; result: TextToSignResult };
type FeedbackStatus = { state: 'idle' } | { state: 'sending' } | { state: 'saved' } | { state: 'failed'; message: string };

export function SignInterpreterDrawer({ onClose }: { onClose: () => void }) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { ai } = useSession();
  const [text, setText] = useState('');
  const [translation, setTranslation] = useState<Translation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackStatus>({ state: 'idle' });

  async function translate() {
    const phrase = text.trim();
    if (!phrase || busy) return;
    setBusy(true);
    setError(null);
    setFeedback({ state: 'idle' });
    try {
      setTranslation({ phrase, result: await ai.textToSign(phrase) });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function sendFeedback(kind: 'was_right' | 'was_wrong') {
    if (!translation || feedback.state === 'sending') return;
    const predicted = translation.result.clips.map((clip) => clip.gloss).join(' ') || NO_CLIPS;
    setFeedback({ state: 'sending' });
    try {
      await ai.feedback(buildSignFeedback({ phrase: translation.phrase, predicted, kind }));
      setFeedback({ state: 'saved' });
    } catch (caught) {
      setFeedback({ state: 'failed', message: errorMessage(caught) });
    }
  }

  const result = translation?.result ?? null;

  return (
    <View style={styles.drawer} accessibilityLabel="Sign library">
      <View style={styles.headerRow}>
        <Text style={styles.title}>Sign library</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close sign library" onPress={onClose} hitSlop={10}>
          <X size={22} color={colors.ink} />
        </Pressable>
      </View>
      <View style={styles.body}>
        <Text style={styles.section}>Text to sign</Text>
        <Text style={styles.hint}>
          Type a phrase to play the verified sign clips for it. Words without a verified clip are listed as not available.
        </Text>
        <AiNotice />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Type a phrase"
          placeholderTextColor={colors.subtle}
          maxLength={MAX_PHRASE}
          multiline
          accessibilityLabel="Phrase to sign"
          style={styles.input}
        />
        <PrimaryButton label="Find signs" onPress={translate} disabled={!text.trim()} loading={busy} />
        <ErrorText message={error} />

        {result ? (
          <View style={styles.results} accessibilityLiveRegion="polite">
            {result.clips.length === 0 ? (
              <Text style={styles.hint}>No verified sign clips match this phrase yet.</Text>
            ) : (
              result.clips.map((clip) => (
                <View key={clip.clip_id} style={styles.clip}>
                  <Text style={styles.clipGloss}>{clip.gloss}</Text>
                  <Text style={styles.hint}>
                    Matched “{clip.term}”{clip.duration_ms ? ` • ${formatTimer(Math.round(clip.duration_ms / 1000))}` : ''}
                  </Text>
                  <SignClipPlayer url={clip.url} label={clip.gloss} />
                </View>
              ))
            )}
            {result.unknown.length > 0 ? (
              <Text style={styles.hint}>Not available yet: {result.unknown.join(', ')}</Text>
            ) : null}

            <View style={styles.feedbackBox}>
              <Text style={styles.section}>Did these signs match the phrase?</Text>
              <View style={styles.feedbackRow}>
                <PrimaryButton
                  label="Yes, it matched"
                  onPress={() => sendFeedback('was_right')}
                  disabled={feedback.state === 'sending' || feedback.state === 'saved'}
                  loading={feedback.state === 'sending'}
                />
                <TextButton
                  label="No, it did not"
                  onPress={() => sendFeedback('was_wrong')}
                  disabled={feedback.state === 'sending' || feedback.state === 'saved'}
                />
              </View>
              {feedback.state === 'saved' ? <Text style={styles.hint}>Thanks, your feedback was saved.</Text> : null}
              {feedback.state === 'failed' ? <ErrorText message={feedback.message} /> : null}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  drawer: {
    marginTop: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { ...type.title },
  body: { padding: spacing.lg, gap: spacing.md },
  section: { fontSize: 15, fontWeight: '700', color: colors.ink },
  hint: { ...type.caption, lineHeight: 18 },
  input: {
    minHeight: 64,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    fontSize: 16,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  results: { gap: spacing.sm },
  clip: { padding: spacing.md, borderRadius: radius.sm, backgroundColor: colors.selectedSurface, gap: spacing.sm },
  clipGloss: { fontSize: 16, fontWeight: '700', color: colors.primary },
  feedbackBox: { gap: spacing.sm, paddingTop: spacing.sm },
  feedbackRow: { gap: spacing.sm },
});
