import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pin, Reply, Trash2 } from 'lucide-react-native';

import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { REACTION_OPTIONS } from './reactions';

type Props = {
  visible: boolean;
  mineEmoji: string | null;
  canDelete: boolean;
  canPin: boolean;
  pinned: boolean;
  onPick: (emoji: string) => void;
  onReply: () => void;
  onTogglePin: () => void;
  onDelete: () => void;
  onClose: () => void;
};

export function ReactionPicker({
  visible,
  mineEmoji,
  canDelete,
  canPin,
  pinned,
  onPick,
  onReply,
  onTogglePin,
  onDelete,
  onClose,
}: Props) {
  const { colors, styles } = useThemedStyles(createStyles);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close" onPress={onClose} />
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <Text style={styles.title}>React to this message</Text>
          <View style={styles.row}>
            {REACTION_OPTIONS.map(({ emoji, label }) => {
              const mine = mineEmoji === emoji;
              return (
                <Pressable
                  key={emoji}
                  accessibilityRole="button"
                  accessibilityLabel={mine ? `${label}, your reaction. Tap to remove` : label}
                  accessibilityState={{ selected: mine }}
                  onPress={() => onPick(emoji)}
                  style={[styles.emojiButton, mine && styles.emojiButtonMine]}
                >
                  <Text style={styles.emoji}>{emoji}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable accessibilityRole="button" onPress={onReply} style={styles.action}>
            <Reply size={20} color={colors.ink} />
            <Text style={styles.actionLabel}>Reply</Text>
          </Pressable>
          {canPin ? (
            <Pressable accessibilityRole="button" onPress={onTogglePin} style={styles.action}>
              <Pin size={20} color={colors.ink} />
              <Text style={styles.actionLabel}>{pinned ? 'Unpin message' : 'Pin message'}</Text>
            </Pressable>
          ) : null}
          {canDelete ? (
            <Pressable accessibilityRole="button" onPress={onDelete} style={styles.action}>
              <Trash2 size={20} color={colors.danger} />
              <Text style={[styles.actionLabel, { color: colors.danger }]}>Delete message</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.action}>
            <Text style={styles.actionLabel}>Cancel</Text>
          </Pressable>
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
    gap: spacing.md,
  },
  title: { ...type.label, textAlign: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  emojiButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: radius.md,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emojiButtonMine: { borderColor: colors.primary, borderWidth: 2 },
  emoji: { fontSize: 26 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.sm,
  },
  actionLabel: { ...type.button, color: colors.ink },
});
