import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Linking, Modal, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, CircleCheck, CircleX, ImagePlus, Trash2 } from 'lucide-react-native';
import { useAuth } from './AuthContext';
import Avatar from './Avatar';
import { ApiRequestError } from './api';
import { checkUsername, removeProfilePicture, uploadProfilePicture } from './authApi';
import { ErrorBanner, MIN_TOUCH } from './authUi';
import { C, SHADOW } from './theme';
import type { PickedPhoto, User, UserPatch } from './types';

const USERNAME_RULE = /^[a-z0-9_]{3,30}$/;

export function normalizeUsername(value: string) {
  return value.trim().replace(/^@+/, '').toLowerCase();
}

function messageFrom(err: unknown, fallback: string) {
  if (err instanceof ApiRequestError) {
    return err.fieldErrors.photo ?? err.fieldErrors.username ?? err.fieldErrors.display_name ?? err.message;
  }
  return fallback;
}

export function ProfilePhotoEditor({ user }: { user: User }) {
  const { refreshUser } = useAuth();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [preview, setPreview] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const label = user.display_name || user.full_name || user.email;

  const pick = async (source: 'camera' | 'library') => {
    setSheetOpen(false);
    setError('');
    try {
      const permission = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          source === 'camera' ? 'Camera access is off' : 'Photo access is off',
          'Allow access in Settings to choose a profile photo.',
          [
            { text: 'Not now', style: 'cancel' },
            { text: 'Open Settings', onPress: () => { void Linking.openSettings(); } },
          ],
        );
        return;
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      };
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.assets?.[0];
      if (result.canceled || !asset) return;
      setPreview({ uri: asset.uri, mimeType: asset.mimeType, fileName: asset.fileName });
    } catch {
      setError('Could not open the camera or photo library. Please try again.');
    }
  };

  const upload = async () => {
    if (!preview) return;
    setBusy(true);
    setError('');
    try {
      await uploadProfilePicture(preview);
      setPreview(null);
      await refreshUser();
    } catch (err) {
      setError(messageFrom(err, 'Could not save your photo. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = () => {
    setSheetOpen(false);
    Alert.alert('Remove photo?', 'Your profile will show your initials instead.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          setError('');
          removeProfilePicture()
            .then(() => refreshUser())
            .catch((err) => setError(messageFrom(err, 'Could not remove your photo.')))
            .finally(() => setBusy(false));
        },
      },
    ]);
  };

  return (
    <View style={s.photoWrap}>
      <Pressable
        onPress={() => setSheetOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={user.profile_picture_url ? 'Change profile photo' : 'Add profile photo'}
        style={({ pressed }) => [s.avatarPress, pressed && { opacity: 0.85 }]}
      >
        <Avatar name={label} uri={user.profile_picture_url} size={104} />
        <View style={s.badge}>
          <ImagePlus size={16} color={C.white} strokeWidth={2.2} />
        </View>
        {busy && (
          <View style={s.busyOverlay}>
            <ActivityIndicator color={C.white} />
          </View>
        )}
      </Pressable>
      <Text style={s.photoHint}>
        {user.profile_picture_url ? 'Tap to change or remove' : 'Tap to add a photo'}
      </Text>
      {error ? <ErrorBanner message={error} /> : null}

      <Modal visible={sheetOpen} transparent animationType="slide" onRequestClose={() => setSheetOpen(false)}>
        <Pressable style={s.sheetBackdrop} onPress={() => setSheetOpen(false)} accessibilityLabel="Close">
          <Pressable style={s.sheet} accessibilityViewIsModal>
            <Text style={s.sheetTitle} accessibilityRole="header">Profile photo</Text>
            <SheetOption icon={<Camera size={20} color={C.primary} />} label="Take photo" onPress={() => void pick('camera')} />
            <SheetOption
              icon={<ImagePlus size={20} color={C.primary} />}
              label="Choose from library"
              onPress={() => void pick('library')}
            />
            {user.profile_picture_url ? (
              <SheetOption
                icon={<Trash2 size={20} color={C.red} />}
                label="Remove photo"
                danger
                onPress={confirmRemove}
              />
            ) : null}
            <Pressable
              onPress={() => setSheetOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={s.sheetCancel}
            >
              <Text style={s.sheetCancelText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!preview} transparent animationType="fade" onRequestClose={() => setPreview(null)}>
        <View style={s.previewBackdrop}>
          <View style={s.previewCard} accessibilityViewIsModal>
            <Text style={s.sheetTitle} accessibilityRole="header">Preview</Text>
            {preview ? <Avatar name={label} uri={preview.uri} size={180} /> : null}
            <Pressable
              onPress={() => void upload()}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Use this photo"
              accessibilityState={{ disabled: busy, busy }}
              style={({ pressed }) => [s.primaryBtn, busy && { opacity: 0.6 }, pressed && { opacity: 0.85 }]}
            >
              {busy ? <ActivityIndicator color={C.white} /> : <Text style={s.primaryBtnText}>Use this photo</Text>}
            </Pressable>
            <Pressable
              onPress={() => { setPreview(null); setSheetOpen(true); }}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Choose another photo"
              style={s.secondaryBtn}
            >
              <Text style={s.secondaryBtnText}>Choose another</Text>
            </Pressable>
            <Pressable
              onPress={() => setPreview(null)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Cancel photo"
              style={s.textBtn}
            >
              <Text style={s.textBtnText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function SheetOption({
  icon, label, onPress, danger = false,
}: { icon: React.ReactNode; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.sheetOption, pressed && { backgroundColor: C.bgGrey }]}
    >
      {icon}
      <Text style={[s.sheetOptionText, danger && { color: C.red }]}>{label}</Text>
    </Pressable>
  );
}

export function ProfileIdentityForm({ user, onSaved }: { user: User; onSaved?: () => void }) {
  const { saveProfile } = useAuth();
  const [displayName, setDisplayName] = useState(user.display_name);
  const [username, setUsername] = useState(user.username ?? '');
  const [check, setCheck] = useState<{ state: 'idle' | 'checking' | 'ok' | 'error'; message: string }>({
    state: 'idle',
    message: '',
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const currentUsername = user.username ?? '';
  const normalized = normalizeUsername(username);
  const nameChanged = displayName.trim() !== user.display_name;
  const usernameChanged = normalized !== currentUsername;
  const dirty = nameChanged || usernameChanged;

  useEffect(() => {
    if (normalized === currentUsername) {
      setCheck({ state: 'ok', message: currentUsername ? 'This is your current username.' : '' });
      return;
    }
    if (normalized === '') {
      setCheck({ state: 'ok', message: 'Your @username will be removed.' });
      return;
    }
    if (!USERNAME_RULE.test(normalized)) {
      setCheck({ state: 'error', message: 'Use 3 to 30 letters, numbers or underscores.' });
      return;
    }
    let cancelled = false;
    setCheck({ state: 'checking', message: 'Checking availability…' });
    const timer = setTimeout(() => {
      checkUsername(normalized)
        .then((result) => {
          if (cancelled) return;
          setCheck(result.available
            ? { state: 'ok', message: `@${normalized} is available.` }
            : { state: 'error', message: result.reason ?? 'That username is not available.' });
        })
        .catch(() => {
          if (!cancelled) setCheck({ state: 'error', message: 'Could not check availability. Check your connection.' });
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [normalized, currentUsername]);

  const canSave = dirty && check.state === 'ok' && !saving;

  const save = async () => {
    const patch: UserPatch = {};
    if (nameChanged) patch.display_name = displayName.trim();
    if (usernameChanged) patch.username = normalized || null;
    setSaving(true);
    setError('');
    try {
      await saveProfile(patch);
      setUsername(normalized);
      setSaved(true);
      onSaved?.();
    } catch (err) {
      setError(messageFrom(err, 'Could not save your profile. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.form}>
      <Text style={s.fieldLabel}>Display name</Text>
      <TextInput
        value={displayName}
        onChangeText={(v) => { setDisplayName(v); setSaved(false); }}
        placeholder={user.full_name || 'How you appear to others'}
        placeholderTextColor={C.faint}
        maxLength={50}
        returnKeyType="done"
        style={s.input}
        accessibilityLabel="Display name"
      />

      <Text style={s.fieldLabel}>Username</Text>
      <View style={s.usernameRow}>
        <Text style={s.at}>@</Text>
        <TextInput
          value={username.replace(/^@+/, '')}
          onChangeText={(v) => { setUsername(v); setSaved(false); }}
          placeholder="yourname"
          placeholderTextColor={C.faint}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          maxLength={30}
          returnKeyType="done"
          style={[s.input, s.usernameInput]}
          accessibilityLabel="Username"
        />
      </View>
      <View style={s.statusRow} accessibilityLiveRegion="polite">
        {check.state === 'checking' ? <ActivityIndicator size="small" color={C.muted} /> : null}
        {check.state === 'ok' && check.message ? <CircleCheck size={16} color={C.greenDark} /> : null}
        {check.state === 'error' ? <CircleX size={16} color={C.red} /> : null}
        <Text
          style={[
            s.statusText,
            check.state === 'ok' && { color: C.greenDark },
            check.state === 'error' && { color: C.red },
          ]}
        >
          {check.message || 'Letters, numbers and underscores. Others can find you by this name.'}
        </Text>
      </View>

      {error ? <ErrorBanner message={error} /> : null}
      {saved && !dirty ? <Text style={s.savedText} accessibilityLiveRegion="polite">Profile saved.</Text> : null}

      <Pressable
        onPress={() => void save()}
        disabled={!canSave}
        accessibilityRole="button"
        accessibilityLabel="Save profile"
        accessibilityState={{ disabled: !canSave, busy: saving }}
        style={({ pressed }) => [s.primaryBtn, !canSave && s.primaryBtnDisabled, pressed && canSave && { opacity: 0.85 }]}
      >
        {saving ? <ActivityIndicator color={C.white} /> : <Text style={s.primaryBtnText}>Save profile</Text>}
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  photoWrap: { alignItems: 'center', paddingVertical: 12, gap: 6 },
  avatarPress: { position: 'relative', borderRadius: 52, ...SHADOW.sm },
  badge: {
    position: 'absolute', right: 0, bottom: 2,
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: C.white,
  },
  busyOverlay: {
    ...StyleSheet.absoluteFill, borderRadius: 52,
    backgroundColor: '#0B1A2E66', alignItems: 'center', justifyContent: 'center',
  },
  photoHint: { fontSize: 13, color: C.muted },
  sheetBackdrop: { flex: 1, backgroundColor: '#0B1A2E66', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: C.white, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32,
  },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: C.ink, marginBottom: 8, textAlign: 'center' },
  sheetOption: {
    flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: MIN_TOUCH,
    paddingHorizontal: 8, borderRadius: 12,
  },
  sheetOptionText: { fontSize: 16, fontWeight: '600', color: C.ink },
  sheetCancel: {
    marginTop: 8, minHeight: MIN_TOUCH, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: C.bgGrey,
  },
  sheetCancelText: { fontSize: 16, fontWeight: '700', color: C.inkMid },
  previewBackdrop: { flex: 1, backgroundColor: '#0B1A2EAA', alignItems: 'center', justifyContent: 'center', padding: 20 },
  previewCard: {
    width: '100%', maxWidth: 360, backgroundColor: C.white, borderRadius: 22, padding: 22,
    alignItems: 'center', gap: 12, ...SHADOW.md,
  },
  primaryBtn: {
    alignSelf: 'stretch', minHeight: 50, borderRadius: 14, backgroundColor: C.primary,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
  },
  primaryBtnDisabled: { backgroundColor: C.faint },
  primaryBtnText: { color: C.white, fontSize: 16, fontWeight: '700' },
  secondaryBtn: {
    alignSelf: 'stretch', minHeight: 50, borderRadius: 14, borderWidth: 1.5, borderColor: C.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  secondaryBtnText: { color: C.primary, fontSize: 16, fontWeight: '700' },
  textBtn: { minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  textBtnText: { color: C.muted, fontSize: 15, fontWeight: '600' },
  form: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: C.inkMid, marginTop: 10 },
  input: {
    minHeight: 50, borderRadius: 12, borderWidth: 1.5, borderColor: C.line,
    paddingHorizontal: 14, fontSize: 16, color: C.ink, backgroundColor: C.white,
  },
  usernameRow: { flexDirection: 'row', alignItems: 'center' },
  at: {
    position: 'absolute', left: 14, zIndex: 1, fontSize: 16, color: C.muted, fontWeight: '600',
  },
  usernameInput: { flex: 1, paddingLeft: 32 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 22, marginTop: 2 },
  statusText: { flex: 1, fontSize: 13, color: C.muted, lineHeight: 18 },
  savedText: { fontSize: 14, fontWeight: '600', color: C.greenDark, marginTop: 4 },
});
