import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WifiOff } from 'lucide-react-native';

import { PrimaryButton } from '../components/ui';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

export function OfflineScreen({ onRetry }: { onRetry: () => void }) {
  const { colors, styles } = useThemedStyles(createStyles);
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.body}>
        <View style={styles.banner} accessibilityRole="alert">
          <WifiOff size={22} color={colors.ink} />
          <View style={styles.bannerText}>
            <Text style={styles.bannerTitle}>Offline / Couldn't reach server</Text>
            <Text style={styles.bannerBody}>
              You're still signed in. Check your connection and try again.
            </Text>
          </View>
        </View>
        <PrimaryButton label="Try Again" onPress={onRetry} />
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  body: { flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.xl },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.selectedSurface,
    borderWidth: 1,
    borderColor: colors.primaryDisabled,
  },
  bannerText: { flex: 1, gap: spacing.xs },
  bannerTitle: { ...type.title, fontSize: 17 },
  bannerBody: { ...type.caption, lineHeight: 18 },
});
