import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Check, ChevronLeft } from 'lucide-react-native';

import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [styles.primary, inactive && styles.primaryInactive, pressed && !inactive && styles.pressed]}
    >
      {loading ? (
        <ActivityIndicator color={colors.onPrimary} />
      ) : (
        <View style={styles.row}>
          <Text style={styles.primaryLabel}>{label}</Text>
          {icon}
        </View>
      )}
    </Pressable>
  );
}

export function TextButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={[styles.textButton, disabled && styles.textButtonDisabled]}
    >
      <Text style={styles.textButtonLabel}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  leading,
  trailing,
  ...input
}: TextInputProps & { label: string; leading?: ReactNode; trailing?: ReactNode }) {
  const { colors, styles } = useThemedStyles(createStyles);
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.inputShell}>
        {leading}
        <TextInput
          placeholderTextColor={colors.subtle}
          autoCapitalize="none"
          accessibilityLabel={label}
          style={styles.input}
          {...input}
        />
        {trailing}
      </View>
    </View>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  const { styles } = useThemedStyles(createStyles);
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" style={styles.error}>
      {message}
    </Text>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors, styles } = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      aria-checked={selected}
      onPress={onPress}
      style={[styles.chip, selected ? styles.chipSelected : styles.chipIdle]}
    >
      <View style={styles.row}>
        {selected ? <Check size={16} color={colors.onPrimary} strokeWidth={2.5} /> : null}
        <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function ProgressBar({ completed }: { completed: 1 | 2 }) {
  const { colors, styles } = useThemedStyles(createStyles);
  const segmentColors = [colors.primary, colors.secondary];
  return (
    <View style={styles.progress}>
      {segmentColors.map((segmentColor, index) => (
        <View
          key={segmentColor}
          style={[styles.progressSegment, { backgroundColor: index < completed ? segmentColor : colors.track }]}
        />
      ))}
    </View>
  );
}

export function StepHeader({ title, onBack }: { title: string; onBack: () => void }) {
  const { colors, styles } = useThemedStyles(createStyles);
  return (
    <View style={styles.stepHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={12}>
        <ChevronLeft size={24} color={colors.body} />
      </Pressable>
      <Text style={styles.stepTitle}>{title}</Text>
      <View style={styles.stepSpacer} />
    </View>
  );
}

export function PageDots({ count, active }: { count: number; active: number }) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <View style={styles.dots} accessibilityLabel={`Page ${active + 1} of ${count}`}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.dot, index === active && styles.dotActive]} />
      ))}
    </View>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 56,
    paddingHorizontal: spacing.xl,
    justifyContent: 'center',
  },
  primaryInactive: { backgroundColor: colors.primaryDisabled },
  pressed: { backgroundColor: colors.primaryPressed },
  primaryLabel: { ...type.button },
  textButton: { alignItems: 'center', paddingVertical: spacing.md },
  textButtonLabel: { fontSize: 16, fontWeight: '600', color: colors.secondary },
  textButtonDisabled: { opacity: 0.4 },
  field: { gap: spacing.sm },
  fieldLabel: { ...type.label },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
  },
  input: { flex: 1, paddingVertical: spacing.md, fontSize: 16, color: colors.ink },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center' },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderWidth: 1,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipIdle: { backgroundColor: colors.surface, borderColor: colors.border },
  chipLabel: { fontSize: 15, fontWeight: '500', color: colors.body },
  chipLabelSelected: { color: colors.onPrimary, fontWeight: '600' },
  progress: { flexDirection: 'row', gap: spacing.xs, paddingHorizontal: spacing.xl, paddingTop: spacing.md },
  progressSegment: { flex: 1, height: 6, borderRadius: radius.pill },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  stepTitle: { fontSize: 15, fontWeight: '500', color: colors.body },
  stepSpacer: { width: 24 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.dot },
  dotActive: { backgroundColor: colors.primary },
});
