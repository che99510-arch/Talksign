import React, { useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  KeyboardTypeOptions,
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
import { AuthMode } from './types';
import { loginAccount, registerAccount, AuthSession } from './api';

type Props = { onAuth: (session: AuthSession) => Promise<void> };

export default function AuthScreen({ onAuth }: Props) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState('');
  const [error, setError] = useState('');

  const shakeAnim = useRef(new Animated.Value(0)).current;

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const handleSubmit = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      shake();
      return;
    }
    if (mode === 'signup' && (!name.trim() || !phone.trim())) {
      setError('Enter your full name and phone number to create an account.');
      shake();
      return;
    }

    setBusy(true);
    try {
      const session =
        mode === 'signup'
          ? await registerAccount({
              fullName: name.trim(),
              phoneNumber: phone.trim(),
              email: email.trim(),
              password,
            })
          : await loginAccount(email.trim(), password);
      await onAuth(session);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Sign-in failed. Please try again.',
      );
      shake();
    } finally {
      setBusy(false);
    }
  };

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
            <Text style={{ fontSize: 22 }}>✋</Text>
          </View>
          <Text style={s.logoText}>
            tok<Text style={s.logoAccent}>Sign</Text>
          </Text>
        </View>
        <Text style={s.headerTitle}>
          {mode === 'signin' ? 'Welcome back 👋' : 'Create account'}
        </Text>
        <Text style={s.headerSub}>
          {mode === 'signin'
            ? 'Sign in to continue your conversations'
            : 'Join TokSign and start communicating'}
        </Text>
      </View>

      {/* Card */}
      <ScrollView
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={[s.card, { transform: [{ translateX: shakeAnim }] }]}>

          {/* Mode tabs */}
          <View style={s.modeTabs}>
            <Pressable
              onPress={() => { setMode('signin'); setError(''); }}
              style={[s.modeTab, mode === 'signin' && s.modeTabActive]}
            >
              <Text style={[s.modeTabText, mode === 'signin' && s.modeTabTextActive]}>
                Sign In
              </Text>
            </Pressable>
            <Pressable
              onPress={() => { setMode('signup'); setError(''); }}
              style={[s.modeTab, mode === 'signup' && s.modeTabActive]}
            >
              <Text style={[s.modeTabText, mode === 'signup' && s.modeTabTextActive]}>
                Sign Up
              </Text>
            </Pressable>
          </View>

          {/* Fields */}
          {mode === 'signup' && (
            <Field
              label="Full Name"
              value={name}
              onChange={setName}
              placeholder="Your full name"
              focused={focused === 'name'}
              onFocus={() => setFocused('name')}
              onBlur={() => setFocused('')}
            />
          )}

          {mode === 'signup' && (
            <Field
              label="Phone Number"
              value={phone}
              onChange={setPhone}
              placeholder="+1 415 555 0132"
              keyboard="phone-pad"
              focused={focused === 'phone'}
              onFocus={() => setFocused('phone')}
              onBlur={() => setFocused('')}
            />
          )}

          <Field
            label="Email Address"
            value={email}
            onChange={setEmail}
            placeholder="you@example.com"
            keyboard="email-address"
            focused={focused === 'email'}
            onFocus={() => setFocused('email')}
            onBlur={() => setFocused('')}
          />
          <View style={s.fieldWrap}>
            <Text style={s.fieldLabel}>Password</Text>
            <View style={[s.fieldBox, focused === 'pass' && s.fieldBoxFocused]}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter your password'}
                placeholderTextColor={C.faint}
                secureTextEntry={!showPass}
                style={s.fieldInput}
                onFocus={() => setFocused('pass')}
                onBlur={() => setFocused('')}
                autoCapitalize="none"
              />
              <Pressable onPress={() => setShowPass(!showPass)} style={s.eyeBtn}>
                <Text style={s.eyeText}>{showPass ? '🙈' : '👁️'}</Text>
              </Pressable>
            </View>
            {mode === 'signup' && (
              <Text style={s.authNote}>
                Use at least 8 characters. Avoid common passwords, all-numeric passwords, and passwords similar to your email.
              </Text>
            )}
          </View>

          {error !== '' && (
            <Text accessibilityRole="alert" style={s.errorMessage}>{error}</Text>
          )}

          {/* Submit */}
          <Pressable
            onPress={handleSubmit}
            disabled={busy}
            style={({ pressed }) => [s.submitBtn, pressed && { opacity: 0.88 }, busy && { opacity: 0.7 }]}
          >
            <Text style={s.submitText}>
              {busy
                ? 'Connecting…'
                : mode === 'signin'
                ? 'Sign In'
                : 'Create Account'}
            </Text>
          </Pressable>

          <Text style={s.authNote}>
            {mode === 'signup'
              ? 'Your phone number is saved to your account. Sign in with email and password.'
              : 'Sign in with the email address and password you registered with.'}
          </Text>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label, value, onChange, placeholder, keyboard, focused, onFocus, onBlur,
}: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder: string; keyboard?: KeyboardTypeOptions; focused: boolean;
  onFocus: () => void; onBlur: () => void;
}) {
  return (
    <View style={s.fieldWrap}>
      <Text style={s.fieldLabel}>{label}</Text>
      <View style={[s.fieldBox, focused && s.fieldBoxFocused]}>
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={C.faint}
          keyboardType={keyboard}
          style={s.fieldInput}
          onFocus={onFocus}
          onBlur={onBlur}
          autoCapitalize="none"
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.primary },
  header: {
    paddingTop: 16,
    paddingHorizontal: 28,
    paddingBottom: 32,
    overflow: 'hidden',
  },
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
    width: 44, height: 44, borderRadius: 13,
    backgroundColor: '#FFFFFF22', alignItems: 'center', justifyContent: 'center',
  },
  logoText: { fontSize: 24, fontWeight: '800', color: '#FFF', letterSpacing: -0.8 },
  logoAccent: { color: '#A8D8FF' },
  headerTitle: { fontSize: 28, fontWeight: '800', color: '#FFF', letterSpacing: -0.6 },
  headerSub: { color: '#FFFFFFBB', fontSize: 14, marginTop: 6, lineHeight: 20 },
  scroll: { flexGrow: 1 },
  card: {
    backgroundColor: C.white,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 24,
    paddingBottom: Platform.OS === 'ios' ? 48 : 32,
    minHeight: 500,
    ...SHADOW.md,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: C.bgGrey,
    borderRadius: 14,
    padding: 4,
    marginBottom: 20,
  },
  modeTab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 11 },
  modeTabActive: { backgroundColor: C.white, ...SHADOW.sm },
  modeTabText: { fontSize: 14, fontWeight: '600', color: C.muted },
  modeTabTextActive: { color: C.primary, fontWeight: '700' },
  fieldWrap: { marginBottom: 16 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: C.inkMid, marginBottom: 7, letterSpacing: 0.3 },
  fieldBox: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1.5, borderColor: C.line, borderRadius: 14,
    backgroundColor: C.bgGrey, paddingHorizontal: 14, height: 52,
  },
  fieldBoxFocused: { borderColor: C.primary, backgroundColor: C.primaryLight },
  fieldInput: { flex: 1, fontSize: 15, color: C.ink },
  eyeBtn: { padding: 4 },
  eyeText: { fontSize: 18 },
  submitBtn: {
    backgroundColor: C.primary, borderRadius: 16, height: 56,
    alignItems: 'center', justifyContent: 'center', marginTop: 4,
    ...SHADOW.blue,
  },
  submitText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  errorMessage: {
    color: C.red,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
    textAlign: 'center',
  },
  authNote: {
    color: C.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 16,
    textAlign: 'center',
  },
});
