import { StyleSheet, Text } from 'react-native';

import { type Palette, type Typography } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

export const AI_NOTICE =
  'AI can make mistakes. BridgeSign is an aid, not a qualified interpreter. Do not rely on it for medical, legal, or emergency situations.';

export function AiNotice() {
  const { styles } = useThemedStyles(createStyles);
  return <Text style={styles.notice}>{AI_NOTICE}</Text>;
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  notice: { ...type.caption, lineHeight: 18, color: colors.ink },
});
