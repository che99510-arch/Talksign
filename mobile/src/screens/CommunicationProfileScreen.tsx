import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowRight, AudioLines, Check, Hand, Headphones, type LucideIcon } from 'lucide-react-native';

import { errorMessage } from '../api/client';
import type { CommMode, PreferredLanguage, SignSystem } from '../api/types';
import { Chip, ErrorText, PrimaryButton, ProgressBar, StepHeader, TextButton } from '../components/ui';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

const MODES: { value: CommMode; title: string; description: string; Icon: LucideIcon; tint: 'primary' | 'secondary' }[] = [
  {
    value: 'deaf',
    title: 'Deaf / Sign Language',
    description: 'Prioritizes camera sign-to-text, video sign clips, and live captions.',
    Icon: Hand,
    tint: 'primary',
  },
  {
    value: 'non_speaking',
    title: 'Non-Speaking (AAC)',
    description: 'Prioritizes quick-phrase soundboard and text-to-speech voice output.',
    Icon: AudioLines,
    tint: 'secondary',
  },
  {
    value: 'hearing',
    title: 'Hearing & Speaking',
    description: 'Standard voice and text with sign interpretation and caption overlays.',
    Icon: Headphones,
    tint: 'primary',
  },
];

const LANGUAGES: { value: PreferredLanguage; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'fr', label: 'French' },
];

const SIGN_SYSTEMS: { value: SignSystem; label: string }[] = [
  { value: 'csl_asl', label: 'CSL / ASL' },
  { value: 'lsf', label: 'LSF' },
];

export function CommunicationProfileScreen() {
  const { colors, type, styles } = useThemedStyles(createStyles);
  const { signOut, updateProfile } = useSession();
  const [commMode, setCommMode] = useState<CommMode | null>(null);
  const [language, setLanguage] = useState<PreferredLanguage>('en');
  const [signSystem, setSignSystem] = useState<SignSystem>('csl_asl');
  const [submitting, setSubmitting] = useState(false);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function leave() {
    setSubmitting(true);
    setError(null);
    try {
      await signOut();
    } catch (caught) {
      setError(errorMessage(caught));
      setSubmitting(false);
      setConfirmingSignOut(false);
    }
  }

  async function finish() {
    if (!commMode) return;
    setSubmitting(true);
    setError(null);
    try {
      await updateProfile({
        comm_mode: commMode,
        preferred_language: language,
        sign_system: signSystem,
        onboarding_completed: true,
      });
    } catch (caught) {
      setError(errorMessage(caught));
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ProgressBar completed={2} />
      <StepHeader title="Step 2 of 2: Communication Profile" onBack={() => setConfirmingSignOut(true)} />
      <ScrollView contentContainerStyle={styles.content}>
        {confirmingSignOut ? (
          <View style={styles.confirm} accessibilityRole="alert">
            <Text style={styles.confirmTitle}>Sign out of BridgeSign?</Text>
            <Text style={styles.confirmBody}>
              Your account is kept. Log in again to finish setting up your communication profile.
            </Text>
            <PrimaryButton label="Keep setting up" onPress={() => setConfirmingSignOut(false)} disabled={submitting} />
            <TextButton label="Sign out" onPress={leave} />
          </View>
        ) : null}
        <Text style={type.display}>How do you communicate?</Text>
        <Text style={styles.subtitle}>
          Choose your primary communication mode to tailor your chats, calls, and sign library.
        </Text>

        <View style={styles.modes} accessibilityRole="radiogroup">
          {MODES.map(({ value, title, description, Icon, tint: tintKey }) => {
            const tint = colors[tintKey];
            const selected = commMode === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={title}
                accessibilityState={{ selected }}
                onPress={() => setCommMode(value)}
                style={[styles.modeCard, selected && styles.modeCardSelected]}
              >
                <View style={[styles.modeIcon, { backgroundColor: `${tint}1A` }]}>
                  <Icon size={28} color={tint} />
                </View>
                <View style={styles.modeText}>
                  <Text style={styles.modeTitle}>{title}</Text>
                  <Text style={styles.modeDescription}>{description}</Text>
                </View>
                {selected ? (
                  <View style={styles.modeCheck}>
                    <Check size={14} color={colors.onPrimary} strokeWidth={3} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Preferences</Text>

        <View style={styles.preference}>
          <Text style={styles.preferenceLabel}>Preferred language</Text>
          <View style={styles.chipRow}>
            {LANGUAGES.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={language === option.value}
                onPress={() => setLanguage(option.value)}
              />
            ))}
          </View>
        </View>

        <View style={styles.preference}>
          <Text style={styles.preferenceLabel}>Sign system</Text>
          <View style={styles.chipRow}>
            {SIGN_SYSTEMS.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={signSystem === option.value}
                onPress={() => setSignSystem(option.value)}
              />
            ))}
          </View>
        </View>

        <ErrorText message={error} />

        <PrimaryButton
          label="Finish Setup"
          onPress={finish}
          disabled={commMode === null}
          loading={submitting}
          icon={<ArrowRight size={20} color={colors.onPrimary} />}
        />
        <Text style={styles.footnote}>You can change these preferences anytime in Settings.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.xl, gap: spacing.lg },
  subtitle: { ...type.body },
  confirm: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primaryDisabled,
    backgroundColor: colors.selectedSurface,
  },
  confirmTitle: { ...type.title },
  confirmBody: { ...type.caption, lineHeight: 18 },
  modes: { gap: spacing.md },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeCardSelected: { borderColor: colors.primary, backgroundColor: colors.selectedSurface },
  modeIcon: { width: 56, height: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  modeText: { flex: 1, gap: spacing.xs },
  modeTitle: { ...type.title, fontSize: 17 },
  modeDescription: { ...type.caption, lineHeight: 18 },
  modeCheck: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  preference: { gap: spacing.sm },
  preferenceLabel: { ...type.caption },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  footnote: { ...type.caption, textAlign: 'center' },
});
