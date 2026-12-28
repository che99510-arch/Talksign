import { useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  AudioLines,
  Eye,
  EyeOff,
  Hand,
  Headphones,
  Lock,
  Mail,
  Smartphone,
  User,
  type LucideIcon,
} from 'lucide-react-native';

import { errorMessage } from '../api/client';
import { ErrorText, Field, PrimaryButton } from '../components/ui';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

export type AuthMode = 'login' | 'signup';

export function AuthScreen({
  mode,
  onModeChange,
  onBack,
}: {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onBack: () => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { api, signIn } = useSession();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSignUp = mode === 'signup';
  const canSubmit = email.trim() !== '' && password !== '' && (!isSignUp || fullName.trim() !== '');

  function switchMode(next: AuthMode) {
    setError(null);
    onModeChange(next);
  }

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const payload = isSignUp
        ? await api.register({ email: email.trim(), password, full_name: fullName.trim() })
        : await api.login({ email: email.trim(), password });
      await signIn(payload);
    } catch (caught) {
      setError(errorMessage(caught));
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={12} style={styles.back}>
            <ArrowLeft size={24} color={colors.primary} />
          </Pressable>
          <Image
            source={require('../../assets/bridgetalk-logo.png')}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="BridgeSign"
          />
          <Text style={styles.tagline}>Inclusive Communication for Everyone</Text>
        </View>

        <View style={styles.segmented} accessibilityRole="tablist">
          <Segment label="Log In" selected={!isSignUp} onPress={() => switchMode('login')} />
          <Segment label="Sign Up" selected={isSignUp} onPress={() => switchMode('signup')} />
        </View>

        <View style={styles.form}>
          {isSignUp ? (
            <Field
              label="Full name"
              placeholder="Enter your full name"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              autoComplete="name"
              editable={!submitting}
              leading={<User size={20} color={colors.subtle} />}
            />
          ) : null}

          <Field
            label="Email"
            placeholder="Enter your email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            editable={!submitting}
            leading={isSignUp ? <Mail size={20} color={colors.subtle} /> : <User size={20} color={colors.subtle} />}
          />

          <Field
            label="Password"
            placeholder="Enter your password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoComplete={isSignUp ? 'new-password' : 'password'}
            editable={!submitting}
            leading={<Lock size={20} color={colors.subtle} />}
            trailing={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                onPress={() => setShowPassword(!showPassword)}
                hitSlop={8}
              >
                {showPassword ? <EyeOff size={20} color={colors.subtle} /> : <Eye size={20} color={colors.subtle} />}
              </Pressable>
            }
          />

          {isSignUp ? null : (
            <View style={styles.forgotRow}>
              <UnavailableButton label="Forgot Password?" textOnly />
            </View>
          )}

          <ErrorText message={error} />

          <PrimaryButton label="Continue" onPress={submit} disabled={!canSubmit} loading={submitting} />
        </View>

        {isSignUp ? null : (
          <>
            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerLabel}>or continue with</Text>
              <View style={styles.dividerLine} />
            </View>
            <View style={styles.socialRow}>
              <View style={styles.socialCell}>
                <UnavailableButton label="Google" />
              </View>
              <View style={styles.socialCell}>
                <UnavailableButton label="Phone SMS" icon={<Smartphone size={20} color={colors.subtle} />} />
              </View>
            </View>
          </>
        )}

        <View style={styles.footer}>
          <View style={styles.legend}>
            <LegendItem Icon={Hand} label="Sign Language" />
            <Text style={styles.legendDot}>•</Text>
            <LegendItem Icon={AudioLines} label="Non-Speaking" />
            <Text style={styles.legendDot}>•</Text>
            <LegendItem Icon={Headphones} label="Hearing" />
          </View>
          <Text style={styles.switchLine}>
            {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
            <Text
              accessibilityRole="link"
              onPress={() => switchMode(isSignUp ? 'login' : 'signup')}
              style={styles.switchLink}
            >
              {isSignUp ? 'Log In' : 'Sign Up'}
            </Text>
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Segment({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.segment, selected && styles.segmentSelected]}
    >
      <Text style={[styles.segmentLabel, selected && styles.segmentLabelSelected]}>{label}</Text>
    </Pressable>
  );
}

function UnavailableButton({ label, icon, textOnly = false }: { label: string; icon?: ReactNode; textOnly?: boolean }) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: true }}
      accessibilityHint="Not available yet"
      disabled
      style={textOnly ? styles.linkUnavailable : styles.socialButton}
    >
      <View style={styles.socialInner}>
        {icon}
        <Text style={textOnly ? styles.linkUnavailableLabel : styles.socialLabel}>{label}</Text>
      </View>
    </Pressable>
  );
}

function LegendItem({ Icon, label }: { Icon: LucideIcon; label: string }) {
  const { colors, styles } = useThemedStyles(createStyles);
  return (
    <View style={styles.legendItem}>
      <Icon size={14} color={colors.muted} />
      <Text style={styles.legendLabel}>{label}</Text>
    </View>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingVertical: spacing.lg, gap: spacing.lg },
  header: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md },
  back: { position: 'absolute', left: 0, top: spacing.md },
  logo: { width: 230, height: 54 },
  tagline: { ...type.caption },
  segmented: {
    flexDirection: 'row',
    padding: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.track,
  },
  segment: { flex: 1, alignItems: 'center', paddingVertical: spacing.md, borderRadius: radius.sm },
  segmentSelected: { backgroundColor: colors.primary },
  segmentLabel: { fontSize: 16, fontWeight: '600', color: colors.muted },
  segmentLabelSelected: { color: colors.onPrimary },
  form: { gap: spacing.lg },
  forgotRow: { alignItems: 'flex-end', marginTop: -spacing.sm },
  linkUnavailable: { paddingVertical: spacing.xs },
  linkUnavailableLabel: { fontSize: 14, fontWeight: '500', color: colors.subtle },
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerLabel: { ...type.caption, color: colors.muted },
  socialRow: { flexDirection: 'row', gap: spacing.md },
  socialCell: { flex: 1 },
  socialButton: {
    minHeight: 52,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  socialInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  socialLabel: { fontSize: 16, fontWeight: '600', color: colors.subtle },
  footer: { marginTop: 'auto', alignItems: 'center', gap: spacing.md, paddingTop: spacing.lg },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  legendLabel: { ...type.caption },
  legendDot: { ...type.caption },
  switchLine: { ...type.body, textAlign: 'center' },
  switchLink: { color: colors.secondary, fontWeight: '600' },
});
