import { Camera, Hand } from 'lucide-react-native';
/**
 * Screen 3 — Profile setup (new users only).
 * Name field + profile photo (camera or gallery). Skipped for returning users.
 */
import React, { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { C, SHADOW } from './theme';
import { setupProfile } from './api';

type Props = {
  accessToken: string;
  phoneNumber: string;
  onDone: (name: string, photoUrl: string) => void;
};

export default function ProfileSetupScreen({ accessToken, phoneNumber, onDone }: Props) {
  const [name, setName] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Photo picker — uses expo-image-picker when available; falls back to alert in Expo Go
  const pickPhoto = () => {
    Alert.alert(
      'Profile photo',
      'Choose a source',
      [
        { text: 'Camera', onPress: () => pickWithExpo('camera') },
        { text: 'Photo library', onPress: () => pickWithExpo('library') },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  };

  const pickWithExpo = async (source: 'camera' | 'library') => {
    // expo-image-picker is not in the current package.json.
    // Replace this stub with the real call once you add it:
    //
    //   import * as ImagePicker from 'expo-image-picker';
    //   const result = source === 'camera'
    //     ? await ImagePicker.launchCameraAsync({ base64: true, quality: 0.7 })
    //     : await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.7 });
    //   if (!result.canceled && result.assets[0].base64) {
    //     setPhotoUri(`data:image/jpeg;base64,${result.assets[0].base64}`);
    //   }
    //
    Alert.alert(
      'Coming soon',
      'Add expo-image-picker to your project to enable photo uploads:\n\nnpx expo install expo-image-picker',
    );
  };

  const handleDone = async () => {
    setError('');
    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    setBusy(true);
    try {
      const result = await setupProfile(accessToken, name.trim(), photoUri ?? '');
      onDone(result.name, result.photoUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your profile. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const initials = name.trim()
    ? name.trim().split(/\s+/).map((w) => w[0].toUpperCase()).slice(0, 2).join('')
    : '?';

  return (
    <KeyboardAvoidingView
      style={s.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" />

      {/* Header */}
      <View style={s.header}>
        <View style={s.headerCircle1} />
        <View style={s.headerCircle2} />
        <View style={s.logoRow}>
          <View style={s.logoMini}>
            <Hand size={22} color="#FFFFFF" strokeWidth={2} />
          </View>
          <Text style={s.logoText}>
            tok<Text style={s.logoAccent}>Sign</Text>
          </Text>
        </View>
        <Text style={s.headerTitle}>Set up your profile</Text>
        <Text style={s.headerSub}>
          Just your name and an optional photo — takes 10 seconds.
        </Text>
      </View>

      {/* Card */}
      <ScrollView
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={s.card}>

          {/* Avatar picker */}
          <Pressable style={s.avatarWrap} onPress={pickPhoto}>
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={s.avatarImg} />
            ) : (
              <View style={s.avatarPlaceholder}>
                <Text style={s.avatarInitials}>{initials}</Text>
              </View>
            )}
            <View style={s.cameraIcon}>
              <Camera size={16} color={C.primary} strokeWidth={2} />
            </View>
          </Pressable>

          <Text style={s.avatarHint}>Tap to add a photo</Text>

          {/* Name */}
          <Text style={s.label}>Your name</Text>
          <View style={[s.fieldBox, focused && s.fieldBoxFocused]}>
            <TextInput
              style={s.fieldInput}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Ada Lovelace"
              placeholderTextColor={C.faint}
              autoCapitalize="words"
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleDone}
            />
          </View>

          <Text style={s.hint}>
            This is how you appear to other TokSign users. You can change it later.
          </Text>

          {error !== '' && (
            <Text accessibilityRole="alert" style={s.error}>{error}</Text>
          )}

          <Pressable
            onPress={handleDone}
            disabled={busy}
            style={({ pressed }) => [s.btn, pressed && { opacity: 0.88 }, busy && { opacity: 0.7 }]}
          >
            <Text style={s.btnText}>{busy ? 'Saving…' : "Let's go"}</Text>
          </Pressable>

          <Pressable onPress={() => onDone('', '')} style={s.skipBtn}>
            <Text style={s.skipText}>Skip for now</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.primary },
  header: { paddingTop: 16, paddingHorizontal: 28, paddingBottom: 32, overflow: 'hidden' },
  headerCircle1: {
    position: 'absolute', width: 200, height: 200, borderRadius: 100,
    backgroundColor: '#FFFFFF15', top: -60, right: -40,
  },
  headerCircle2: {
    position: 'absolute', width: 120, height: 120, borderRadius: 60,
    backgroundColor: '#FFFFFF10', top: 20, right: 80,
  },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 },
  logoMini: {
    width: 44, height: 44, borderRadius: 13, backgroundColor: '#FFFFFF22',
    alignItems: 'center', justifyContent: 'center',
  },
  logoText: { fontSize: 24, fontWeight: '800', color: '#FFF', letterSpacing: -0.8 },
  logoAccent: { color: '#A8D8FF' },
  headerTitle: { fontSize: 26, fontWeight: '800', color: '#FFF', letterSpacing: -0.4 },
  headerSub: { color: '#FFFFFFBB', fontSize: 14, marginTop: 6, lineHeight: 20 },
  scroll: { flexGrow: 1 },
  card: {
    backgroundColor: C.white, borderTopLeftRadius: 32, borderTopRightRadius: 32,
    padding: 28, paddingBottom: Platform.OS === 'ios' ? 48 : 32, alignItems: 'center',
    minHeight: 460,
    ...SHADOW.md,
  },
  avatarWrap: { marginBottom: 4, position: 'relative' },
  avatarImg: { width: 90, height: 90, borderRadius: 45 },
  avatarPlaceholder: {
    width: 90, height: 90, borderRadius: 45,
    backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center',
    ...SHADOW.blue,
  },
  avatarInitials: { color: '#fff', fontSize: 30, fontWeight: '700' },
  cameraIcon: {
    position: 'absolute', bottom: 0, right: 0,
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: C.white, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: C.line,
  },
  avatarHint: { color: C.muted, fontSize: 12, marginBottom: 24 },
  label: {
    fontSize: 12, fontWeight: '700', color: C.inkMid,
    marginBottom: 8, letterSpacing: 0.3, alignSelf: 'flex-start', width: '100%',
  },
  fieldBox: {
    width: '100%', borderWidth: 1.5, borderColor: C.line, borderRadius: 14,
    backgroundColor: C.bgGrey, paddingHorizontal: 14, height: 52,
    justifyContent: 'center',
  },
  fieldBoxFocused: { borderColor: C.primary, backgroundColor: C.primaryLight },
  fieldInput: { fontSize: 15, color: C.ink },
  hint: { color: C.muted, fontSize: 12, lineHeight: 17, marginTop: 8, alignSelf: 'flex-start' },
  error: { color: C.red, fontSize: 13, marginTop: 10, textAlign: 'center' },
  btn: {
    backgroundColor: C.primary, borderRadius: 16, height: 56, width: '100%',
    alignItems: 'center', justifyContent: 'center', marginTop: 24,
    ...SHADOW.blue,
  },
  btnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  skipBtn: { marginTop: 14 },
  skipText: { color: C.muted, fontSize: 13 },
});
