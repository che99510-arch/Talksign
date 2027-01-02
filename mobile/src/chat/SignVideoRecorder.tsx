import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Send, Square, X } from 'lucide-react-native';

import { errorMessage } from '../api/client';
import { ErrorText, PrimaryButton, TextButton } from '../components/ui';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { formatDuration } from './format';
import { SIGN_CAPTION_MAX, SIGN_VIDEO_MAX_MS, SIGN_VIDEO_MIN_MS, type SignVideoDraft } from './signVideo';

type Take = { uri: string; durationMs: number };

export function SignVideoRecorder({
  onClose,
  onSend,
}: {
  onClose: () => void;
  onSend: (clip: SignVideoDraft) => Promise<void>;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const startedAt = useRef(0);
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  const [caption, setCaption] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setElapsedMs(Date.now() - startedAt.current), 250);
    return () => clearInterval(timer);
  }, [recording]);

  async function startRecording() {
    if (!cameraRef.current || recording) return;
    setError(null);
    setElapsedMs(0);
    startedAt.current = Date.now();
    setRecording(true);
    try {
      const result = await cameraRef.current.recordAsync({ maxDuration: SIGN_VIDEO_MAX_MS / 1000 });
      setRecording(false);
      if (!result) return;
      const durationMs = Math.min(SIGN_VIDEO_MAX_MS, Date.now() - startedAt.current);
      if (durationMs < SIGN_VIDEO_MIN_MS) {
        setError('That clip was too short. Record at least one second.');
        return;
      }
      setTake({ uri: result.uri, durationMs });
    } catch (caught) {
      setRecording(false);
      setError(errorMessage(caught));
    }
  }

  function stopRecording() {
    cameraRef.current?.stopRecording();
  }

  function close() {
    if (recording) stopRecording();
    onClose();
  }

  async function send() {
    if (!take || sending) return;
    setSending(true);
    setError(null);
    try {
      await onSend({ ...take, caption: caption.trim() });
    } catch (caught) {
      setError(errorMessage(caught));
      setSending(false);
    }
  }

  function retake() {
    setTake(null);
    setError(null);
  }

  return (
    <Modal visible animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={styles.screen}>
        <View style={styles.topBar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close camera" onPress={close} hitSlop={12}>
            <X size={24} color={colors.onPrimary} />
          </Pressable>
          <Text style={styles.title}>Sign clip</Text>
          <View style={styles.spacer} />
        </View>

        {take ? (
          <>
            <ClipPreview uri={take.uri} />
            <View style={styles.footer}>
              <TextInput
                value={caption}
                onChangeText={setCaption}
                placeholder="Add a caption (optional)"
                placeholderTextColor={colors.subtle}
                maxLength={SIGN_CAPTION_MAX}
                accessibilityLabel="Caption"
                style={styles.caption}
              />
              <ErrorText message={error} />
              <View style={styles.actions}>
                <TextButton label="Retake" onPress={retake} disabled={sending} />
                <View style={styles.sendButton}>
                  <PrimaryButton label="Send clip" onPress={send} loading={sending} icon={<Send size={18} color={colors.onPrimary} />} />
                </View>
              </View>
            </View>
          </>
        ) : permission === null ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.onPrimary} />
          </View>
        ) : !permission.granted ? (
          <View style={styles.center}>
            <Text style={styles.message}>
              {permission.canAskAgain
                ? 'BridgeSign needs camera access to record a sign clip.'
                : 'Camera access is off. Turn it on in your phone settings to record sign clips.'}
            </Text>
            {permission.canAskAgain ? <PrimaryButton label="Allow camera" onPress={requestPermission} /> : null}
          </View>
        ) : (
          <>
            <CameraView ref={cameraRef} style={styles.camera} facing="front" mode="video" mute />
            <View style={styles.footer}>
              <ErrorText message={error} />
              <View style={styles.recordRow}>
                {recording ? (
                  <Text style={styles.timer} accessibilityLiveRegion="polite">
                    Recording {formatDuration(elapsedMs)}
                  </Text>
                ) : (
                  <Text style={styles.hint}>Up to {SIGN_VIDEO_MAX_MS / 1000} seconds</Text>
                )}
                {recording ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Stop recording" onPress={stopRecording} style={styles.recordButton}>
                    <Square size={26} color={colors.danger} fill={colors.danger} />
                  </Pressable>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel="Start recording" onPress={startRecording} style={styles.recordButton}>
                    <View style={styles.recordDot} />
                  </Pressable>
                )}
              </View>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

function ClipPreview({ uri }: { uri: string }) {
  const { styles } = useThemedStyles(createStyles);
  const player = useVideoPlayer({ uri }, (instance) => {
    instance.loop = true;
    instance.play();
  });
  return <VideoView player={player} style={styles.camera} nativeControls contentFit="contain" accessibilityLabel="Recorded sign clip" />;
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.md,
  },
  spacer: { width: 24 },
  title: { fontSize: 17, fontWeight: '700', color: colors.onPrimary },
  camera: { flex: 1, backgroundColor: colors.ink },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
  message: { fontSize: 16, lineHeight: 22, color: colors.onPrimary, textAlign: 'center' },
  footer: { gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xxl, backgroundColor: colors.ink },
  caption: {
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  sendButton: { flex: 1 },
  recordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timer: { fontSize: 17, fontWeight: '700', color: colors.onPrimary },
  hint: { fontSize: 15, color: colors.subtle },
  recordButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: colors.onPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordDot: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.danger },
});
