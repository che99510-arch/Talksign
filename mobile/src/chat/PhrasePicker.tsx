import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';

import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

type Props = {
  visible: boolean;
  phrases: string[];
  sending: boolean;
  onPick: (phrase: string) => void;
  onClose: () => void;
};

export function PhrasePicker({ visible, phrases, sending, onPick, onClose }: Props) {
  const { colors, styles } = useThemedStyles(createStyles);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>Quick phrases</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close quick phrases" onPress={onClose} hitSlop={12}>
            <X size={24} color={colors.primary} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.list}>
          {phrases.length === 0 ? (
            <Text style={styles.hint}>No phrases yet. Add some in Profile settings.</Text>
          ) : (
            phrases.map((phrase) => (
              <Pressable
                key={phrase}
                accessibilityRole="button"
                accessibilityLabel={`Send ${phrase}`}
                accessibilityState={{ disabled: sending }}
                disabled={sending}
                onPress={() => onPick(phrase)}
                style={({ pressed }) => [styles.phrase, pressed && styles.phrasePressed, sending && styles.phraseDisabled]}
              >
                <Text style={styles.phraseLabel}>{phrase}</Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: type.title,
  list: { padding: spacing.lg, gap: spacing.md },
  hint: { ...type.caption, textAlign: 'center', padding: spacing.xl },
  phrase: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  phrasePressed: { backgroundColor: colors.selectedSurface },
  phraseDisabled: { opacity: 0.5 },
  phraseLabel: { ...type.body, color: colors.ink, fontWeight: '600' },
});
