import { StyleSheet, Text } from 'react-native';

import { colors, type } from '../theme';

export const AI_NOTICE =
  'AI can make mistakes. BridgeSign is an aid, not a qualified interpreter. Do not rely on it for medical, legal, or emergency situations.';

export function AiNotice() {
  return <Text style={styles.notice}>{AI_NOTICE}</Text>;
}

const styles = StyleSheet.create({
  notice: { ...type.caption, lineHeight: 18, color: colors.ink },
});
