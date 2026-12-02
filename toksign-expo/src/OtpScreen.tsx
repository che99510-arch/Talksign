import { Hand } from 'lucide-react-native';
/**
 * Screen 2 — OTP verification.
 * 6-box code entry, 60-second resend timer, auto-advance on each digit.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { C, SHADOW } from './theme';
import type { TextInputInstance } from 'react-native';
import { verifyOTP, requestOTP, AuthSession } from './api';

type Props = {
  phoneNumber: string;
  onVerified: (session: AuthSession) => void;
  onBack: () => void;
};

const RESEND_SECONDS = 60;
const CODE_LENGTH = 6;

export default function OtpScreen({ phoneNumber, onVerified, onBack }: Props) {
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);

  const inputs = useRef<(TextInputInstance | null)[]>(Array(CODE_LENGTH).fill(null));
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Countdown timer
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(timerRef.current!);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current!);
  }, []);

  const resetTimer = () => {
    clearInterval(timerRef.current!);
    setSecondsLeft(RESEND_SECONDS);
    timerRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) { clearInterval(timerRef.current!); return 0; }
        return s - 1;
      });
    }, 1000);
  };

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const handleDigit = (index: number, value: string) => {
    // Allow pasting a full 6-digit code into the first box
    if (value.length > 1 && index === 0) {
      const pasted = value.replace(/\D/g, '').slice(0, CODE_LENGTH).split('');
      const next = [...Array(CODE_LENGTH).fill('')];
      pasted.forEach((d, i) => { next[i] = d; });
      setDigits(next);
      const lastFilled = Math.min(pasted.length, CODE_LENGTH - 1);
      inputs.current[lastFilled]?.focus();
      if (pasted.length === CODE_LENGTH) {
        void submitCode(next.join(''));
      }
      return;
    }

    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...digits];
    next[index] = digit;
    setDigits(next);
    setError('');

    if (digit && index < CODE_LENGTH - 1) {
      inputs.current[index + 1]?.focus();
    }
    if (digit && index === CODE_LENGTH - 1) {
      void submitCode(next.join(''));
    }
  };

  const handleKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  const submitCode = async (code: string) => {
    if (code.length < CODE_LENGTH) return;
    setError('');
    setBusy(true);
    try {
      const session = await verifyOTP(phoneNumber, code);
      onVerified(session);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid code. Please try again.');
      setDigits(Array(CODE_LENGTH).fill(''));
      inputs.current[0]?.focus();
      shake();
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setError('');
    setDigits(Array(CODE_LENGTH).fill(''));
    inputs.current[0]?.focus();
    try {
      await requestOTP(phoneNumber);
      resetTimer();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not resend. Try again.');
    } finally {
      setResending(false);
    }
  };

  const maskedNumber = phoneNumber.replace(/(\+\d{2,3})\d+(\d{3})/, '$1 ••••• $2');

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
        <Pressable style={s.backBtn} onPress={onBack}>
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
        <Text style={s.headerTitle}>Enter the code</Text>
        <Text style={s.headerSub}>
          We sent a 6-digit code to{'\n'}
          <Text style={{ fontWeight: '700', color: '#fff' }}>{maskedNumber}</Text>
        </Text>
      </View>

      {/* Card */}
      <View style={s.card}>
        <Text style={s.label}>Verification code</Text>

        <Animated.View style={[s.boxRow, { transform: [{ translateX: shakeAnim }] }]}>
          {digits.map((d, i) => (
            <View
              key={i}
              style={[s.box, d !== '' && s.boxFilled, busy && s.boxBusy]}
            >
              <TextInput
                ref={(el) => { inputs.current[i] = el; }}
                style={s.boxInput}
                value={d}
                onChangeText={(v) => handleDigit(i, v)}
                onKeyPress={({ nativeEvent }) => handleKeyPress(i, nativeEvent.key)}
                keyboardType="number-pad"
                maxLength={i === 0 ? CODE_LENGTH : 1}
                autoFocus={i === 0}
                editable={!busy}
                selectTextOnFocus
                caretHidden
                textAlign="center"
              />
            </View>
          ))}
        </Animated.View>

        {busy && (
          <Text style={s.verifying}>Verifying…</Text>
        )}

        {error !== '' && (
          <Text accessibilityRole="alert" style={s.error}>{error}</Text>
        )}

        {/* Resend */}
        <View style={s.resendRow}>
          {secondsLeft > 0 ? (
            <Text style={s.resendTimer}>
              Resend code in <Text style={{ fontWeight: '700', color: C.ink }}>{secondsLeft}s</Text>
            </Text>
          ) : (
            <Pressable
              onPress={handleResend}
              disabled={resending}
              style={({ pressed }) => [pressed && { opacity: 0.7 }]}
            >
              <Text style={s.resendLink}>
                {resending ? 'Sending…' : "Didn't get it? Resend code"}
              </Text>
            </Pressable>
          )}
        </View>

        <Text style={s.note}>
          Check your messages — the code expires in 10 minutes.{'\n'}
          The OTP is printed in the backend terminal during development.
        </Text>
      </View>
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
  backBtn: { marginBottom: 14 },
  backText: { color: '#FFFFFFCC', fontSize: 14, fontWeight: '600' },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 },
  logoMini: {
    width: 44, height: 44, borderRadius: 13, backgroundColor: '#FFFFFF22',
    alignItems: 'center', justifyContent: 'center',
  },
  logoText: { fontSize: 24, fontWeight: '800', color: '#FFF', letterSpacing: -0.8 },
  logoAccent: { color: '#A8D8FF' },
  headerTitle: { fontSize: 26, fontWeight: '800', color: '#FFF', letterSpacing: -0.4 },
  headerSub: { color: '#FFFFFFBB', fontSize: 14, marginTop: 6, lineHeight: 22 },
  card: {
    flex: 1, backgroundColor: C.white, borderTopLeftRadius: 32, borderTopRightRadius: 32,
    padding: 28, paddingBottom: Platform.OS === 'ios' ? 48 : 32,
    ...SHADOW.md,
  },
  label: { fontSize: 12, fontWeight: '700', color: C.inkMid, marginBottom: 20, letterSpacing: 0.3 },
  boxRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  box: {
    flex: 1, aspectRatio: 1, maxHeight: 60,
    borderWidth: 1.5, borderColor: C.line, borderRadius: 14,
    backgroundColor: C.bgGrey, alignItems: 'center', justifyContent: 'center',
  },
  boxFilled: { borderColor: C.primary, backgroundColor: C.primaryLight },
  boxBusy: { opacity: 0.6 },
  boxInput: {
    width: '100%', height: '100%', fontSize: 22, fontWeight: '700',
    color: C.ink, textAlign: 'center',
  },
  verifying: { color: C.muted, fontSize: 13, textAlign: 'center', marginTop: 16 },
  error: { color: C.red, fontSize: 13, textAlign: 'center', marginTop: 12 },
  resendRow: { marginTop: 24, alignItems: 'center' },
  resendTimer: { color: C.muted, fontSize: 13 },
  resendLink: { color: C.primary, fontSize: 14, fontWeight: '600' },
  note: { color: C.faint, fontSize: 11.5, textAlign: 'center', marginTop: 20, lineHeight: 17 },
});
