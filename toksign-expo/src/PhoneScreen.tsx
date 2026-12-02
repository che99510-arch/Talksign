import { Check, Hand } from 'lucide-react-native';
/**
 * Screen 1 — Phone number entry.
 * Country code picker + local number field → "Send code".
 */
import React, { useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Modal,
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
import { requestOTP } from './api';

// Common country codes — extend as needed
const COUNTRIES = [
  { name: 'United Kingdom', flag: '🇬🇧', dial: '+44' },
  { name: 'United States', flag: '🇺🇸', dial: '+1' },
  { name: 'Nigeria', flag: '🇳🇬', dial: '+234' },
  { name: 'Ghana', flag: '🇬🇭', dial: '+233' },
  { name: 'Kenya', flag: '🇰🇪', dial: '+254' },
  { name: 'South Africa', flag: '🇿🇦', dial: '+27' },
  { name: 'Canada', flag: '🇨🇦', dial: '+1' },
  { name: 'Australia', flag: '🇦🇺', dial: '+61' },
  { name: 'India', flag: '🇮🇳', dial: '+91' },
  { name: 'Germany', flag: '🇩🇪', dial: '+49' },
  { name: 'France', flag: '🇫🇷', dial: '+33' },
  { name: 'Ireland', flag: '🇮🇪', dial: '+353' },
];

type Country = (typeof COUNTRIES)[number];

type Props = {
  onBack: () => void;
  onCodeSent: (phoneNumber: string) => void;
};

export default function PhoneScreen({ onBack, onCodeSent }: Props) {
  const [country, setCountry] = useState<Country>(COUNTRIES[0]);
  const [localNumber, setLocalNumber] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);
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

  const fullNumber = `${country.dial}${localNumber.replace(/^0/, '').replace(/\s/g, '')}`;

  const handleSend = async () => {
    setError('');
    const digits = localNumber.replace(/\D/g, '');
    if (digits.length < 7) {
      setError('Enter a valid phone number.');
      shake();
      return;
    }
    setBusy(true);
    try {
      await requestOTP(fullNumber);
      onCodeSent(fullNumber);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the code. Try again.');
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
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Go back" style={s.backBtn}>
          <Text style={s.backText}>← Back</Text>
        </Pressable>
        <View style={s.logoRow}>
          <View style={s.logoMini}>
            <Hand size={22} color="#FFFFFF" strokeWidth={2} />
          </View>
          <Text style={s.logoText}>
            tok<Text style={s.logoAccent}>Sign</Text>
          </Text>
        </View>
        <Text style={s.headerTitle}>Enter your phone number</Text>
        <Text style={s.headerSub}>
          We'll send a one-time code to verify it's you. No password needed.
        </Text>
      </View>

      {/* Card */}
      <ScrollView
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={[s.card, { transform: [{ translateX: shakeAnim }] }]}>

          <Text style={s.label}>Phone number</Text>

          <View style={[s.inputRow, focused && s.inputRowFocused]}>
            {/* Country picker trigger */}
            <Pressable style={s.countryBtn} onPress={() => setPickerOpen(true)}>
              <Text style={s.flag}>{country.flag}</Text>
              <Text style={s.dial}>{country.dial}</Text>
              <Text style={s.caret}>▾</Text>
            </Pressable>

            <View style={s.divider} />

            <TextInput
              style={s.numberInput}
              value={localNumber}
              onChangeText={setLocalNumber}
              placeholder="7911 123456"
              placeholderTextColor={C.faint}
              keyboardType="phone-pad"
              autoFocus
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={handleSend}
            />
          </View>

          <Text style={s.hint}>
            Include your number without the leading zero. E.g. for 07911 123456, enter 7911 123456.
          </Text>

          {error !== '' && (
            <Text accessibilityRole="alert" style={s.error}>{error}</Text>
          )}

          <Pressable
            onPress={handleSend}
            disabled={busy}
            style={({ pressed }) => [s.btn, pressed && { opacity: 0.88 }, busy && { opacity: 0.7 }]}
          >
            <Text style={s.btnText}>{busy ? 'Sending…' : 'Send code  →'}</Text>
          </Pressable>

          <Text style={s.note}>
            By continuing you agree to our Terms & Privacy Policy.
          </Text>
        </Animated.View>
      </ScrollView>

      {/* Country picker modal */}
      <Modal
        visible={pickerOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setPickerOpen(false)}
      >
        <Pressable style={s.modalOverlay} onPress={() => setPickerOpen(false)}>
          <View style={s.pickerSheet}>
            <View style={s.pickerHandle} />
            <Text style={s.pickerTitle}>Select country</Text>
            <FlatList
              data={COUNTRIES}
              keyExtractor={(item) => item.name}
              renderItem={({ item }) => (
                <Pressable
                  style={({ pressed }) => [s.countryRow, pressed && { backgroundColor: C.bgGrey }]}
                  onPress={() => {
                    setCountry(item);
                    setPickerOpen(false);
                  }}
                >
                  <Text style={s.countryFlag}>{item.flag}</Text>
                  <Text style={s.countryName}>{item.name}</Text>
                  <Text style={s.countryDial}>{item.dial}</Text>
                  {item.dial === country.dial && item.name === country.name && (
                    <Check size={18} color={C.primary} strokeWidth={2.4} />
                  )}
                </Pressable>
              )}
            />
          </View>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.primary },
  header: { paddingTop: 16, paddingHorizontal: 28, paddingBottom: 32, overflow: 'hidden' },
  backBtn: { minHeight: 48, justifyContent: 'center', marginBottom: 6 },
  backText: { color: '#FFFFFFCC', fontSize: 15, fontWeight: '600' },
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
    padding: 24, paddingBottom: Platform.OS === 'ios' ? 48 : 32, minHeight: 420,
    ...SHADOW.md,
  },
  label: { fontSize: 12, fontWeight: '700', color: C.inkMid, marginBottom: 8, letterSpacing: 0.3 },
  inputRow: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1.5, borderColor: C.line, borderRadius: 14,
    backgroundColor: C.bgGrey, height: 56, overflow: 'hidden',
  },
  inputRowFocused: { borderColor: C.primary, backgroundColor: C.primaryLight },
  countryBtn: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 4,
  },
  flag: { fontSize: 20 },
  dial: { fontSize: 15, fontWeight: '600', color: C.ink },
  caret: { fontSize: 11, color: C.muted, marginLeft: 2 },
  divider: { width: 1, height: 32, backgroundColor: C.line, marginHorizontal: 4 },
  numberInput: { flex: 1, fontSize: 16, color: C.ink, paddingHorizontal: 10, height: '100%' },
  hint: { color: C.muted, fontSize: 12, lineHeight: 17, marginTop: 8 },
  error: { color: C.red, fontSize: 13, marginTop: 10, textAlign: 'center' },
  btn: {
    backgroundColor: C.primary, borderRadius: 16, height: 56,
    alignItems: 'center', justifyContent: 'center', marginTop: 24,
    ...SHADOW.blue,
  },
  btnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  note: { color: C.faint, fontSize: 11.5, textAlign: 'center', marginTop: 16, lineHeight: 17 },
  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  pickerSheet: {
    backgroundColor: C.white, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingTop: 12, paddingBottom: 32, maxHeight: '75%',
  },
  pickerHandle: {
    width: 40, height: 4, borderRadius: 2, backgroundColor: C.line,
    alignSelf: 'center', marginBottom: 12,
  },
  pickerTitle: {
    fontSize: 16, fontWeight: '700', color: C.ink, textAlign: 'center', marginBottom: 8,
  },
  countryRow: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14,
  },
  countryFlag: { fontSize: 22, marginRight: 12 },
  countryName: { flex: 1, fontSize: 15, color: C.ink },
  countryDial: { fontSize: 14, color: C.muted, marginRight: 8 },
});
