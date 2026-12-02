import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Hand, PlayCircle } from 'lucide-react-native';
import { C, SHADOW } from './theme';
import TourOverlay from './TourOverlay';

type Props = { onGetStarted: () => void; onLogin: () => void };

export default function WelcomeScreen({ onGetStarted, onLogin }: Props) {
  const { width } = useWindowDimensions();
  const isSmall = width < 360;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const scaleAnim = useRef(new Animated.Value(0.85)).current;
  const [tourOpen, setTourOpen] = useState(false);

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(scaleAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
      Animated.timing(slideAnim, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={s.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar style="light" />

      {/* Decorative circles */}
      <View style={[s.circle1, { width: width * 1.1, height: width * 1.1, borderRadius: width * 0.55, top: -width * 0.55, left: -width * 0.05 }]} />
      <View style={[s.circle2, isSmall && { width: 160, height: 160, borderRadius: 80 }]} />

      {/* Top section — logo */}
      <Animated.View style={[s.topSection, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
        <View style={s.logoBox}>
          <Hand size={40} color="#FFFFFF" strokeWidth={1.8} />
        </View>
        <Text style={s.appName}>
          tok<Text style={s.appNameAccent}>Sign</Text>
        </Text>
        <Text style={s.tagline}>Bridging every conversation</Text>
      </Animated.View>

      {/* Pills */}
      <Animated.View style={[s.pillsRow, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
        {['BSL Signs', 'Live Captions', 'Sign Camera', 'Interpreter'].map((f) => (
          <View key={f} style={s.pill}>
            <Text style={s.pillText}>{f}</Text>
          </View>
        ))}
      </Animated.View>

      {/* Bottom card */}
      <Animated.View style={[s.bottomCard, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
        <Text style={s.headline}>Communication{'\n'}without barriers</Text>
        <Text style={s.sub}>
          TokSign connects Deaf and hearing people through real-time sign language support.
        </Text>
        <Pressable
          onPress={onGetStarted}
          accessibilityRole="button"
          accessibilityLabel="Get Started"
          style={({ pressed }) => [s.btn, pressed && { opacity: 0.88 }]}
        >
          <Text style={s.btnText}>Get Started  →</Text>
        </Pressable>
        <Pressable
          onPress={onLogin}
          accessibilityRole="button"
          accessibilityLabel="I already have an account"
          style={({ pressed }) => [s.secondaryBtn, pressed && { opacity: 0.7 }]}
        >
          <Text style={s.secondaryBtnText}>I already have an account</Text>
        </Pressable>
        <Pressable
          onPress={() => setTourOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Play tour"
          style={({ pressed }) => [s.tourBtn, pressed && { opacity: 0.7 }]}
        >
          <PlayCircle size={20} color={C.primary} strokeWidth={2} />
          <Text style={s.tourBtnText}>Play Tour</Text>
        </Pressable>
        <Text style={s.terms}>
          By continuing you agree to our{' '}
          <Text style={s.termsLink}>Terms & Privacy Policy</Text>
        </Text>
      </Animated.View>
      <TourOverlay visible={tourOpen} appName="TokSign" onClose={() => setTourOpen(false)} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.primary,
  },
  scrollContent: {
    minHeight: '100%',
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: 0,
  },
  circle1: {
    position: 'absolute',
    backgroundColor: C.primaryDark,
    opacity: 0.5,
  },
  circle2: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: '#FFFFFF14',
    top: 80,
    right: -50,
  },
  topSection: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  logoBox: {
    width: 88,
    height: 88,
    borderRadius: 26,
    backgroundColor: '#FFFFFF22',
    borderWidth: 2,
    borderColor: '#FFFFFF44',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    ...SHADOW.blue,
  },
  appName: {
    fontSize: 40,
    fontWeight: '800',
    color: '#FFF',
    letterSpacing: -1.5,
  },
  appNameAccent: { color: '#A8D8FF' },
  tagline: {
    color: '#FFFFFFBB',
    fontSize: 15,
    marginTop: 6,
    letterSpacing: 0.3,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 28,
    paddingHorizontal: 24,
  },
  pill: {
    backgroundColor: '#FFFFFF22',
    borderWidth: 1,
    borderColor: '#FFFFFF33',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  pillText: { color: '#FFFFFFEE', fontSize: 12, fontWeight: '600' },
  bottomCard: {
    width: '100%',
    marginTop: 'auto',
    backgroundColor: C.white,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    paddingHorizontal: 28,
    paddingTop: 28,
    paddingBottom: 40,
    ...SHADOW.md,
  },
  headline: {
    fontSize: 26,
    fontWeight: '800',
    color: C.ink,
    lineHeight: 34,
    letterSpacing: -0.8,
  },
  sub: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 24,
  },
  btn: {
    backgroundColor: C.primary,
    borderRadius: 16,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.blue,
  },
  btnText: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  secondaryBtn: {
    borderRadius: 16,
    minHeight: 52,
    marginTop: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: C.primary,
    backgroundColor: C.white,
  },
  secondaryBtnText: { color: C.primary, fontSize: 16, fontWeight: '700' },
  terms: {
    color: C.faint,
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 16,
    lineHeight: 17,
  },
  tourBtn: {
    minHeight: 48,
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  tourBtnText: { color: C.primary, fontSize: 15, fontWeight: '700' },
  termsLink: { color: C.primary, fontWeight: '600' },
});
