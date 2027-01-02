import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Users } from 'lucide-react-native';

import { errorMessage } from '../api/client';
import type { Conversation } from '../api/types';
import { Avatar } from '../components/Avatar';
import { ErrorText, PrimaryButton, StepHeader, TextButton } from '../components/ui';
import { useSession } from '../session/SessionProvider';
import { photoProblem } from '../settings/profile';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { GROUP_DESCRIPTION_MAX, GROUP_TITLE_MAX, groupDraftProblem, groupPatchFor } from './groupInfo';

export function GroupEditScreen({
  conversation,
  onBack,
  onChanged,
}: {
  conversation: Conversation;
  onBack: () => void;
  onChanged: (conversation: Conversation) => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { chat } = useSession();
  const [title, setTitle] = useState(conversation.title);
  const [description, setDescription] = useState(conversation.description);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function chooseIcon() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Allow photo access in your phone settings to choose a group icon.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    const problem = photoProblem(asset);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onChanged(
        await chat.uploadGroupIcon(conversation.id, {
          uri: asset.uri,
          name: asset.fileName ?? 'icon.jpg',
          mimeType: asset.mimeType ?? 'image/jpeg',
        }),
      );
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function removeIcon() {
    setBusy(true);
    setError(null);
    try {
      onChanged(await chat.removeGroupIcon(conversation.id));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const draft = { title, description };
    const problem = groupDraftProblem(draft);
    if (problem) {
      setError(problem);
      return;
    }
    const patch = groupPatchFor(conversation, draft);
    if (Object.keys(patch).length === 0) {
      onBack();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onChanged(await chat.updateGroup(conversation.id, patch));
      onBack();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StepHeader title="Edit group info" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.iconRow}>
          <Avatar
            name={conversation.title}
            uri={conversation.icon_url}
            size={72}
            icon={<Users size={30} color={colors.muted} />}
          />
          <TextButton label={conversation.icon_url ? 'Change icon' : 'Add icon'} onPress={chooseIcon} disabled={busy} />
          {conversation.icon_url ? <TextButton label="Remove icon" onPress={removeIcon} disabled={busy} /> : null}
        </View>

        <Text style={styles.label}>Group name</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          maxLength={GROUP_TITLE_MAX}
          accessibilityLabel="Group name"
          style={styles.input}
        />

        <Text style={styles.label}>Description</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          maxLength={GROUP_DESCRIPTION_MAX}
          multiline
          accessibilityLabel="Group description"
          placeholder="What is this group for?"
          placeholderTextColor={colors.subtle}
          style={[styles.input, styles.multiline]}
        />

        <ErrorText message={error} />
        <PrimaryButton label="Save" onPress={save} disabled={busy} loading={busy} />
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette, type: Typography) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.canvas },
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
    iconRow: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
    label: { ...type.label },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      fontSize: 16,
      color: colors.ink,
    },
    multiline: { minHeight: 100, textAlignVertical: 'top' },
  });
