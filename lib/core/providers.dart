import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/legacy.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'services/auth_repository.dart';
import 'services/api_client.dart';
import 'services/chat_repository.dart';
import 'services/practice_store.dart';
import 'services/settings_provider.dart';
import 'services/sign_repository.dart';
import 'theme/neo_theme.dart';

// Screens live in features; exported so other files can name them.
import 'features_exports.dart';
export 'features_exports.dart';

// ---- Settings ----------------------------------------------------------------
/// Overridden in main.dart with the platform SharedPreferences.
final sharedPrefsProvider = Provider<SharedPreferences>(
  (ref) => throw UnimplementedError('Override sharedPrefsProvider in main()'),
);

final settingsProvider = ChangeNotifierProvider<SettingsProvider>((ref) {
  return SettingsProvider(ref.watch(sharedPrefsProvider));
});

// ---- Auth -------------------------------------------------------------------
/// Use the backend for auth when API_BASE_URL is provided; otherwise stay in demo mode.
final authRepoProvider = Provider<AuthRepository>(
  (ref) => ApiConfig.I.live ? LiveAuthRepository() : MockAuthRepository(),
);

final authProvider = ChangeNotifierProvider<AuthController>((ref) {
  return AuthController(ref.watch(authRepoProvider));
});

// ---- Chat -------------------------------------------------------------------
final chatProvider = ChangeNotifierProvider<ChatProvider>((ref) {
  final chat = ChatProvider();
  final settings = ref.watch(settingsProvider);
  chat.setOffline(settings.s.simulatedOffline);
  return chat;
});

// ---- Sign / interpreter -------------------------------------------------------
final signRepoProvider = Provider<SignRepository>(
  (ref) => MockSignRepository(),
);

// ---- Practice (spaced repetition) -------------------------------------------
final practiceStoreProvider = ChangeNotifierProvider<PracticeStore>((ref) {
  final store = PracticeStore(ref.watch(sharedPrefsProvider));
  store.load();
  return store;
});

/// Speech-to-text engine (simulated until the AI service is connected —
/// see api_client.dart for the hookup).
final speechProvider = Provider<SimulatedSpeechService>(
  (ref) => SimulatedSpeechService(),
);

/// Sign-recognition engine (simulated until the on-device model is wired).
final signEngineProvider = Provider<DemoSignRecognitionService>(
  (ref) => DemoSignRecognitionService(),
);

// ---- Motion -------------------------------------------------------------------
final motionPrefsProvider = Provider<MotionPrefs>((ref) {
  return MotionPrefs(
    reducedMotion: ref.watch(settingsProvider).s.reducedMotion,
  );
});

// ---- Router -------------------------------------------------------------------
final routerProvider = Provider<GoRouter>((ref) {
  final auth = ref.watch(authProvider);
  final settings = ref.watch(settingsProvider);

  return GoRouter(
    initialLocation: '/',
    debugLogDiagnostics: kDebugMode,
    redirect: (context, state) {
      final signedIn =
          auth.signedIn || (!ApiConfig.I.live && settings.s.signedInDemo);
      final seenIntro = settings.s.seenOnboarding;
      final loc = state.matchedLocation;
      final loggingIn = loc.startsWith('/auth');
      final inIntro = loc.startsWith('/intro') || loc.startsWith('/consent');

      if (!seenIntro) return inIntro ? null : '/intro';
      if (!signedIn && !loggingIn) return '/auth';
      if (signedIn && (loggingIn || inIntro)) return '/';
      return null;
    },
    routes: [
      GoRoute(path: '/intro', builder: (_, _) => const IntroScreen()),
      GoRoute(path: '/consent', builder: (_, _) => const ConsentScreen()),
      GoRoute(path: '/auth', builder: (_, _) => const AuthScreen()),
      GoRoute(path: '/', builder: (_, _) => const HomeScreen()),
      GoRoute(
        path: '/chat/:id',
        builder: (_, state) => ChatScreen(state.pathParameters['id']!),
      ),
      GoRoute(path: '/call', builder: (_, _) => const CallScreen()),
      GoRoute(path: '/audio-call', builder: (_, _) => const AudioCallScreen()),
      GoRoute(
        path: '/sign-camera',
        builder: (_, _) => const SignCameraScreen(),
      ),
      GoRoute(
        path: '/text-to-sign',
        builder: (_, _) => const TextToSignScreen(),
      ),
      GoRoute(path: '/learn', builder: (_, _) => const LearnScreen()),
      GoRoute(path: '/practice', builder: (_, _) => const PracticeScreen()),
    ],
  );
});
