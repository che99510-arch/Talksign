import { useCallback, useRef, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorText, PrimaryButton, TextButton } from '../components/ui';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import letterModelData from '../../assets/sign/letters.json';
import { classifyLetter, normalizeLandmarks, type LetterModel } from './letterModel';
import { PracticeCamera, PRACTICE_CAMERA_SUPPORTED } from './PracticeCamera';
import {
  advanceHold,
  type CameraStatus,
  type HandFrame,
  HOLD_FRAMES,
  type HoldState,
  nextPracticeLetter,
  startHold,
} from './practice';

const model = letterModelData as LetterModel;

export function SignPracticeModal({ onClose }: { onClose: () => void }) {
  const { styles } = useThemedStyles(createStyles);
  const [hold, setHold] = useState<HoldState>(() => startHold(nextPracticeLetter(null)));
  const holdRef = useRef(hold);
  const [seen, setSeen] = useState<string>('No hand seen yet');
  const [completed, setCompleted] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState<CameraStatus>({ kind: 'loading' });

  const moveTo = useCallback((next: HoldState) => {
    holdRef.current = next;
    setHold(next);
  }, []);

  const handleFrame = useCallback(
    (frame: HandFrame | null) => {
      const features = frame ? normalizeLandmarks(frame.points, frame.handedness) : null;
      const prediction = features ? classifyLetter(model, features) : null;
      setSeen(prediction ? `${prediction.label.toUpperCase()} (${Math.round(prediction.confidence * 100)}%)` : 'No hand seen');
      const step = advanceHold(holdRef.current, prediction);
      if (step.done) {
        setCompleted((count) => count + 1);
        setMessage('Got it. Next letter.');
        moveTo(startHold(nextPracticeLetter(step.state.target)));
        return;
      }
      moveTo(step.state);
    },
    [moveTo],
  );

  function skip() {
    setMessage(null);
    moveTo(startHold(nextPracticeLetter(holdRef.current.target)));
  }

  const target = hold.target.toUpperCase();
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} accessibilityViewIsModal>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>Practise fingerspelling</Text>
          <TextButton label="Close" onPress={onClose} />
        </View>
        <Text style={styles.hint}>
          Make the letter shown, with your hand in view, and hold it steady. Your video stays on this device; nothing is
          sent to BridgeSign. Recognition is approximate, so treat it as practice, not a translator.
        </Text>

        {PRACTICE_CAMERA_SUPPORTED ? (
          <>
            <PracticeCamera onFrame={handleFrame} onStatus={setStatus} />
            {status.kind === 'loading' ? <Text style={styles.hint}>Starting the camera and hand model…</Text> : null}
            {status.kind === 'error' ? <ErrorText message={status.message} /> : null}
          </>
        ) : (
          <Text style={styles.hint}>Camera practice runs in the web app for now.</Text>
        )}

        <View style={styles.target} accessibilityLabel={`Show the letter ${target}`}>
          <Text style={styles.letter}>{target}</Text>
          <Text style={styles.progress}>
            Hold steady: {hold.streak} of {HOLD_FRAMES}
          </Text>
        </View>

        <Text style={styles.seen}>Seeing: {seen}</Text>
        <Text style={styles.hint}>Letters matched this session: {completed}</Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}

        <View style={styles.actions}>
          <PrimaryButton label="Skip letter" onPress={skip} disabled={!PRACTICE_CAMERA_SUPPORTED} />
        </View>
        <Text style={styles.footnote}>
          Letters j and z move in signing, so they are not practised here.
        </Text>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (colors: Palette, type: Typography) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.canvas, padding: spacing.lg, gap: spacing.md },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { ...type.title, color: colors.ink, flexShrink: 1 },
    hint: { ...type.caption, lineHeight: 18 },
    target: {
      alignItems: 'center',
      padding: spacing.lg,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      gap: spacing.xs,
    },
    letter: { fontSize: 96, fontWeight: '800', color: colors.primary },
    progress: { ...type.caption },
    seen: { fontSize: 16, fontWeight: '600', color: colors.ink },
    message: { fontSize: 15, fontWeight: '600', color: colors.secondary },
    footnote: { ...type.caption },
    actions: { gap: spacing.sm },
  });
