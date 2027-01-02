import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Root } from './src/Root';
import { SessionProvider } from './src/session/SessionProvider';
import { ThemeProvider } from './src/ThemeProvider';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SessionProvider>
        <ThemeProvider>
          <Root />
        </ThemeProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
