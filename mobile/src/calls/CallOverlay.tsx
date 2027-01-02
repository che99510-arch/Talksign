import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { errorMessage } from '../api/client';
import type { CallRecord, GroupCall } from '../api/types';
import { Avatar } from '../components/Avatar';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { CallScreen } from './CallScreen';
import { useCalls } from './CallsProvider';
import { GroupCallScreen } from './GroupCallScreen';

export function CallOverlay() {
  const { active, incoming, closeCall, joinedGroup, groupRinging } = useCalls();
  if (active) {
    return (
      <View style={StyleSheet.absoluteFill}>
        <CallScreen call={active} onClose={closeCall} />
      </View>
    );
  }
  if (joinedGroup) {
    return (
      <View style={StyleSheet.absoluteFill}>
        <GroupCallScreen call={joinedGroup} />
      </View>
    );
  }
  if (incoming) return <IncomingBanner call={incoming} />;
  if (groupRinging) return <GroupRingBanner call={groupRinging} />;
  return null;
}

function GroupRingBanner({ call }: { call: GroupCall }) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { joinGroupCall, dismissGroupRing } = useCalls();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const starter = call.participants.find((participant) => participant.id === call.started_by_id)?.display_name ?? 'A group member';
  const kind = call.media === 'video' ? 'video' : 'voice';

  async function join() {
    setJoining(true);
    setError(null);
    try {
      await joinGroupCall(call);
    } catch (caught) {
      setError(errorMessage(caught));
      setJoining(false);
    }
  }

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <SafeAreaView edges={['top']} pointerEvents="box-none">
        <View style={styles.banner} accessibilityRole="alert">
          <View style={styles.text}>
            <Text style={styles.kind}>Group {kind} call</Text>
            <Text style={styles.name} numberOfLines={1}>
              {starter} started a call
            </Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Dismiss group ${kind} call started by ${starter}`}
            disabled={joining}
            onPress={() => dismissGroupRing(call)}
            style={[styles.action, styles.dismiss]}
          >
            <Text style={styles.actionLabel}>Dismiss</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Join group ${kind} call started by ${starter}`}
            accessibilityState={{ disabled: joining }}
            disabled={joining}
            onPress={join}
            style={[styles.action, styles.answer]}
          >
            {joining ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.actionLabel}>Join</Text>}
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

function IncomingBanner({ call }: { call: CallRecord }) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { answer, decline } = useCalls();
  const [busy, setBusy] = useState<'answer' | 'decline' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: 'answer' | 'decline') {
    setBusy(action);
    setError(null);
    try {
      if (action === 'answer') await answer(call);
      else await decline(call);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  const kind = call.media === 'video' ? 'video' : 'audio';
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <SafeAreaView edges={['top']} pointerEvents="box-none">
        <View style={styles.banner} accessibilityRole="alert">
          <Avatar name={call.peer.display_name} size={44} online={call.peer.online} />
          <View style={styles.text}>
            <Text style={styles.kind}>Incoming {kind} call</Text>
            <Text style={styles.name} numberOfLines={1}>
              {call.peer.display_name}
            </Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Decline ${kind} call from ${call.peer.display_name}`}
            accessibilityState={{ disabled: busy !== null }}
            disabled={busy !== null}
            onPress={() => run('decline')}
            style={[styles.action, styles.decline]}
          >
            {busy === 'decline' ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.actionLabel}>Decline</Text>}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Answer ${kind} call from ${call.peer.display_name}`}
            accessibilityState={{ disabled: busy !== null }}
            disabled={busy !== null}
            onPress={() => run('answer')}
            style={[styles.action, styles.answer]}
          >
            {busy === 'answer' ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.actionLabel}>Answer</Text>}
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-start', zIndex: 10 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    margin: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.ink,
  },
  text: { flex: 1, gap: 2 },
  kind: { fontSize: 13, color: colors.dot },
  name: { ...type.title, color: colors.onPrimary, fontSize: 17 },
  error: { fontSize: 13, color: colors.onPrimary, fontWeight: '600' },
  action: { minWidth: 76, paddingVertical: spacing.sm, borderRadius: radius.pill, alignItems: 'center' },
  decline: { backgroundColor: colors.danger },
  dismiss: { backgroundColor: colors.muted },
  answer: { backgroundColor: colors.online },
  actionLabel: { fontSize: 15, fontWeight: '700', color: colors.onPrimary },
});
