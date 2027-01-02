import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { Room } from 'livekit-client';

import { errorMessage } from '../api/client';
import type { PreferredLanguage } from '../api/types';
import { AiNotice } from '../components/AiNotice';
import { ErrorText } from '../components/ui';
import { useInboxConnection } from '../realtime/InboxProvider';
import { useSession } from '../session/SessionProvider';
import { readAccessibility } from '../settings/accessibility';
import { captionBanner, confidencePercent, type CaptionLine } from '../speech/captions';
import { captionTagFor, DEFAULT_VOICE_NOTICE } from '../speech/language';
import { speakText, stopSpeaking } from '../speech/speak';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { useCaptions, type CaptionSource } from './useCaptions';

const LANGUAGE_NAMES: Record<PreferredLanguage, string> = { en: 'English', fr: 'French' };

export function AudioPanels({
  callId,
  live,
  selfId,
  peerId,
  peerName,
  language,
  captionFontSize,
  phrases,
  captionSource,
  room,
  mediaReconnecting,
}: {
  callId: number;
  live: boolean;
  selfId: number;
  peerId: number;
  peerName: string;
  language: PreferredLanguage;
  captionFontSize: number;
  phrases: string[];
  captionSource: CaptionSource;
  room: Room | null;
  mediaReconnecting: boolean;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { chat, profile } = useSession();
  const inboxConnected = useInboxConnection();
  const conversationId = useRef<number | null>(null);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [shareSpeech, setShareSpeech] = useState(true);
  const captionsActive = live && captionsOn;
  const [sendToChat, setSendToChat] = useState(true);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const feed = useCaptions({
    callId,
    selfId,
    peerId,
    language,
    enabled: captionsActive,
    shareSpeech,
    source: captionSource,
    room,
  });

  const banner = captionBanner({
    connectionOk: captionSource === 'livekit' ? !mediaReconnecting : inboxConnected,
    enabled: captionsActive,
    captionError: feed.captionError,
    workerSilent: feed.workerSilent,
    selfStatus: feed.selfStatus,
    peerStatus: feed.peerStatus,
    peerName,
  });
  const languageName = LANGUAGE_NAMES[language];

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
        if (conversationId.current === null) conversationId.current = (await chat.startDirect(peerId)).id;
        await chat.sendAacSpeech(conversationId.current, phrase);
        setSent(phrase);
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
    await aloud;
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.cardTitle}>Live captions</Text>
          <Switch
            value={captionsOn}
            onValueChange={setCaptionsOn}
            accessibilityLabel="Live captions"
            trackColor={{ true: colors.primary, false: colors.track }}
          />
        </View>
        {banner ? (
          <Text accessibilityLiveRegion="polite" style={styles.banner}>
            {banner}
          </Text>
        ) : null}
        <View style={styles.row}>
          <Text style={[styles.hint, styles.flex]}>
            {shareSpeech
              ? `Your speech is transcribed for ${peerName} while captions are on. Nothing is saved.`
              : `Your speech is not transcribed, so ${peerName} will not see it in captions.`}
          </Text>
          <Switch
            value={shareSpeech}
            onValueChange={setShareSpeech}
            accessibilityLabel="Share my speech in captions"
            trackColor={{ true: colors.primary, false: colors.track }}
          />
        </View>
        <AiNotice />
        {!captionsOn ? (
          <Text style={styles.hint}>Captions are off. Turn them on to see what each of you says.</Text>
        ) : feed.lines.length === 0 ? (
          <Text
            style={[styles.caption, { fontSize: captionFontSize, lineHeight: Math.round(captionFontSize * 1.35) }]}
            accessibilityLabel={`Caption area at ${captionFontSize} points`}
          >
            Captions appear here as you and {peerName} speak.
          </Text>
        ) : (
          feed.lines.map((line) => (
            <CaptionRow
              key={line.id}
              line={line}
              speaker={line.speakerId === selfId ? 'You' : peerName}
              fontSize={captionFontSize}
            />
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>AAC quick phrases</Text>
        <View style={styles.row}>
          <Text style={[styles.hint, styles.flex]}>
            Tap a phrase to speak it in {languageName}
            {sendToChat ? ` and send it to ${peerName} in chat` : ''}.
          </Text>
          <Switch
            value={sendToChat}
            onValueChange={setSendToChat}
            accessibilityLabel="Also send phrases to chat"
            trackColor={{ true: colors.primary, false: colors.track }}
          />
        </View>
        {phrases.length === 0 ? (
          <Text style={styles.hint}>No phrases yet. Add some in Profile settings.</Text>
        ) : (
          <View style={styles.grid}>
            {phrases.map((phrase) => (
              <Pressable
                key={phrase}
                accessibilityRole="button"
                accessibilityLabel={`Speak ${phrase}`}
                onPress={() => tapPhrase(phrase)}
                style={({ pressed }) => [styles.phrase, pressed && styles.phrasePressed]}
              >
                <Text style={styles.phraseLabel}>{phrase}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {speaking ? (
          <Text accessibilityLiveRegion="polite" style={styles.status}>
            Speaking “{speaking}” in {languageName}.
          </Text>
        ) : null}
        {voiceNotice ? (
          <Text accessibilityLiveRegion="polite" style={styles.hint}>
            {voiceNotice}
          </Text>
        ) : null}
        {sent ? (
          <Text accessibilityLiveRegion="polite" style={styles.sent}>
            Sent “{sent}” to {peerName}.
          </Text>
        ) : null}
        <ErrorText message={error} />
      </View>
    </View>
  );
}

function CaptionRow({ line, speaker, fontSize }: { line: CaptionLine; speaker: string; fontSize: number }) {
  const { styles } = useThemedStyles(createStyles);
  const clock = new Date(line.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return (
    <View style={styles.line}>
      <Text style={styles.meta}>
        {speaker} · {captionTagFor(line.language)} · {confidencePercent(line.confidence)} · {clock}
      </Text>
      <Text
        style={[styles.caption, { fontSize, lineHeight: Math.round(fontSize * 1.35) }]}
        accessibilityLabel={`${speaker} said: ${line.text}`}
      >
        {line.text}
      </Text>
    </View>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  wrap: { gap: spacing.md },
  card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  flex: { flex: 1 },
  cardTitle: { ...type.title, fontSize: 17 },
  banner: { fontSize: 14, fontWeight: '600', color: colors.danger, lineHeight: 20 },
  line: { gap: 2 },
  meta: { ...type.caption, lineHeight: 16 },
  caption: { color: colors.ink, fontWeight: '600' },
  hint: { ...type.caption, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  phrase: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.selectedSurface,
  },
  phrasePressed: { backgroundColor: colors.primaryDisabled },
  phraseLabel: { fontSize: 15, fontWeight: '600', color: colors.primary },
  status: { fontSize: 14, fontWeight: '600', color: colors.primary },
  sent: { fontSize: 14, fontWeight: '600', color: colors.online },
});
