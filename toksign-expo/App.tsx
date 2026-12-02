import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from './src/AuthContext';
import { fetchCurrentUser } from './src/authApi';
import type { AuthSession } from './src/api';
import { saveTokens } from './src/session';
import LoginScreen from './src/LoginScreen';
import RegisterScreen from './src/RegisterScreen';
import OnboardingScreen from './src/OnboardingScreen';
import WelcomeScreen from './src/WelcomeScreen';
import PhoneScreen from './src/PhoneScreen';
import OtpScreen from './src/OtpScreen';
import ProfileSetupScreen from './src/ProfileSetupScreen';
import CompleteProfileScreen from './src/CompleteProfileScreen';
import Dashboard, { PEOPLE } from './src/Dashboard';
import ChatScreen from './src/ChatScreen';
import CallScreen from './src/CallScreen';
import {
  SignCameraScreen,
  TextToSignScreen,
  LessonScreen,
  SettingsScreen,
} from './src/Screens';
import { Person, Screen, TokenPair, User } from './src/types';
import { C } from './src/theme';

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Root />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const auth = useAuth();
  const { state } = auth;
  const [authScreen, setAuthScreen] = useState<Screen>('welcome');
  const [mainScreen, setMainScreen] = useState<Screen>('dashboard');
  const [activePerson, setActivePerson] = useState<Person>(PEOPLE[0]);
  const [audioCall, setAudioCall] = useState(false);
  const [pendingPhone, setPendingPhone] = useState('');
  const [setupSession, setSetupSession] = useState<AuthSession | null>(null);
  const [profileStep, setProfileStep] = useState(false);

  const go = (s: Screen) => setMainScreen(s);
  const openChat = (p: Person) => { setActivePerson(p); go('chat'); };
  const openCall = (audio: boolean) => { setAudioCall(audio); go(audio ? 'audio' : 'video'); };

  useEffect(() => {
    if (state.status === 'signedOut') {
      setAuthScreen('welcome');
      setProfileStep(false);
    }
  }, [state.status]);

  const handleSignedIn = async (tokens: TokenPair, user: User) => {
    await auth.signIn(tokens, user);
    setMainScreen('dashboard');
  };

  const handleRegistered = async (tokens: TokenPair, user: User) => {
    setProfileStep(true);
    await handleSignedIn(tokens, user);
  };

  // New OTP users finish profile setup before they are signed in to the app.
  const handleOtpVerified = async (session: AuthSession) => {
    if (session.isNewUser) {
      await saveTokens({ access: session.accessToken, refresh: session.refreshToken });
      setSetupSession(session);
      setAuthScreen('profile-setup');
      return;
    }
    const tokens = { access: session.accessToken, refresh: session.refreshToken };
    await saveTokens(tokens);
    await handleSignedIn(tokens, await fetchCurrentUser());
  };

  const handleProfileDone = async () => {
    if (!setupSession) return;
    const tokens = { access: setupSession.accessToken, refresh: setupSession.refreshToken };
    setSetupSession(null);
    await handleRegistered(tokens, await fetchCurrentUser());
  };

  if (state.status === 'loading') {
    return (
      <SafeAreaView style={[s.root, s.center]} edges={['top', 'left', 'right']}>
        <ActivityIndicator color="#0A7CFF" size="large" />
      </SafeAreaView>
    );
  }

  if (state.status === 'signedOut') {
    return (
      <SafeAreaView style={[s.root, s.authRoot]} edges={['top', 'left', 'right']}>
        {authScreen === 'welcome' && (
          <WelcomeScreen onGetStarted={() => setAuthScreen('register')} onLogin={() => setAuthScreen('login')} />
        )}
        {authScreen === 'login' && (
          <LoginScreen
            onBack={() => setAuthScreen('welcome')}
            onSignedIn={handleSignedIn}
            onRegister={() => setAuthScreen('register')}
            onPhoneLogin={() => setAuthScreen('phone')}
          />
        )}
        {authScreen === 'register' && (
          <RegisterScreen
            onBack={() => setAuthScreen('welcome')}
            onSignedIn={handleRegistered}
            onLogin={() => setAuthScreen('login')}
            onPhoneLogin={() => setAuthScreen('phone')}
          />
        )}
        {authScreen === 'phone' && (
          <PhoneScreen
            onBack={() => setAuthScreen('welcome')}
            onCodeSent={(phone) => { setPendingPhone(phone); setAuthScreen('otp'); }}
          />
        )}
        {authScreen === 'otp' && (
          <OtpScreen
            phoneNumber={pendingPhone}
            onVerified={handleOtpVerified}
            onBack={() => setAuthScreen('phone')}
          />
        )}
        {authScreen === 'profile-setup' && setupSession && (
          <ProfileSetupScreen
            accessToken={setupSession.accessToken}
            phoneNumber={pendingPhone}
            onDone={() => { void handleProfileDone(); }}
          />
        )}
      </SafeAreaView>
    );
  }

  if (profileStep) {
    return (
      <SafeAreaView style={[s.root, s.authRoot]} edges={['top', 'left', 'right']}>
        <CompleteProfileScreen user={state.user} onDone={() => setProfileStep(false)} />
      </SafeAreaView>
    );
  }

  if (!state.user.onboarding_completed) {
    return (
      <SafeAreaView style={s.root}>
        <OnboardingScreen user={state.user} />
      </SafeAreaView>
    );
  }

  const mainEdges: Edge[] = mainScreen === 'dashboard' ? ['left', 'right'] : ['top', 'left', 'right', 'bottom'];

  return (
    <SafeAreaView style={s.root} edges={mainEdges}>
      {mainScreen === 'dashboard' && (
        <Dashboard
          onChat={openChat}
          onCall={openCall}
          onCamera={() => go('camera')}
          onText={() => go('text')}
          onLesson={() => go('lesson')}
          onSettings={() => go('settings')}
        />
      )}

      {mainScreen === 'chat' && (
        <ChatScreen
          person={activePerson}
          onBack={() => go('dashboard')}
          onCall={() => openCall(true)}
          onVideoCall={() => openCall(false)}
        />
      )}

      {(mainScreen === 'video' || mainScreen === 'audio') && (
        <CallScreen
          person={activePerson}
          audio={audioCall}
          onBack={() => go('dashboard')}
        />
      )}

      {mainScreen === 'camera' && (
        <SignCameraScreen onBack={() => go('dashboard')} />
      )}

      {mainScreen === 'text' && (
        <TextToSignScreen onBack={() => go('dashboard')} />
      )}

      {mainScreen === 'lesson' && (
        <LessonScreen onBack={() => go('dashboard')} />
      )}

      {mainScreen === 'settings' && (
        <SettingsScreen onBack={() => go('dashboard')} />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  authRoot: { backgroundColor: C.primary },
  center: { alignItems: 'center', justifyContent: 'center' },
});
