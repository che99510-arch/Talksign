import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Hand,
  Mic,
  MicOff,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react-native';

import { errorMessage } from '../api/client';
import type { CallRecord } from '../api/types';
import { Avatar } from '../components/Avatar';
import { ErrorText, PrimaryButton } from '../components/ui';
import { useNotice } from '../components/useNotice';
import { useSession } from '../session/SessionProvider';
import { readAccessibility } from '../settings/accessibility';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { AudioPanels } from './AudioPanels';
import { callStatusLine } from './format';
import { useCalls } from './CallsProvider';
import { InterpreterPanel } from './InterpreterPanel';
import { mediaEngine } from './mediaEngine';
import { SignInterpreterDrawer } from './SignInterpreter';
import type { CaptionSource } from './useCaptions';
import { VideoSurface } from './VideoSurface';

export function CallScreen({ call, onClose }: { call: CallRecord; onClose: () => void }) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { calls: callApi, profile } = useSession();
  const { hangUp } = useCalls();
  const now = useNow(call.status === 'active');
  const media = useSyncExternalStore(mediaEngine.subscribe, mediaEngine.getSnapshot);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [controlError, setControlError] = useState<string | null>(null);
  const [busyControl, setBusyControl] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const mediaRequestedFor = useRef<number | null>(null);
  const liveRef = useRef(false);
  const mountedRef = useRef(false);

  const live = call.status === 'active';
  liveRef.current = live;
  const ended = !live && call.status !== 'ringing';
  const video = call.media === 'video';
  const peerName = call.peer.display_name;
  const { captionFontSize, aacPhrases } = readAccessibility(profile?.accessibility_settings);
  const connected = media.phase === 'connected' || media.phase === 'reconnecting';
  const captionSource: CaptionSource = connected ? 'livekit' : connectError ? 'fallback' : 'pending';

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void mediaEngine.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!live) void mediaEngine.disconnect();
  }, [live]);

  useEffect(() => {
    if (!live || mediaRequestedFor.current === call.id) return;
    mediaRequestedFor.current = call.id;
    (async () => {
      try {
        const credentials = await callApi.mediaToken(call.id);
        await mediaEngine.connect(credentials, call.media);
        if (!mountedRef.current || !liveRef.current) void mediaEngine.disconnect();
      } catch (caught) {
        setConnectError(errorMessage(caught));
      }
    })();
  }, [live, call.id, call.media, callApi]);

  async function endCall() {
    setEnding(true);
    setError(null);
    try {
      await hangUp(call);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setEnding(false);
    }
  }

  async function runControl(label: string, action: () => Promise<void>) {
    setBusyControl(label);
    setControlError(null);
    try {
      await action();
    } catch (caught) {
      setControlError(errorMessage(caught));
    } finally {
      setBusyControl(null);
    }
  }

  const controlsReady = connected && busyControl === null;
  const micLabel = media.micOn ? 'Mute microphone' : 'Unmute microphone';
  const cameraLabel = media.cameraOn ? 'Turn off camera' : 'Turn on camera';
  const speakerLabel = media.speakerOn ? 'Speaker on' : 'Speaker off';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Avatar name={peerName} size={88} online={call.peer.online} />
          <Text style={styles.name} numberOfLines={1}>
            {peerName}
          </Text>
          <Text style={styles.status} accessibilityLiveRegion="polite">
            {callStatusLine(call, now)}
          </Text>
        </View>

        {video ? (
          <View style={styles.stage}>
            <View style={styles.remoteTile} accessibilityLabel={`${peerName} video`}>
              {media.remoteVideo ? (
                <VideoSurface track={media.remoteVideo} />
              ) : (
                <>
                  <Video size={28} color={colors.subtle} />
                  <Text style={styles.tileText}>
                    {connected ? `Waiting for ${peerName} to turn on their camera.` : 'Video appears here once the call connects.'}
                  </Text>
                </>
              )}
            </View>
            <View style={styles.selfTile} accessibilityLabel="Your camera preview">
              {media.localVideo ? (
                <VideoSurface track={media.localVideo} mirror />
              ) : (
                <Text style={styles.selfLabel}>{media.cameraOn ? 'Starting camera' : 'Camera off'}</Text>
              )}
            </View>
          </View>
        ) : null}

        {live && !connected && !connectError ? <Text style={styles.connecting}>Setting up media…</Text> : null}
        {media.phase === 'reconnecting' ? (
          <Text accessibilityRole="alert" style={styles.mediaNotice}>
            Reconnecting call media. Audio and captions pause until the connection returns.
          </Text>
        ) : null}
        {connectError ? (
          <Text accessibilityRole="alert" style={styles.mediaNotice}>
            Live audio could not connect: {connectError}. Captions use this device&apos;s microphone instead.
          </Text>
        ) : null}
        {media.notice ? (
          <Text accessibilityRole="alert" style={styles.mediaNotice}>
            {media.notice}
          </Text>
        ) : null}
        <ErrorText message={controlError} />
        <ErrorText message={error} />

        {ended ? (
          <PrimaryButton label="Close" onPress={onClose} />
        ) : (
          <View style={styles.controls}>
            <ControlButton
              Icon={media.micOn ? Mic : MicOff}
              label={micLabel}
              disabled={!controlsReady}
              onPress={() => runControl(micLabel, () => mediaEngine.setMicrophone(!media.micOn))}
            />
            {video ? (
              <ControlButton
                Icon={media.cameraOn ? Video : VideoOff}
                label={cameraLabel}
                disabled={!controlsReady}
                onPress={() => runControl(cameraLabel, () => mediaEngine.setCamera(!media.cameraOn))}
              />
            ) : null}
            {video && media.cameraOn ? (
              <ControlButton
                Icon={SwitchCamera}
                label="Switch camera"
                disabled={!controlsReady}
                onPress={() => runControl('Switch camera', () => mediaEngine.flipCamera())}
              />
            ) : null}
            {media.speakerSupported ? (
              <ControlButton
                Icon={media.speakerOn ? Volume2 : VolumeX}
                label={speakerLabel}
                disabled={!controlsReady}
                onPress={() => runControl(speakerLabel, () => mediaEngine.setSpeaker(!media.speakerOn))}
              />
            ) : null}
            {video ? <ControlButton Icon={Hand} label="Sign library" disabled={false} onPress={() => setDrawerOpen(true)} /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={live ? 'End call' : 'Cancel call'}
              accessibilityState={{ disabled: ending }}
              disabled={ending}
              onPress={endCall}
              style={styles.endButton}
            >
              {ending ? <ActivityIndicator color={colors.onPrimary} /> : <PhoneOff size={26} color={colors.onPrimary} />}
            </Pressable>
          </View>
        )}

        {live && profile ? (
          <InterpreterPanel callId={call.id} selfId={profile.id} peerName={peerName} />
        ) : null}

        {!video && !ended && profile ? (
          <AudioPanels
            callId={call.id}
            live={live}
            selfId={profile.id}
            peerId={call.peer.id}
            peerName={peerName}
            language={profile.preferred_language}
            captionFontSize={captionFontSize}
            phrases={aacPhrases}
            captionSource={captionSource}
            room={media.room}
            mediaReconnecting={media.phase === 'reconnecting'}
          />
        ) : null}

        {video && drawerOpen ? <SignInterpreterDrawer onClose={() => setDrawerOpen(false)} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

export function ControlButton({
  Icon,
  label,
  disabled,
  selected = false,
  onPress,
}: {
  Icon: LucideIcon;
  label: string;
  disabled: boolean;
  selected?: boolean;
  onPress: () => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const ink = selected ? colors.onPrimary : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.control, selected && styles.controlSelected, disabled && styles.controlDisabled]}
    >
      <Icon size={22} color={ink} />
      <Text style={[styles.controlLabel, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

function useNow(enabled: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [enabled]);
  return now;
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ink },
  content: { padding: spacing.xl, gap: spacing.lg, paddingBottom: spacing.xxl },
  header: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.lg },
  name: { ...type.display, color: colors.onPrimary, textAlign: 'center' },
  status: { fontSize: 16, color: colors.dot },
  stage: { height: 300, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.body },
  remoteTile: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xl },
  tileText: { color: colors.dot, textAlign: 'center', fontSize: 14 },
  selfTile: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    width: 96,
    height: 128,
    borderRadius: radius.sm,
    backgroundColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  selfLabel: { color: colors.onPrimary, fontWeight: '600', textAlign: 'center' },
  mediaNotice: { fontSize: 14, color: colors.onPrimary, backgroundColor: colors.muted, padding: spacing.md, borderRadius: radius.md },
  connecting: { fontSize: 14, color: colors.dot, textAlign: 'center' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-around', gap: spacing.sm },
  control: {
    minWidth: 84,
    flexGrow: 1,
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  controlSelected: { backgroundColor: colors.primary },
  controlDisabled: { opacity: 0.45 },
  controlLabel: { fontSize: 12, fontWeight: '600', color: colors.ink, textAlign: 'center' },
  endButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.danger,
  },
});
