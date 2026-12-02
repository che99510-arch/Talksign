import { Hand } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { C, SHADOW } from './theme';

export const MIN_TOUCH = 48;

export function AuthFrame({
  title,
  subtitle,
  onBack,
  children,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  children: React.ReactNode;
}) {
  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <View style={s.header}>
        <View style={s.headerCircle1} />
        <View style={s.headerCircle2} />
        {onBack && (
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Go back" style={s.backBtn}>
            <Text style={s.backText}>← Back</Text>
          </Pressable>
        )}
        <View style={s.logoRow}>
          <View style={s.logoMini}>
            <Hand size={22} color="#FFFFFF" strokeWidth={2} />
          </View>
          <Text style={s.logoText}>
            tok<Text style={s.logoAccent}>Sign</Text>
          </Text>
        </View>
        <Text style={s.headerTitle} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={s.headerSub}>{subtitle}</Text> : null}
      </View>
      <ScrollView
        style={s.cardScroll}
        contentContainerStyle={s.card}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type TextFieldProps = TextInputProps & {
  label: string;
  error?: string;
  secure?: boolean;
};

export function TextField({ label, error, secure = false, ...inputProps }: TextFieldProps) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={s.fieldWrap}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.inputRow, focused && s.inputRowFocused, !!error && s.inputRowError]}>
        <TextInput
          {...inputProps}
          accessibilityLabel={label}
          accessibilityState={{ disabled: inputProps.editable === false }}
          secureTextEntry={secure && !visible}
          placeholderTextColor={C.faint}
          style={s.input}
          onFocus={(event) => {
            setFocused(true);
            inputProps.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            inputProps.onBlur?.(event);
          }}
        />
        {secure && (
          <Pressable
            onPress={() => setVisible((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Hide password' : 'Show password'}
            hitSlop={8}
            style={s.toggle}
          >
            <Text style={s.toggleText}>{visible ? 'Hide' : 'Show'}</Text>
          </Pressable>
        )}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={s.fieldError}>{error}</Text>
      ) : null}
    </View>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <View accessibilityRole="alert" style={s.banner}>
      <Text style={s.bannerText}>{message}</Text>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  busy = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const off = busy || disabled;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      style={({ pressed }) => [s.primary, pressed && !off && { opacity: 0.88 }, off && { opacity: 0.6 }]}
    >
      {busy ? <ActivityIndicator color="#FFF" /> : <Text style={s.primaryText}>{label}</Text>}
    </Pressable>
  );
}

export function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={s.link}>
      <Text style={s.linkText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.primary },
  header: { paddingTop: 16, paddingHorizontal: 28, paddingBottom: 28, overflow: 'hidden' },
  headerCircle1: {
    position: 'absolute', width: 200, height: 200, borderRadius: 100,
    backgroundColor: '#FFFFFF15', top: -60, right: -40,
  },
  headerCircle2: {
    position: 'absolute', width: 120, height: 120, borderRadius: 60,
    backgroundColor: '#FFFFFF10', top: 20, right: 80,
  },
  backBtn: { minHeight: MIN_TOUCH, justifyContent: 'center', marginBottom: 6 },
  backText: { color: '#FFFFFFCC', fontSize: 15, fontWeight: '600' },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  logoMini: {
    width: 44, height: 44, borderRadius: 13, backgroundColor: '#FFFFFF22',
    alignItems: 'center', justifyContent: 'center',
  },
  logoText: { fontSize: 24, fontWeight: '800', color: '#FFF', letterSpacing: -0.8 },
  logoAccent: { color: '#A8D8FF' },
  headerTitle: { fontSize: 26, fontWeight: '800', color: '#FFF', letterSpacing: -0.4 },
  headerSub: { color: '#FFFFFFD9', fontSize: 14, marginTop: 6, lineHeight: 20 },
  cardScroll: { flex: 1 },
  card: {
    backgroundColor: C.white, borderTopLeftRadius: 32, borderTopRightRadius: 32,
    padding: 24, paddingBottom: Platform.OS === 'ios' ? 48 : 32, minHeight: 440,
    ...SHADOW.md,
  },
  fieldWrap: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '700', color: C.inkMid, marginBottom: 8 },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH + 4,
    borderWidth: 1.5, borderColor: C.line, borderRadius: 14, backgroundColor: C.bgGrey,
    paddingLeft: 14,
  },
  inputRowFocused: { borderColor: C.primary, backgroundColor: C.primaryLight },
  inputRowError: { borderColor: C.red },
  input: { flex: 1, fontSize: 16, color: C.ink, minHeight: MIN_TOUCH, paddingVertical: 10 },
  toggle: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  toggleText: { color: C.primary, fontWeight: '700', fontSize: 14 },
  fieldError: { color: C.red, fontSize: 13, marginTop: 6, lineHeight: 18 },
  banner: {
    backgroundColor: '#FDECEA', borderRadius: 12, padding: 14, marginBottom: 14,
    borderWidth: 1, borderColor: '#F5C2BD',
  },
  bannerText: { color: '#8A1C12', fontSize: 14, lineHeight: 20, fontWeight: '600' },
  primary: {
    backgroundColor: C.primary, borderRadius: 16, minHeight: 56,
    alignItems: 'center', justifyContent: 'center', marginTop: 8, ...SHADOW.blue,
  },
  primaryText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  link: { minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  linkText: { color: C.primary, fontSize: 15, fontWeight: '600' },
});
