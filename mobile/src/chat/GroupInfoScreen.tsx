import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search, Users } from 'lucide-react-native';

import { errorMessage } from '../api/client';
import type { Conversation, GroupMember, ProfileSummary } from '../api/types';
import { Avatar } from '../components/Avatar';
import { Chip, ErrorText, PrimaryButton, StepHeader, TextButton } from '../components/ui';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { addableContacts, canAddMembers, canRemoveMember, GROUP_MAX_MEMBERS } from './groupMembers';

export function GroupInfoScreen({
  conversation,
  currentUserId,
  onBack,
  onChanged,
}: {
  conversation: Conversation;
  currentUserId: number;
  onBack: () => void;
  onChanged: (conversation: Conversation | null) => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { chat } = useSession();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ProfileSummary[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<ProfileSummary[]>([]);
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const candidates = results ? addableContacts(results, conversation) : null;
  const overCap = conversation.members.length + selected.length > GROUP_MAX_MEMBERS;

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

  function toggle(profile: ProfileSummary) {
    setSelected((current) =>
      current.some((member) => member.id === profile.id)
        ? current.filter((member) => member.id !== profile.id)
        : [...current, profile],
    );
  }

  async function addSelected() {
    setAdding(true);
    setError(null);
    try {
      const updated = await chat.addMembers(conversation.id, selected.map((profile) => profile.id));
      setSelected([]);
      setResults(null);
      setQuery('');
      onChanged(updated);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setAdding(false);
    }
  }

  async function removeMember(member: GroupMember) {
    setBusyId(member.id);
    setError(null);
    try {
      await chat.removeMember(conversation.id, member.id);
      onChanged(await chat.getConversation(conversation.id));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  function confirmRemove(member: GroupMember) {
    Alert.alert('Remove from group', `Remove ${member.display_name} from ${conversation.title}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removeMember(member) },
    ]);
  }

  async function leave() {
    setError(null);
    try {
      await chat.removeMember(conversation.id, currentUserId);
      onChanged(null);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  function confirmLeave() {
    Alert.alert('Leave group', `You will no longer see messages in ${conversation.title}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: leave },
    ]);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StepHeader title="Group info" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.summary}>
          <Avatar name={conversation.title} size={64} icon={<Users size={28} color={colors.muted} />} />
          <Text style={styles.title}>{conversation.title}</Text>
          <Text style={styles.caption}>{`${conversation.members.length} members`}</Text>
        </View>
        <ErrorText message={error} />

        <Text style={styles.sectionLabel}>Members</Text>
        {conversation.members.map((member) => (
          <View key={member.id} style={styles.row}>
            <Avatar name={member.display_name} uri={member.profile_picture_url} size={44} online={member.online} />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {member.id === currentUserId ? `${member.display_name} (you)` : member.display_name}
              </Text>
              {member.is_admin ? <Text style={styles.tag}>Admin</Text> : null}
            </View>
            {canRemoveMember(conversation, currentUserId, member) ? (
              <TextButton label="Remove" onPress={() => confirmRemove(member)} disabled={busyId !== null} />
            ) : null}
          </View>
        ))}

        <Text style={styles.sectionLabel}>Add people</Text>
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

        {candidates?.length === 0 ? (
          <Text style={styles.caption}>No new people found. People must be discoverable to be found.</Text>
        ) : null}
        {candidates?.map((profile) => {
          const picked = selected.some((member) => member.id === profile.id);
          return (
            <View key={profile.id} style={styles.row}>
              <Avatar name={profile.display_name} uri={profile.profile_picture_url} size={44} online={profile.online} />
              <View style={styles.rowText}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {profile.display_name}
                </Text>
              </View>
              <Chip label={picked ? 'Added' : 'Add'} selected={picked} onPress={() => toggle(profile)} />
            </View>
          );
        })}

        {selected.length > 0 ? (
          <>
            {overCap ? <Text style={styles.caption}>{`A group can have at most ${GROUP_MAX_MEMBERS} members.`}</Text> : null}
            <PrimaryButton
              label={`Add ${selected.length} to group`}
              onPress={addSelected}
              disabled={!canAddMembers(conversation, selected.length)}
              loading={adding}
            />
          </>
        ) : null}

        <View style={styles.leave}>
          <TextButton label="Leave group" onPress={confirmLeave} disabled={adding || busyId !== null} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette, type: Typography) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.canvas },
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
    summary: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
    title: { fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'center' },
    caption: { ...type.caption, textAlign: 'center' },
    sectionLabel: { ...type.label, marginTop: spacing.md },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
    rowText: { flex: 1, gap: spacing.xs, alignItems: 'flex-start' },
    rowTitle: { flexShrink: 1, fontSize: 17, fontWeight: '600', color: colors.ink },
    tag: { fontSize: 13, color: colors.muted },
    searchBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md },
    searchInput: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: spacing.md },
    leave: { marginTop: spacing.xl, alignItems: 'center' },
  });
