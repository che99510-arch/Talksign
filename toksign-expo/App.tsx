import React, { useEffect, useState } from 'react';
import { ActivityIndicator, SafeAreaView, StyleSheet } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import WelcomeScreen from './src/WelcomeScreen';
import PhoneScreen from './src/PhoneScreen';
import OtpScreen from './src/OtpScreen';
import ProfileSetupScreen from './src/ProfileSetupScreen';
import Dashboard, { PEOPLE } from './src/Dashboard';
import ChatScreen from './src/ChatScreen';
import CallScreen from './src/CallScreen';
import {
  SignCameraScreen,
  TextToSignScreen,
  LessonScreen,
  SettingsScreen,
} from './src/Screens';
import { Person, Screen } from './src/types';
import { ApiRequestError, AuthSession, verifySession } from './src/api';

const TOKEN_KEY = 'tokSign.accessToken';

export default function App() {
  const [screen, setScreen] = useState<Screen>('welcome');
  const [activePerson, setActivePerson] = useState<Person>(PEOPLE[0]);
  const [audioCall, setAudioCall] = useState(false);
  const [restoringSession, setRestoringSession] = useState(true);

  // OTP flow state — passed between the three auth screens
  const [pendingPhone, setPendingPhone] = useState('');
  const [pendingSession, setPendingSession] = useState<AuthSession | null>(null);

  const go = (s: Screen) => setScreen(s);

  const openChat = (p: Person) => { setActivePerson(p); go('chat'); };
  const openCall = (audio: boolean) => { setAudioCall(audio); go(audio ? 'audio' : 'video'); };

  // ---- Session restore on launch ----------------------------------------
  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        const token = await SecureStore.getItemAsync(TOKEN_KEY);
        if (token) {
          try {
            await verifySession(token);
            if (active) setScreen('dashboard');
          } catch (err) {
            if (err instanceof ApiRequestError && err.status === 401) {
              await SecureStore.deleteItemAsync(TOKEN_KEY);
            } else {
              console.warn('Could not restore TokSign session:', err);
            }
          }
        }
      } finally {
        if (active) setRestoringSession(false);
      }
    };
    void restore().catch((err: unknown) => {
      console.error('Session restore error:', err);
      if (active) setRestoringSession(false);
    });
    return () => { active = false; };
  }, []);

  // ---- Auth flow handlers ------------------------------------------------

  // Screen 1 → Screen 2: code was sent to this phone number
  const handleCodeSent = (phoneNumber: string) => {
    setPendingPhone(phoneNumber);
    go('otp');
  };

  // Screen 2 → Screen 3 (new user) or Dashboard (returning user)
  const handleOtpVerified = async (session: AuthSession) => {
    await SecureStore.setItemAsync(TOKEN_KEY, session.accessToken);
    if (session.isNewUser) {
      setPendingSession(session);
      go('profile-setup');
    } else {
      setPendingSession(null);
      go('dashboard');
    }
  };

  // Screen 3 → Dashboard
  const handleProfileDone = () => {
    setPendingSession(null);
    go('dashboard');
  };

  // Sign-out (called from Dashboard / Settings)
  const handleSignOut = async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setPendingPhone('');
    setPendingSession(null);
    go('welcome');
  };

  // -----------------------------------------------------------------------

  if (restoringSession) {
    return (
      <SafeAreaView style={[s.root, s.center]}>
        <ActivityIndicator color="#0A7CFF" size="large" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.root}>
      {/* ---- Intro / Welcome -------------------------------------------- */}
      {screen === 'welcome' && (
        <WelcomeScreen onGetStarted={() => go('phone')} />
      )}

      {/* ---- Auth: Screen 1 — Phone entry ------------------------------- */}
      {screen === 'phone' && (
        <PhoneScreen onCodeSent={handleCodeSent} />
      )}

      {/* ---- Auth: Screen 2 — OTP verification -------------------------- */}
      {screen === 'otp' && (
        <OtpScreen
          phoneNumber={pendingPhone}
          onVerified={handleOtpVerified}
          onBack={() => go('phone')}
        />
      )}

      {/* ---- Auth: Screen 3 — Profile setup (new users only) ------------ */}
      {screen === 'profile-setup' && pendingSession && (
        <ProfileSetupScreen
          accessToken={pendingSession.accessToken}
          phoneNumber={pendingPhone}
          onDone={handleProfileDone}
        />
      )}

      {/* ---- Main app --------------------------------------------------- */}
      {screen === 'dashboard' && (
        <Dashboard
          onChat={openChat}
          onCall={openCall}
          onCamera={() => go('camera')}
          onText={() => go('text')}
          onLesson={() => go('lesson')}
          onSettings={() => go('settings')}
        />
      )}

      {screen === 'chat' && (
        <ChatScreen
          person={activePerson}
          onBack={() => go('dashboard')}
          onCall={() => openCall(true)}
          onVideoCall={() => openCall(false)}
        />
      )}

      {(screen === 'video' || screen === 'audio') && (
        <CallScreen
          person={activePerson}
          audio={audioCall}
          onBack={() => go('dashboard')}
        />
      )}

      {screen === 'camera' && (
        <SignCameraScreen onBack={() => go('dashboard')} />
      )}

      {screen === 'text' && (
        <TextToSignScreen onBack={() => go('dashboard')} />
      )}

      {screen === 'lesson' && (
        <LessonScreen onBack={() => go('dashboard')} />
      )}

      {screen === 'settings' && (
        <SettingsScreen onBack={() => go('dashboard')} />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
});
