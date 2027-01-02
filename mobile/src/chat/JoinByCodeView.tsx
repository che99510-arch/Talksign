import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Users } from 'lucide-react-native';

import { ApiError, errorMessage } from '../api/client';
import type { Conversation, InvitePreview } from '../api/types';
import { Avatar } from '../components/Avatar';
import { ErrorText, PrimaryButton, StepHeader } from '../components/ui';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { inviteCodeFrom } from './groupInfo';

export function JoinByCodeView({
  onCancel,
  onOpen,
}: {
  onCancel: () => void;
  onOpen: (conversation: Conversation) => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { chat } = useSession();
  const [input, setInput] = useState('');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);

  async function find() {
    const code = inviteCodeFrom(input);
    if (!code) {
      setError('Enter the full invite code from the group.');
      return;
    }
    setBusy(true);
    setError(null);
    setRequested(false);
    try {
      setPreview(await chat.previewInvite(code));
    } catch (caught) {
      setPreview(null);
      setError(
        caught instanceof ApiError && caught.status === 404
          ? 'That invite code is not valid. The link may have been reset.'
          : errorMessage(caught),
      );
    } finally {
      setBusy(false);
    }
  }

  async function join() {
    const code = inviteCodeFrom(input);
    if (!code) return;
    setBusy(true);
    setError(null);
    try {
      const result = await chat.joinByInvite(code);
      if (result.status === 'requested') {
        setRequested(true);
      } else if (result.conversation) {
        onOpen(result.conversation);
      }
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StepHeader title="Join with code" onBack={onCancel} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.caption}>Paste the invite code a group member shared with you.</Text>
        <TextInput
          value={input}
          onChangeText={(value) => {
            setInput(value);
            setPreview(null);
            setRequested(false);
          }}
          placeholder="Invite code"
          placeholderTextColor={colors.subtle}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Invite code"
          style={styles.input}
        />
        <PrimaryButton label="Find group" onPress={find} disabled={!input.trim() || busy} loading={busy && !preview} />
        <ErrorText message={error} />

        {preview ? (
          <View style={styles.card}>
            <Avatar name={preview.title} uri={preview.icon_url} size={64} icon={<Users size={26} color={colors.muted} />} />
            <Text style={styles.title}>{preview.title}</Text>
            {preview.description ? <Text style={styles.description}>{preview.description}</Text> : null}
            <Text style={styles.caption}>{`${preview.member_count} members`}</Text>
            {requested ? (
              <Text style={styles.caption}>Request sent. A group admin will review it.</Text>
            ) : preview.already_member ? (
              <PrimaryButton label="Open group" onPress={join} disabled={busy} loading={busy} />
            ) : (
              <PrimaryButton
                label={preview.approve_new_members ? 'Request to join' : 'Join group'}
                onPress={join}
                disabled={busy}
                loading={busy}
              />
            )}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette, type: Typography) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.surface },
    content: { padding: spacing.xl, gap: spacing.lg, paddingBottom: spacing.xxl },
    caption: { ...type.caption, textAlign: 'center' },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      fontSize: 16,
      color: colors.ink,
    },
    card: { alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
    title: { fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'center' },
    description: { fontSize: 15, color: colors.ink, textAlign: 'center' },
  });
