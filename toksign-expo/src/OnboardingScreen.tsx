import { Hand, MessageSquare, Mic, type LucideIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AuthFrame, ErrorBanner, MIN_TOUCH, PrimaryButton } from './authUi';
import { useAuth } from './AuthContext';
import { C, SHADOW } from './theme';
import type { CommMode, PreferredLanguage, SignSystem, User } from './types';

const MODE_OPTIONS: { id: CommMode; icon: LucideIcon; title: string; detail: string }[] = [
  {
    id: 'deaf',
    icon: Hand,
    title: 'Deaf / sign language user',
    detail: 'Sign-to-text camera, text-to-sign clips, and live captions on calls.',
  },
  {
    id: 'non_speaking',
    icon: MessageSquare,
    title: 'Non-speaking user (AAC)',
    detail: 'Quick-phrase soundboard and text-to-speech in chats and calls.',
  },
  {
    id: 'hearing',
    icon: Mic,
    title: 'Hearing & speaking',
    detail: 'Voice and text, with sign and AAC interpretation when talking with Deaf or non-speaking contacts.',
  },
];

const LANGUAGE_OPTIONS: { id: PreferredLanguage; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
];

const SIGN_OPTIONS: { id: SignSystem; label: string }[] = [{ id: 'csl_asl', label: 'CSL / ASL' }];

export default function OnboardingScreen({ user }: { user: User }) {
  const { saveProfile } = useAuth();
  const [commMode, setCommMode] = useState<CommMode | null>(user.comm_mode);
  const [language, setLanguage] = useState<PreferredLanguage>(user.preferred_language);
  const [signSystem, setSignSystem] = useState<SignSystem>(user.sign_system);
  const [banner, setBanner] = useState('');
  const [busy, setBusy] = useState(false);

  const finish = async () => {
    if (!commMode) return;
    setBanner('');
    setBusy(true);
    try {
      await saveProfile({
        comm_mode: commMode,
        preferred_language: language,
        sign_system: signSystem,
        onboarding_completed: true,
      });
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Could not save your choices. Try again.');
      setBusy(false);
    }
  };

  return (
    <AuthFrame
      title="How do you communicate?"
      subtitle="This sets up Chats and Calls for you. You can change it any time in Profile & Accessibility."
    >
      <ErrorBanner message={banner} />

      <Text style={s.sectionLabel}>Primary communication</Text>
      {MODE_OPTIONS.map((option) => {
        const selected = commMode === option.id;
        return (
          <Pressable
            key={option.id}
            onPress={() => setCommMode(option.id)}
            accessibilityRole="radio"
            accessibilityLabel={`${option.title}. ${option.detail}`}
            accessibilityState={{ checked: selected, disabled: busy }}
            disabled={busy}
            style={[s.modeCard, selected && s.modeCardSelected]}
          >
            <View style={s.modeIcon}><option.icon size={24} color={C.primary} strokeWidth={1.9} /></View>
            <View style={s.modeText}>
              <Text style={[s.modeTitle, selected && s.modeTitleSelected]}>{option.title}</Text>
              <Text style={s.modeDetail}>{option.detail}</Text>
            </View>
            <View style={[s.radio, selected && s.radioSelected]} />
          </Pressable>
        );
      })}

      <Text style={[s.sectionLabel, s.sectionSpacing]}>Caption and app language</Text>
      <View style={s.segmentRow}>
        {LANGUAGE_OPTIONS.map((option) => {
          const selected = language === option.id;
          return (
            <Pressable
              key={option.id}
              onPress={() => setLanguage(option.id)}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected, disabled: busy }}
              disabled={busy}
              style={[s.segment, selected && s.segmentSelected]}
            >
              <Text style={[s.segmentText, selected && s.segmentTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[s.sectionLabel, s.sectionSpacing]}>Sign vocabulary</Text>
      <View style={s.segmentRow}>
        {SIGN_OPTIONS.map((option) => {
          const selected = signSystem === option.id;
          return (
            <Pressable
              key={option.id}
              onPress={() => setSignSystem(option.id)}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected, disabled: busy }}
              disabled={busy}
              style={[s.segment, selected && s.segmentSelected]}
            >
              <Text style={[s.segmentText, selected && s.segmentTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <PrimaryButton
        label="Continue to Chats"
        onPress={finish}
        busy={busy}
        disabled={!commMode}
      />
      {!commMode && (
        <Text style={s.hint}>Choose how you communicate to continue.</Text>
      )}
    </AuthFrame>
  );
}

const s = StyleSheet.create({
  sectionLabel: { fontSize: 13, fontWeight: '700', color: C.inkMid, marginBottom: 10 },
  sectionSpacing: { marginTop: 22 },
  modeCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 88,
    borderWidth: 2, borderColor: C.line, borderRadius: 18, padding: 16,
    backgroundColor: C.white, marginBottom: 12, ...SHADOW.sm,
  },
  modeCardSelected: { borderColor: C.primary, backgroundColor: C.primaryLight },
  modeIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: C.primaryLight, alignItems: 'center', justifyContent: 'center' },
  modeText: { flex: 1 },
  modeTitle: { fontSize: 16, fontWeight: '700', color: C.ink },
  modeTitleSelected: { color: C.primaryDark },
  modeDetail: { fontSize: 13, color: C.muted, marginTop: 4, lineHeight: 18 },
  radio: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.faint,
  },
  radioSelected: { borderColor: C.primary, backgroundColor: C.primary },
  segmentRow: { flexDirection: 'row', gap: 10 },
  segment: {
    flex: 1, minHeight: MIN_TOUCH + 4, borderRadius: 14, borderWidth: 2, borderColor: C.line,
    alignItems: 'center', justifyContent: 'center', backgroundColor: C.white,
  },
  segmentSelected: { borderColor: C.primary, backgroundColor: C.primaryLight },
  segmentText: { fontSize: 15, fontWeight: '600', color: C.inkMid },
  segmentTextSelected: { color: C.primaryDark, fontWeight: '700' },
  hint: { color: C.muted, fontSize: 13, textAlign: 'center', marginTop: 12 },
});
