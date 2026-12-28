import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AuthScreen, type AuthMode } from './screens/AuthScreen';
import { CommunicationProfileScreen } from './screens/CommunicationProfileScreen';
import { OfflineScreen } from './screens/OfflineScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { useSession } from './session/SessionProvider';
import { MainTabs } from './shell/MainTabs';
import { colors } from './theme';

export function Root() {
  const { status, retry } = useSession();

  if (status === 'loading') {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (status === 'offline') return <OfflineScreen onRetry={retry} />;
  if (status === 'signedOut') return <AuthFlow />;
  if (status === 'onboarding') return <CommunicationProfileScreen />;
  return <MainTabs />;
}

function AuthFlow() {
  const [showAuth, setShowAuth] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');

  if (!showAuth) {
    return (
      <WelcomeScreen
        onGetStarted={() => {
          setMode('signup');
          setShowAuth(true);
        }}
        onLogin={() => {
          setMode('login');
          setShowAuth(true);
        }}
      />
    );
  }
  return <AuthScreen mode={mode} onModeChange={setMode} onBack={() => setShowAuth(false)} />;
}

const styles = StyleSheet.create({
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
});
