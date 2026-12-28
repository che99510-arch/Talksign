import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { errorMessage } from '../api/client';
import type { Profile } from '../api/types';
import { Avatar } from '../components/Avatar';
import { Field, PrimaryButton, TextButton } from '../components/ui';
import { useSession } from '../session/SessionProvider';
import { spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { DISPLAY_NAME_MAX, FULL_NAME_MAX, photoProblem, profileDraftProblem, profilePatchFor } from './profile';

export function ProfileSection({
  profile,
  onNotice,
  onError,
}: {
  profile: Profile;
  onNotice: (message: string) => void;
  onError: (message: string | null) => void;
}) {
  const { styles } = useThemedStyles(createStyles);
  const { api, updateProfile, replaceProfile } = useSession();
  const [fullName, setFullName] = useState(profile.full_name);
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username ?? '');
  const [busy, setBusy] = useState(false);

  async function saveProfile() {
    const draft = { full_name: fullName, display_name: displayName, username };
    const problem = profileDraftProblem(draft);
    if (problem) {
      onError(problem);
      return;
    }
    const patch = profilePatchFor(profile, draft);
    if (Object.keys(patch).length === 0) {
      onNotice('Nothing has changed.');
      return;
    }
    setBusy(true);
    onError(null);
    try {
      await updateProfile(patch);
      onNotice('Profile saved.');
    } catch (caught) {
      onError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function choosePhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      onError('Allow photo access in your phone settings to choose a profile picture.');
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
      onError(problem);
      return;
    }
    setBusy(true);
    onError(null);
    try {
      const updated = await api.uploadProfilePhoto({
        uri: asset.uri,
        name: asset.fileName ?? 'photo.jpg',
        mimeType: asset.mimeType ?? 'image/jpeg',
      });
      replaceProfile(updated);
      onNotice('Profile photo updated.');
    } catch (caught) {
      onError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    setBusy(true);
    onError(null);
    try {
      replaceProfile(await api.removeProfilePhoto());
      onNotice('Profile photo removed.');
    } catch (caught) {
      onError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <View style={styles.photoRow}>
        <Avatar name={profile.display_name || profile.full_name} uri={profile.profile_picture_url} size={64} />
        <View style={styles.photoActions}>
          <TextButton
            label={profile.profile_picture_url ? 'Change photo' : 'Add photo'}
            onPress={choosePhoto}
            disabled={busy}
          />
          {profile.profile_picture_url ? (
            <TextButton label="Remove photo" onPress={removePhoto} disabled={busy} />
          ) : null}
        </View>
      </View>
      <Field
        label="Full name"
        value={fullName}
        onChangeText={setFullName}
        autoCapitalize="words"
        maxLength={FULL_NAME_MAX}
        editable={!busy}
      />
      <Field
        label="Display name"
        value={displayName}
        onChangeText={setDisplayName}
        autoCapitalize="words"
        maxLength={DISPLAY_NAME_MAX}
        placeholder="Shown to people you chat with"
        editable={!busy}
      />
      <Field
        label="Username"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="3 to 30 letters, numbers or underscores"
        editable={!busy}
      />
      <PrimaryButton label="Save profile" onPress={saveProfile} disabled={busy} loading={busy} />
    </>
  );
}

const createStyles = () =>
  StyleSheet.create({
    photoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    photoActions: { gap: spacing.sm, flexShrink: 1 },
  });
