import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';

import type { Poll } from '../api/types';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { countFor, myVoteIds, voterCount } from './polls';

type Props = {
  poll: Poll;
  currentUserId: number;
  mine: boolean;
  textColor: string;
  canClose: boolean;
  onVote: (optionId: number) => void;
  onClose: () => void;
};

export function PollBubble({ poll, currentUserId, mine, textColor, canClose, onVote, onClose }: Props) {
  const { colors, styles } = useThemedStyles(createStyles);
  const selected = myVoteIds(poll, currentUserId);
  const voters = voterCount(poll);
  const barColor = mine ? colors.onPrimary : colors.primary;
  return (
    <View style={styles.wrap}>
      <Text style={[styles.question, { color: textColor }]}>{poll.question}</Text>
      <Text style={[styles.hint, { color: textColor }]}>
        {poll.closed ? 'Poll closed' : poll.allow_multiple ? 'Select one or more' : 'Select one'}
      </Text>
      {poll.options.map((option) => {
        const count = countFor(poll, option.id);
        const chosen = selected.includes(option.id);
        const percent = voters === 0 ? 0 : Math.round((count / voters) * 100);
        return (
          <Pressable
            key={option.id}
            accessibilityRole={poll.allow_multiple ? 'checkbox' : 'radio'}
            accessibilityState={{ checked: chosen, disabled: poll.closed }}
            accessibilityLabel={`${option.text}, ${count} ${count === 1 ? 'vote' : 'votes'}${chosen ? ', your vote. Tap to remove' : ''}`}
            disabled={poll.closed}
            onPress={() => onVote(option.id)}
            style={[styles.option, { borderColor: textColor }, chosen && { borderWidth: 2 }]}
          >
            <View style={[styles.fill, { width: `${percent}%`, backgroundColor: barColor }]} />
            <Text numberOfLines={2} style={[styles.optionText, { color: textColor }]}>
              {option.text}
            </Text>
            <Text style={[styles.count, { color: textColor }]}>{count}</Text>
            {chosen ? <Check size={16} color={textColor} /> : null}
          </Pressable>
        );
      })}
      <Text style={[styles.hint, { color: textColor }]}>
        {poll.anonymous ? 'Anonymous · ' : ''}
        {voters === 0 ? 'No votes yet' : `${voters} ${voters === 1 ? 'person has' : 'people have'} voted`}
      </Text>
      {canClose ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close poll"
          onPress={onClose}
          style={[styles.close, { borderColor: textColor }]}
        >
          <Text style={[styles.closeText, { color: textColor }]}>Close poll</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  wrap: { gap: spacing.sm, minWidth: 220 },
  question: { ...type.label },
  hint: { ...type.caption, opacity: 0.8 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.25 },
  optionText: { ...type.body, flex: 1 },
  count: { ...type.caption },
  close: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  closeText: { ...type.caption, fontWeight: '600' },
});
