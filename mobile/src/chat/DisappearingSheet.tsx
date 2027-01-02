import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';

import { errorMessage } from '../api/client';
import { ErrorText, TextButton } from '../components/ui';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { DISAPPEARING_OPTIONS } from './disappearing';

type Props = {
  visible: boolean;
  current: number | null;
  canChange: boolean;
  onPick: (seconds: number | null) => Promise<void>;
  onClose: () => void;
};

export function DisappearingSheet({ visible, current, canChange, onPick, onClose }: Props) {
  const { colors, styles } = useThemedStyles(createStyles);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(seconds: number | null) {
    setSaving(true);
    setError(null);
    try {
      await onPick(seconds);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close" onPress={onClose} />
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <Text style={styles.title}>Disappearing messages</Text>
          <Text style={styles.body}>
            New messages disappear for everyone after the time you choose. Messages sent before this is turned on stay.
          </Text>
          {canChange ? null : <Text style={styles.body}>Only group admins can change this.</Text>}
          {DISAPPEARING_OPTIONS.map((option) => {
            const selected = option.seconds === current;
            return (
              <Pressable
                key={option.label}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                accessibilityState={{ checked: selected, disabled: !canChange || saving }}
                disabled={!canChange || saving}
                onPress={() => void pick(option.seconds)}
                style={styles.option}
              >
                <Text style={styles.optionLabel}>{option.label}</Text>
                {selected ? <Check size={20} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
          <ErrorText message={error} />
          <TextButton label="Close" onPress={onClose} disabled={saving} />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: { ...type.label, textAlign: 'center' },
  body: { ...type.caption, color: colors.muted },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: spacing.sm,
  },
  optionLabel: { ...type.body, color: colors.ink },
});
