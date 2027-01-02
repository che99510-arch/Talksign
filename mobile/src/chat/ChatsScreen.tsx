import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CircleUser, Mic, Plus, Search, Users, X } from 'lucide-react-native';

import { errorMessage } from '../api/client';
import type { Conversation, ProfileSummary } from '../api/types';
import { Avatar } from '../components/Avatar';
import { Chip, ErrorText, Field, PrimaryButton, StepHeader } from '../components/ui';
import { useNotice } from '../components/useNotice';
import { JoinByCodeView } from './JoinByCodeView';
import { useInboxEvents } from '../realtime/InboxProvider';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import {
  conversationTitle,
  filterConversations,
  frequentPeers,
  listTime,
  messagePreview,
  modeTag,
  peerOf,
  withPresence,
  type ListFilter,
} from './format';

const FILTERS: { key: ListFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'groups', label: 'Groups' },
];

const FREQUENT_LIMIT = 8;

export function ChatsScreen({
  onOpenConversation,
  onOpenProfile,
}: {
  onOpenConversation: (conversation: Conversation) => void;
  onOpenProfile: () => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { chat } = useSession();
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [filter, setFilter] = useState<ListFilter>('all');
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [notice, setNotice] = useNotice();

  const load = useCallback(async () => {
    try {
      setConversations(await chat.listConversations());
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [chat]);

  useEffect(() => {
    load();
  }, [load]);

  useInboxEvents({
    onEvent: (event) => {
      if (event.type === 'conversation.updated') {
        load();
      } else if (event.type === 'presence.updated') {
        const { user_id, online } = event.data as { user_id: number; online: boolean };
        setConversations((current) => (current ? withPresence(current, user_id, online) : current));
      }
    },
    onOpen: load,
  });

  if (joining) {
    return (
      <JoinByCodeView
        onCancel={() => setJoining(false)}
        onOpen={(conversation) => {
          setJoining(false);
          setCreating(false);
          onOpenConversation(conversation);
        }}
      />
    );
  }

  if (creating) {
    return (
      <NewChatView
        conversations={conversations ?? []}
        onCancel={() => setCreating(false)}
        onJoinByCode={() => setJoining(true)}
        onOpen={(conversation) => {
          setCreating(false);
          onOpenConversation(conversation);
        }}
      />
    );
  }

  const now = new Date();
  const visible = conversations ? filterConversations(conversations, filter, query) : [];
  const emptyMessage = conversations?.length ? 'No chats match this filter.' : 'No chats yet. Tap + to start one.';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.wordmark}>BridgeSign</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Open profile" onPress={onOpenProfile} hitSlop={8}>
          <CircleUser size={26} color={colors.body} />
        </Pressable>
      </View>

      <View style={styles.searchBox}>
        <Search size={20} color={colors.subtle} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search chats..."
          placeholderTextColor={colors.subtle}
          autoCapitalize="none"
          accessibilityLabel="Search chats"
          style={styles.searchInput}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Voice search" onPress={() => setNotice('Coming in a later update: Voice search.')} hitSlop={8}>
          <Mic size={20} color={colors.subtle} />
        </Pressable>
      </View>

      <View style={styles.chips}>
        {FILTERS.map(({ key, label }) => {
          const selected = filter === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => setFilter(key)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <ErrorText message={error} />
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {notice}
        </Text>
      ) : null}
      {conversations === null && !error ? (
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(conversation) => String(conversation.id)}
          renderItem={({ item }) => (
            <ConversationRow conversation={item} now={now} onPress={() => onOpenConversation(item)} />
          )}
          ListEmptyComponent={<Text style={styles.empty}>{emptyMessage}</Text>}
          contentContainerStyle={styles.list}
        />
      )}

      <Pressable accessibilityRole="button" accessibilityLabel="New chat" onPress={() => setCreating(true)} style={styles.fab}>
        <Plus size={28} color={colors.onPrimary} />
      </Pressable>
    </SafeAreaView>
  );
}

function ConversationRow({
  conversation,
  now,
  onPress,
}: {
  conversation: Conversation;
  now: Date;
  onPress: () => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const title = conversationTitle(conversation);
  const peer = peerOf(conversation);
  const isGroup = conversation.kind === 'group';
  const online = !isGroup && peer?.online === true;
  const tag = isGroup ? `Group • ${conversation.participants.length + 1} members` : modeTag(peer?.comm_mode ?? null);
  const unread = conversation.unread_count > 0;
  const lastAt = conversation.last_message?.created_at;
  const label = [title, online ? 'online' : null, unread ? `${conversation.unread_count} unread` : null]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.row}>
      {isGroup ? (
        <Avatar name={title} icon={<Users size={24} color={colors.muted} />} />
      ) : (
        <Avatar name={title} uri={peer?.profile_picture_url} online={online} />
      )}
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {title}
          </Text>
          {lastAt ? <Text style={styles.rowTime}>{listTime(lastAt, now)}</Text> : null}
        </View>
        {tag ? (
          <View style={[styles.tag, { borderColor: isGroup ? colors.border : colors.secondary }]}>
            <Text style={[styles.tagLabel, { color: isGroup ? colors.muted : colors.secondary }]}>{tag}</Text>
          </View>
        ) : null}
        <View style={styles.rowTop}>
          <Text style={[styles.preview, unread && styles.previewUnread]} numberOfLines={1}>
            {messagePreview(conversation.last_message)}
          </Text>
          {unread ? (
            <View style={styles.badge}>
              <Text style={styles.badgeLabel}>{conversation.unread_count}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

type NewChatMode = 'direct' | 'group';

function NewChatView({
  conversations,
  onCancel,
  onOpen,
  onJoinByCode,
}: {
  conversations: Conversation[];
  onCancel: () => void;
  onOpen: (conversation: Conversation) => void;
  onJoinByCode: () => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { chat } = useSession();
  const [mode, setMode] = useState<NewChatMode>('direct');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ProfileSummary[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [startingId, setStartingId] = useState<number | null>(null);
  const [selected, setSelected] = useState<ProfileSummary[]>([]);
  const [groupName, setGroupName] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const frequent = frequentPeers(conversations, FREQUENT_LIMIT);

  async function search() {
    const term = query.trim();
    if (!term) return;
    setSearching(true);
    setError(null);
    try {
      setResults(await chat.searchContacts(term));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSearching(false);
    }
  }

  async function startDirect(profile: ProfileSummary) {
    setStartingId(profile.id);
    setError(null);
    try {
      onOpen(await chat.startDirect(profile.id));
    } catch (caught) {
      setError(errorMessage(caught));
      setStartingId(null);
    }
  }

  function toggleMember(profile: ProfileSummary) {
    setSelected((current) =>
      current.some((member) => member.id === profile.id)
        ? current.filter((member) => member.id !== profile.id)
        : [...current, profile],
    );
  }

  function pick(profile: ProfileSummary) {
    if (mode === 'direct') startDirect(profile);
    else toggleMember(profile);
  }

  async function createGroup() {
    const title = groupName.trim();
    if (!title || selected.length < 2 || creatingGroup) return;
    setCreatingGroup(true);
    setError(null);
    try {
      onOpen(await chat.createGroup(title, selected.map((member) => member.id)));
    } catch (caught) {
      setError(errorMessage(caught));
      setCreatingGroup(false);
    }
  }

  const canCreateGroup = groupName.trim().length > 0 && selected.length >= 2 && !creatingGroup;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StepHeader title="New chat" onBack={onCancel} />
      <View style={styles.newChat}>
        <View style={styles.modeRow}>
          <Chip label="Direct" selected={mode === 'direct'} onPress={() => setMode('direct')} />
          <Chip label="Group" selected={mode === 'group'} onPress={() => setMode('group')} />
          <Chip label="Invite code" selected={false} onPress={onJoinByCode} />
        </View>

        <View style={styles.searchBox}>
          <Search size={20} color={colors.subtle} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={search}
            placeholder="Email, @username or phone"
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Find a person"
            style={styles.searchInput}
          />
        </View>
        <PrimaryButton label="Search" onPress={search} disabled={!query.trim()} loading={searching} />

        {results === null && frequent.length > 0 ? (
          <View style={styles.frequent}>
            <Text style={styles.sectionLabel}>Frequent</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.frequentRow}>
              {frequent.map((profile) => (
                <Pressable
                  key={profile.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${mode === 'direct' ? 'Message' : 'Add'} ${profile.display_name}`}
                  accessibilityState={{ selected: selected.some((member) => member.id === profile.id) }}
                  onPress={() => pick(profile)}
                  style={styles.frequentItem}
                >
                  <Avatar name={profile.display_name} uri={profile.profile_picture_url} size={52} online={profile.online} />
                  <Text style={styles.frequentName} numberOfLines={1}>
                    {profile.display_name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <ErrorText message={error} />
        {results?.length === 0 ? (
          <Text style={styles.empty}>No one found. People must be discoverable to be found.</Text>
        ) : null}
        {results?.map((profile) => {
          const isMember = selected.some((member) => member.id === profile.id);
          return (
            <View key={profile.id} style={styles.result}>
              <View style={styles.resultRow}>
                <Avatar name={profile.display_name} uri={profile.profile_picture_url} size={44} online={profile.online} />
                <View style={styles.resultText}>
                  <Text style={styles.rowTitle}>{profile.display_name}</Text>
                  {modeTag(profile.comm_mode) ? (
                    <View style={[styles.tag, { borderColor: colors.secondary }]}>
                      <Text style={[styles.tagLabel, { color: colors.secondary }]}>{modeTag(profile.comm_mode)}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              {mode === 'direct' ? (
                <PrimaryButton
                  label="Message"
                  onPress={() => startDirect(profile)}
                  disabled={startingId !== null}
                  loading={startingId === profile.id}
                />
              ) : (
                <Chip label={isMember ? 'Added' : 'Add'} selected={isMember} onPress={() => toggleMember(profile)} />
              )}
            </View>
          );
        })}

        {mode === 'group' ? (
          <View style={styles.groupBox}>
            <Text style={styles.sectionLabel}>
              {selected.length === 0 ? 'Add at least two people to make a group.' : `${selected.length} selected`}
            </Text>
            {selected.length > 0 ? (
              <View style={styles.memberChips}>
                {selected.map((member) => (
                  <Pressable
                    key={member.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${member.display_name}`}
                    onPress={() => toggleMember(member)}
                    style={styles.memberChip}
                  >
                    <Text style={styles.memberChipLabel} numberOfLines={1}>
                      {member.display_name}
                    </Text>
                    <X size={14} color={colors.primary} />
                  </Pressable>
                ))}
              </View>
            ) : null}
            <Field
              label="Group name"
              value={groupName}
              onChangeText={setGroupName}
              maxLength={80}
              autoCapitalize="sentences"
            />
            <PrimaryButton label="Create group" onPress={createGroup} disabled={!canCreateGroup} loading={creatingGroup} />
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  wordmark: { fontSize: 24, fontWeight: '700', color: colors.ink },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.xl,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: spacing.md },
  chips: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.xl, paddingVertical: spacing.lg },
  chip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
  },
  chipSelected: { backgroundColor: colors.primary },
  chipLabel: { fontSize: 15, fontWeight: '600', color: colors.muted },
  chipLabelSelected: { color: colors.onPrimary },
  notice: { ...type.caption, textAlign: 'center', paddingBottom: spacing.sm },
  loader: { marginTop: spacing.xxl },
  list: { paddingBottom: 96 },
  empty: { ...type.caption, textAlign: 'center', padding: spacing.xl },
  row: {
    flexDirection: 'row',
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowBody: { flex: 1, gap: spacing.xs },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  rowTitle: { flexShrink: 1, fontSize: 17, fontWeight: '600', color: colors.ink },
  rowTime: { fontSize: 13, color: colors.muted },
  tag: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  tagLabel: { fontSize: 12, fontWeight: '600' },
  preview: { flex: 1, fontSize: 15, color: colors.muted },
  previewUnread: { color: colors.ink, fontWeight: '600' },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  badgeLabel: { fontSize: 12, fontWeight: '700', color: colors.onPrimary },
  fab: {
    position: 'absolute',
    right: spacing.xl,
    bottom: spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  newChat: { padding: spacing.xl, gap: spacing.lg },
  modeRow: { flexDirection: 'row', gap: spacing.sm },
  sectionLabel: { ...type.label },
  frequent: { gap: spacing.sm },
  frequentRow: { gap: spacing.lg },
  frequentItem: { width: 64, alignItems: 'center', gap: spacing.xs },
  frequentName: { fontSize: 13, color: colors.body, maxWidth: 64 },
  result: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  resultText: { flex: 1, gap: spacing.xs, alignItems: 'flex-start' },
  groupBox: { gap: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  memberChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: 220,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.selectedSurface,
  },
  memberChipLabel: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: colors.primary },
});
