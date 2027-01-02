import { useEffect, useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search, Users } from 'lucide-react-native';

import { errorMessage } from '../api/client';
import type { Conversation, GroupMember, GroupSettings, JoinRequest, MuteDuration, ProfileSummary } from '../api/types';
import { Avatar } from '../components/Avatar';
import { Chip, ErrorText, PrimaryButton, StepHeader, TextButton } from '../components/ui';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { GroupEditScreen } from './GroupEditScreen';
import {
  addableContacts,
  canAddMembers,
  canEditInfo,
  canRemoveMember,
  canShareInvite,
  canToggleAdmin,
  fitsGroup,
  GROUP_MAX_MEMBERS,
  isGroupAdmin,
  muteLabel,
} from './groupMembers';

const SETTING_ROWS: { field: keyof GroupSettings; label: string; hint: string }[] = [
  { field: 'edit_info_admins_only', label: 'Edit group info', hint: 'Only admins can change the name, description and icon.' },
  { field: 'send_admins_only', label: 'Send messages', hint: 'Only admins can send messages.' },
  { field: 'add_admins_only', label: 'Add members', hint: 'Only admins can add members.' },
  { field: 'invite_admins_only', label: 'Invite via link', hint: 'Only admins can share the invite link.' },
  { field: 'approve_new_members', label: 'Approve new members', hint: 'Admins must approve people who join or are added.' },
];

const MUTE_OPTIONS: { label: string; duration: MuteDuration }[] = [
  { label: '8 hours', duration: '8h' },
  { label: '1 week', duration: '1w' },
  { label: 'Always', duration: 'always' },
];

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
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ProfileSummary[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<ProfileSummary[]>([]);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [requests, setRequests] = useState<JoinRequest[]>([]);

  const admin = isGroupAdmin(conversation, currentUserId);
  const candidates = results ? addableContacts(results, conversation) : null;
  const canAdd = canAddMembers(conversation, currentUserId);
  const canInvite = canShareInvite(conversation, currentUserId);

  useEffect(() => {
    if (!canInvite) return;
    chat.getInviteCode(conversation.id).then(setInviteCode).catch(() => setInviteCode(null));
  }, [chat, conversation.id, canInvite]);

  useEffect(() => {
    if (!admin || !conversation.settings.approve_new_members) {
      setRequests([]);
      return;
    }
    chat.listJoinRequests(conversation.id).then(setRequests).catch(() => setRequests([]));
  }, [admin, chat, conversation.id, conversation.settings.approve_new_members]);

  if (editing) {
    return <GroupEditScreen conversation={conversation} onBack={() => setEditing(false)} onChanged={onChanged} />;
  }

  async function run(action: () => Promise<unknown>, refresh = true) {
    setBusy(true);
    setError(null);
    try {
      await action();
      if (refresh) onChanged(await chat.getConversation(conversation.id));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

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
      if (updated.requested > 0) {
        Alert.alert('Requests sent', `${updated.requested} request(s) were sent to the admins for approval.`);
      }
      onChanged(await chat.getConversation(conversation.id));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setAdding(false);
    }
  }

  function manageMember(member: GroupMember) {
    const options: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (canToggleAdmin(conversation, currentUserId, member)) {
      options.push({
        text: member.is_admin ? 'Dismiss as admin' : 'Make group admin',
        onPress: () => run(() => chat.setGroupAdmin(conversation.id, member.id, !member.is_admin)),
      });
    }
    if (canRemoveMember(conversation, currentUserId, member)) {
      options.push({
        text: 'Remove from group',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Remove from group', `Remove ${member.display_name} from ${conversation.title}?`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove', style: 'destructive', onPress: () => run(() => chat.removeMember(conversation.id, member.id)) },
          ]),
      });
    }
    if (options.length === 0) return;
    Alert.alert(member.display_name, undefined, [...options, { text: 'Cancel', style: 'cancel' }]);
  }

  function chooseMute() {
    const options = MUTE_OPTIONS.map((option) => ({
      text: option.label,
      onPress: () => run(() => chat.setMute(conversation.id, option.duration), true),
    }));
    if (conversation.muted_until && muteLabel(conversation.muted_until, new Date()) !== 'Notifications on') {
      options.push({ text: 'Unmute', onPress: () => run(() => chat.setMute(conversation.id, 'off'), true) });
    }
    Alert.alert('Mute notifications', undefined, [...options, { text: 'Cancel', style: 'cancel', onPress: undefined }]);
  }

  async function shareInvite() {
    if (!inviteCode) return;
    await Share.share({
      message: `Join my BridgeSign group "${conversation.title}" with this invite code: ${inviteCode}`,
    });
  }

  function resetInvite() {
    Alert.alert('Reset invite link', 'The current link will stop working. Continue?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            setInviteCode(await chat.resetInviteCode(conversation.id));
          } catch (caught) {
            setError(errorMessage(caught));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  function confirmLeave() {
    Alert.alert('Leave group', `You will no longer see messages in ${conversation.title}.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          setError(null);
          try {
            await chat.removeMember(conversation.id, currentUserId);
            onChanged(null);
          } catch (caught) {
            setError(errorMessage(caught));
          }
        },
      },
    ]);
  }

  async function changeSetting(field: keyof GroupSettings, value: boolean) {
    await run(() => chat.updateGroup(conversation.id, { [field]: value }));
  }

  const memberCount = conversation.members.length;
  const now = new Date();

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StepHeader title="Group info" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.summary}>
          <Avatar
            name={conversation.title}
            uri={conversation.icon_url}
            size={72}
            icon={<Users size={30} color={colors.muted} />}
          />
          <Text style={styles.title}>{conversation.title}</Text>
          {conversation.description ? <Text style={styles.description}>{conversation.description}</Text> : null}
          <Text style={styles.caption}>{`${memberCount} of ${GROUP_MAX_MEMBERS} members`}</Text>
          {canEditInfo(conversation, currentUserId) ? (
            <TextButton label="Edit group info" onPress={() => setEditing(true)} disabled={busy} />
          ) : null}
        </View>
        <ErrorText message={error} />

        <Text style={styles.sectionLabel}>Notifications</Text>
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{muteLabel(conversation.muted_until, now)}</Text>
          </View>
          <TextButton label="Mute" onPress={chooseMute} disabled={busy} />
        </View>

        {canInvite && inviteCode ? (
          <>
            <Text style={styles.sectionLabel}>Invite link</Text>
            <View style={styles.row}>
              <View style={styles.rowText}>
                <Text style={styles.code} selectable>
                  {inviteCode}
                </Text>
              </View>
              <TextButton label="Share" onPress={shareInvite} disabled={busy} />
              {admin ? <TextButton label="Reset" onPress={resetInvite} disabled={busy} /> : null}
            </View>
          </>
        ) : null}

        {admin && requests.length > 0 ? (
          <>
            <Text style={styles.sectionLabel}>{`Pending requests (${requests.length})`}</Text>
            {requests.map((request) => (
              <View key={request.user.id} style={styles.row}>
                <Avatar name={request.user.display_name} uri={request.user.profile_picture_url} size={44} />
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {request.user.display_name}
                  </Text>
                </View>
                <TextButton
                  label="Approve"
                  disabled={busy}
                  onPress={() => run(() => chat.approveJoinRequest(conversation.id, request.user.id))}
                />
                <TextButton
                  label="Deny"
                  disabled={busy}
                  onPress={() =>
                    run(() => chat.denyJoinRequest(conversation.id, request.user.id), false).then(() =>
                      setRequests((current) => current.filter((item) => item.user.id !== request.user.id)),
                    )
                  }
                />
              </View>
            ))}
          </>
        ) : null}

        <Text style={styles.sectionLabel}>Members</Text>
        {conversation.members.map((member) => {
          const actionable =
            canToggleAdmin(conversation, currentUserId, member) || canRemoveMember(conversation, currentUserId, member);
          return (
            <View key={member.id} style={styles.row}>
              <Avatar name={member.display_name} uri={member.profile_picture_url} size={44} online={member.online} />
              <View style={styles.rowText}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {member.id === currentUserId ? `${member.display_name} (you)` : member.display_name}
                </Text>
                {member.is_admin ? <Text style={styles.tag}>Group admin</Text> : null}
              </View>
              {actionable ? (
                <TextButton
                  label="Manage"
                  onPress={() => manageMember(member)}
                  disabled={busy}
                />
              ) : null}
            </View>
          );
        })}

        {admin ? (
          <>
            <Text style={styles.sectionLabel}>Permissions</Text>
            {SETTING_ROWS.map((setting) => (
              <View key={setting.field} style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{setting.label}</Text>
                  <Text style={styles.caption}>{setting.hint}</Text>
                </View>
                <Switch
                  value={conversation.settings[setting.field]}
                  onValueChange={(value) => changeSetting(setting.field, value)}
                  disabled={busy}
                  accessibilityLabel={setting.label}
                />
              </View>
            ))}
          </>
        ) : null}

        {canAdd ? (
          <>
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
                {!fitsGroup(conversation, selected.length) ? (
                  <Text style={styles.caption}>{`A group can have at most ${GROUP_MAX_MEMBERS} members.`}</Text>
                ) : null}
                <PrimaryButton
                  label={`Add ${selected.length} to group`}
                  onPress={addSelected}
                  disabled={!fitsGroup(conversation, selected.length) || adding}
                  loading={adding}
                />
              </>
            ) : null}
          </>
        ) : null}

        <View style={styles.leave}>
          <TextButton label="Leave group" onPress={confirmLeave} disabled={adding || busy} />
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
    description: { fontSize: 15, color: colors.ink, textAlign: 'center' },
    caption: { ...type.caption, textAlign: 'center' },
    code: { fontSize: 17, fontWeight: '700', color: colors.ink, letterSpacing: 1 },
    sectionLabel: { ...type.label, marginTop: spacing.md },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
    rowText: { flex: 1, gap: spacing.xs, alignItems: 'flex-start' },
    rowTitle: { flexShrink: 1, fontSize: 17, fontWeight: '600', color: colors.ink },
    tag: { fontSize: 13, color: colors.muted },
    searchBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md },
    searchInput: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: spacing.md },
    leave: { marginTop: spacing.xl, alignItems: 'center' },
  });
