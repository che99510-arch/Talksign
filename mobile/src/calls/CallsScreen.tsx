import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PhoneIncoming, PhoneMissed, PhoneOutgoing, Phone, Video } from 'lucide-react-native';

import { errorMessage } from '../api/client';
import type { CallMedia, CallRecord } from '../api/types';
import { Avatar } from '../components/Avatar';
import { Chip, ErrorText } from '../components/ui';
import { useNotice } from '../components/useNotice';
import { listTime } from '../chat/format';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { useCalls } from './CallsProvider';
import { formatTimer, historyLabel, isMissed, visibleHistory, type HistoryFilter } from './format';

const FILTERS: { key: HistoryFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'missed', label: 'Missed' },
];

export function CallsScreen() {
  const { colors, type, styles } = useThemedStyles(createStyles);
  const { history, historyError, placeCall } = useCalls();
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [dialing, setDialing] = useState<string | null>(null);
  const [notice, setNotice] = useNotice();
  const now = new Date();

  const visible = history ? visibleHistory(history, filter) : [];
  const emptyMessage = filter === 'missed' ? 'No missed calls.' : 'No calls yet. Start one from a chat.';

  async function dial(call: CallRecord, media: CallMedia) {
    const key = `${call.peer.id}-${media}`;
    setDialing(key);
    try {
      await placeCall(call.peer.id, media);
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setDialing(null);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={type.display}>Calls</Text>
      </View>
      <View style={styles.chips}>
        {FILTERS.map(({ key, label }) => (
          <Chip key={key} label={label} selected={filter === key} onPress={() => setFilter(key)} />
        ))}
      </View>
      <ErrorText message={historyError} />
      {notice ? (
        <Text accessibilityRole="alert" style={styles.notice}>
          {notice}
        </Text>
      ) : null}
      {history === null && !historyError ? (
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(call) => String(call.id)}
          renderItem={({ item }) => (
            <CallRow call={item} now={now} dialing={dialing} onDial={(media) => dial(item, media)} />
          )}
          ListEmptyComponent={<Text style={styles.empty}>{emptyMessage}</Text>}
          contentContainerStyle={styles.list}
        />
      )}
    </SafeAreaView>
  );
}

function CallRow({
  call,
  now,
  dialing,
  onDial,
}: {
  call: CallRecord;
  now: Date;
  dialing: string | null;
  onDial: (media: CallMedia) => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const name = call.peer.display_name;
  const missed = isMissed(call);
  const Icon = missed ? PhoneMissed : call.direction === 'incoming' ? PhoneIncoming : PhoneOutgoing;
  const busy = dialing !== null && dialing.startsWith(`${call.peer.id}-`);
  return (
    <View style={styles.row}>
      <Avatar name={name} size={48} online={call.peer.online} />
      <View style={styles.rowBody}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <View style={styles.meta}>
          <Icon size={15} color={missed ? colors.danger : colors.muted} />
          <Text style={[styles.metaText, missed && styles.missed]}>{historyLabel(call)}</Text>
          <Text style={styles.metaText}>• {listTime(call.created_at, now)}</Text>
          {call.duration_seconds ? <Text style={styles.metaText}>• {formatTimer(call.duration_seconds)}</Text> : null}
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Audio call ${name}`}
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={() => onDial('audio')}
        style={styles.callButton}
        hitSlop={6}
      >
        <Phone size={20} color={colors.primary} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Video call ${name}`}
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={() => onDial('video')}
        style={styles.callButton}
        hitSlop={6}
      >
        <Video size={20} color={colors.primary} />
      </Pressable>
    </View>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.md },
  chips: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.xl, paddingVertical: spacing.lg },
  notice: { ...type.caption, color: colors.danger, textAlign: 'center', paddingBottom: spacing.sm },
  loader: { marginTop: spacing.xxl },
  list: { paddingBottom: 96 },
  empty: { ...type.caption, textAlign: 'center', padding: spacing.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowBody: { flex: 1, gap: spacing.xs },
  name: { fontSize: 17, fontWeight: '600', color: colors.ink },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  metaText: { fontSize: 13, color: colors.muted },
  missed: { color: colors.danger, fontWeight: '600' },
  callButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
