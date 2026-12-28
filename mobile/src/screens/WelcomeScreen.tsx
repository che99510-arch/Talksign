import { Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowRight } from 'lucide-react-native';

import { PageDots, PrimaryButton, TextButton } from '../components/ui';
import { type Palette, type Typography, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

export function WelcomeScreen({ onGetStarted, onLogin }: { onGetStarted: () => void; onLogin: () => void }) {
  const { colors, styles } = useThemedStyles(createStyles);
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.hero}>
        <Image
          source={require('../../assets/bridgetalk-logo.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="BridgeSign"
        />
        <Image
          source={require('../../assets/welcome-illustration.png')}
          style={styles.illustration}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      </View>

      <View style={styles.copy}>
        <Text style={styles.title}>{'Bridge Every\nConversation'}</Text>
        <Text style={styles.subtitle}>Seamless communication across Sign, Speech, and Text</Text>
        <PageDots count={3} active={0} />
      </View>

      <View style={styles.actions}>
        <PrimaryButton
          label="Get Started"
          onPress={onGetStarted}
          icon={<ArrowRight size={20} color={colors.onPrimary} />}
        />
        <TextButton label="I already have an account" onPress={onLogin} />
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface, paddingHorizontal: spacing.xl },
  hero: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.lg },
  logo: { width: 220, aspectRatio: 280 / 65 },
  illustration: { width: '100%', aspectRatio: 520 / 440 },
  copy: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl },
  title: { ...type.display, textAlign: 'center' },
  subtitle: { ...type.body, textAlign: 'center', paddingHorizontal: spacing.lg },
  actions: { gap: spacing.sm, paddingTop: spacing.xxl, paddingBottom: spacing.md },
});
