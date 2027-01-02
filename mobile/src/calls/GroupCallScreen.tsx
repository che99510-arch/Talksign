import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Captions, Hand, Mic, MicOff, MessageSquareText, PhoneOff, SwitchCamera, Video, VideoOff, Volume2, VolumeX } from 'lucide-react-native';
import type { LocalVideoTrack, VideoTrack } from 'livekit-client';

import { errorMessage } from '../api/client';
import type { GroupCall } from '../api/types';
import { Avatar } from '../components/Avatar';
import { ErrorText, PrimaryButton } from '../components/ui';
import { useSession } from '../session/SessionProvider';
import { readAccessibility } from '../settings/accessibility';
import { groupCaptionBanner } from '../speech/captions';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { ControlButton } from './CallScreen';
import { useCalls } from './CallsProvider';
import { GroupCaptionsPanel, GroupPhrasesPanel } from './GroupPanels';
import { captionNotice, chooseSpotlight, nextActiveSpeaker, type ActiveSpeaker } from './groupCalls';
import { mediaEngine } from './mediaEngine';
import { SignInterpreterDrawer } from './SignInterpreter';
import { VideoSurface } from './VideoSurface';
import { useGroupRoom } from './useGroupRoom';

type CallTile = {
  identity: string;
  name: string;
  video: VideoTrack | LocalVideoTrack | null;
  speaking: boolean;
  signing: boolean;
  self: boolean;
};

type Panel = 'captions' | 'phrases' | 'sign';

export function GroupCallScreen({ call }: { call: GroupCall }) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { calls: callApi, profile } = useSession();
  const { leaveGroupCall, closeGroupCall } = useCalls();
  const media = useSyncExternalStore(mediaEngine.subscribe, mediaEngine.getSnapshot);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [controlError, setControlError] = useState<string | null>(null);
  const [busyControl, setBusyControl] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [activeSpeaker, setActiveSpeaker] = useState<ActiveSpeaker>(null);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [shareSpeech, setShareSpeech] = useState(true);
  const [panel, setPanel] = useState<Panel | null>('captions');
  const mediaRequestedFor = useRef<number | null>(null);
  const liveRef = useRef(false);
  const mountedRef = useRef(false);

  const live = call.status === 'active';
  liveRef.current = live;
  const video = call.media === 'video';
  const connected = media.phase === 'connected' || media.phase === 'reconnecting';
  const selfIdentity = `user-${profile?.id ?? 0}`;
  const { captionFontSize, aacPhrases } = readAccessibility(profile?.accessibility_settings);
  const language = profile?.preferred_language ?? 'en';
  const group = useGroupRoom({
    callId: call.id,
    language,
    captionsOn: captionsOn && live,
    shareSpeech,
    room: media.room,
  });
  const consentLine = live ? captionNotice(captionsOn, group.viewers.length) : null;
  const names: Record<number, string> = Object.fromEntries(
    call.participants.map((participant) => [participant.id, participant.display_name]),
  );
  if (profile) names[profile.id] = 'You';
  const nameOf = (userId: number) => names[userId] ?? 'Member';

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
        const credentials = await callApi.groupMediaToken(call.id);
        await mediaEngine.connect(credentials, call.media);
        if (!mountedRef.current || !liveRef.current) void mediaEngine.disconnect();
      } catch (caught) {
        setConnectError(errorMessage(caught));
      }
    })();
  }, [live, call.id, call.media, callApi]);

  const speakingKey = [
    ...(media.selfSpeaking ? [selfIdentity] : []),
    ...media.remotes.filter((remote) => remote.speaking).map((remote) => remote.identity),
  ].join(',');
  useEffect(() => {
    if (!speakingKey) return;
    setActiveSpeaker((previous) => nextActiveSpeaker(previous, speakingKey.split(','), Date.now()));
  }, [speakingKey]);

  const selfTile: CallTile = {
    identity: selfIdentity,
    name: 'You',
    video: media.localVideo,
    speaking: media.selfSpeaking,
    signing: group.selfSigning,
    self: true,
  };
  const tiles: CallTile[] = [
    selfTile,
    ...media.remotes.map((remote) => ({
      identity: remote.identity,
      name: remote.name,
      video: remote.video,
      speaking: remote.speaking,
      signing: group.signers.includes(remote.identity),
      self: false,
    })),
  ];
  const spotlightId = chooseSpotlight({
    selfIdentity,
    pinnedIdentity: pinnedId,
    signers: group.signers,
    selfSigning: group.selfSigning,
    activeSpeaker,
    remotes: media.remotes,
  });
  const spotlight = tiles.find((tile) => tile.identity === spotlightId) ?? selfTile;
  const strip = tiles.filter((tile) => tile.identity !== spotlight.identity);

  function togglePin(identity: string) {
    setPinnedId((current) => (current === identity ? null : identity));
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

  async function leave() {
    setLeaving(true);
    setControlError(null);
    try {
      await leaveGroupCall(call);
    } catch (caught) {
      setControlError(errorMessage(caught));
      setLeaving(false);
    }
  }

  const controlsReady = connected && busyControl === null;
  const signLabel = group.selfSigning ? 'Stop signing' : "I'm signing";
  const captionBannerText = groupCaptionBanner({
    connectionOk: media.phase !== 'reconnecting',
    enabled: captionsOn && live,
    hasRoom: media.room !== null,
    captionError: group.captionError,
    workerSilent: group.workerSilent,
    statuses: group.statuses,
    selfId: profile?.id ?? 0,
    nameOf,
  });
  const micLabel = media.micOn ? 'Mute microphone' : 'Unmute microphone';
  const cameraLabel = media.cameraOn ? 'Turn off camera' : 'Turn on camera';
  const speakerLabel = media.speakerOn ? 'Speaker on' : 'Speaker off';
  const statusLine = !live
    ? 'This call has ended.'
    : connected
      ? `${call.participants.length} of ${call.max_participants} on call`
      : 'Connecting…';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.title}>{video ? 'Group video call' : 'Group voice call'}</Text>
        <Text style={styles.status} accessibilityLiveRegion="polite">
          {statusLine}
        </Text>
        {consentLine ? (
          <Text style={styles.consent} accessibilityLiveRegion="polite">
            {consentLine}
          </Text>
        ) : null}
      </View>

      <View style={styles.stage}>
        <Tile tile={spotlight} large pinned={pinnedId === spotlight.identity} onPress={() => togglePin(spotlight.identity)} />
      </View>

      {strip.length > 0 ? (
        <View style={styles.strip}>
          {strip.map((tile) => (
            <Tile key={tile.identity} tile={tile} pinned={pinnedId === tile.identity} onPress={() => togglePin(tile.identity)} />
          ))}
        </View>
      ) : null}

      {live && !connected && !connectError ? <Text style={styles.connecting}>Setting up media…</Text> : null}
      {connectError ? (
        <Text accessibilityRole="alert" style={styles.mediaNotice}>
          Live media could not connect: {connectError}.
        </Text>
      ) : null}
      {media.phase === 'reconnecting' ? (
        <Text accessibilityRole="alert" style={styles.mediaNotice}>
          Reconnecting call media.
        </Text>
      ) : null}
      {media.notice ? (
        <Text accessibilityRole="alert" style={styles.mediaNotice}>
          {media.notice}
        </Text>
      ) : null}
      <ErrorText message={controlError} />

      {live && profile && panel ? (
        panel === 'captions' ? (
          <GroupCaptionsPanel
            lines={group.lines}
            names={names}
            banner={captionBannerText}
            captionsOn={captionsOn}
            onCaptionsChange={setCaptionsOn}
            shareSpeech={shareSpeech}
            onShareSpeechChange={setShareSpeech}
            fontSize={captionFontSize}
          />
        ) : panel === 'phrases' ? (
          <GroupPhrasesPanel phrases={aacPhrases} conversationId={call.conversation_id} language={language} />
        ) : (
          <SignInterpreterDrawer onClose={() => setPanel(null)} />
        )
      ) : null}

      {!live ? (
        <PrimaryButton label="Close" onPress={closeGroupCall} />
      ) : (
        <View style={styles.controls}>
          <ControlButton
            Icon={Hand}
            label={signLabel}
            disabled={!controlsReady}
            onPress={() => group.setSelfSigning(!group.selfSigning)}
          />
          <ControlButton
            Icon={Captions}
            label="Captions"
            disabled={false}
            selected={panel === 'captions'}
            onPress={() => setPanel(panel === 'captions' ? null : 'captions')}
          />
          <ControlButton
            Icon={MessageSquareText}
            label="Quick phrases"
            disabled={false}
            selected={panel === 'phrases'}
            onPress={() => setPanel(panel === 'phrases' ? null : 'phrases')}
          />
          <ControlButton
            Icon={Hand}
            label="Sign library"
            disabled={false}
            selected={panel === 'sign'}
            onPress={() => setPanel(panel === 'sign' ? null : 'sign')}
          />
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Leave call"
            accessibilityState={{ disabled: leaving }}
            disabled={leaving}
            onPress={leave}
            style={styles.endButton}
          >
            {leaving ? <ActivityIndicator color={colors.onPrimary} /> : <PhoneOff size={26} color={colors.onPrimary} />}
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

function Tile({
  tile,
  large = false,
  pinned,
  onPress,
}: {
  tile: CallTile;
  large?: boolean;
  pinned: boolean;
  onPress: () => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const state = [tile.signing ? 'signing' : null, tile.speaking ? 'speaking' : null, pinned ? 'pinned' : null]
    .filter(Boolean)
    .join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tile.name}${state ? `, ${state}` : ''}. Tap to ${pinned ? 'unpin' : 'pin'}`}
      onPress={onPress}
      style={[styles.tile, large ? styles.tileLarge : styles.tileSmall, tile.speaking && styles.speaking]}
    >
      {tile.video ? (
        <VideoSurface track={tile.video} mirror={tile.self} />
      ) : (
        <Avatar name={tile.name} size={large ? 96 : 48} />
      )}
      {tile.signing ? (
        <View style={styles.signBadge}>
          <Hand size={14} color={colors.onPrimary} />
          <Text style={styles.signBadgeText}>Signing</Text>
        </View>
      ) : null}
      <Text style={styles.tileName} numberOfLines={1}>
        {tile.name}
      </Text>
    </Pressable>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ink, padding: spacing.lg, gap: spacing.md },
  header: { alignItems: 'center', gap: spacing.xs },
  title: { ...type.display, fontSize: 22, color: colors.onPrimary, textAlign: 'center' },
  status: { fontSize: 15, color: colors.dot },
  consent: { fontSize: 13, color: colors.onPrimary, textAlign: 'center', paddingHorizontal: spacing.md },
  stage: { flex: 1, minHeight: 240 },
  strip: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  tile: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.body,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'transparent',
  },
  tileLarge: { flex: 1 },
  tileSmall: { width: 96, height: 128 },
  speaking: { borderColor: colors.online },
  signBadge: {
    position: 'absolute',
    top: spacing.xs,
    left: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
  },
  signBadgeText: { color: colors.onPrimary, fontWeight: '700', fontSize: 12 },
  tileName: {
    position: 'absolute',
    left: spacing.xs,
    bottom: spacing.xs,
    maxWidth: '90%',
    color: colors.onPrimary,
    fontWeight: '600',
    fontSize: 13,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.muted,
  },
  connecting: { fontSize: 14, color: colors.dot, textAlign: 'center' },
  mediaNotice: { fontSize: 14, color: colors.onPrimary, backgroundColor: colors.muted, padding: spacing.md, borderRadius: radius.md },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-around', gap: spacing.sm },
  endButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.danger,
  },
});
