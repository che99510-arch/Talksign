import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'core/animations/motion.dart';
import 'core/providers.dart';
import 'core/services/api_client.dart';
import 'core/theme/neo_theme.dart';

Future<void> main() async {
  // Keep the splash visible while the local store loads.
  WidgetsFlutterBinding.ensureInitialized();
  const apiBaseUrl = String.fromEnvironment('API_BASE_URL');
  if (apiBaseUrl.isNotEmpty) ApiConfig.I.baseUrl = apiBaseUrl;
  final prefs = await SharedPreferences.getInstance();

  runApp(
    ProviderScope(
      overrides: [
        sharedPrefsProvider.overrideWithValue(prefs),
      ],
      child: const TokSignApp(),
    ),
  );
}

class TokSignApp extends ConsumerWidget {
  const TokSignApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = ref.watch(settingsProvider);
    final s = settings.s;
    final router = ref.watch(routerProvider);

    // The whole app is light-only (Beyond-Neumorphism canvas). High-contrast
    // mode strengthens text colour and borders rather than inverting.
    return InheritedMotion(
      reducedMotion: s.reducedMotion,
      child: MaterialApp.router(
        title: 'TokSign',
        debugShowCheckedModeBanner: false,
        routerConfig: router,
        theme: ThemeData(
          useMaterial3: true,
          scaffoldBackgroundColor: s.highContrast ? Neo.bgDeep : Neo.bg,
          colorScheme: ColorScheme.fromSeed(
            seedColor: Neo.accent,
            brightness: Brightness.light,
          ).copyWith(surface: Neo.surface),
          splashFactory: NoSplash.splashFactory,
          highlightColor: Colors.transparent,
          splashColor: Colors.transparent,
          appBarTheme: const AppBarTheme(
            backgroundColor: Colors.transparent,
            surfaceTintColor: Colors.transparent,
            elevation: 0,
            centerTitle: false,
          ),
          dividerTheme: const DividerThemeData(color: Color(0x1F1D1936)),
        ),
        builder: (context, child) {
          // Accessibility: adjustable text size everywhere (blueprint F10).
          return MediaQuery(
            data: MediaQuery.of(context).copyWith(
              textScaler: TextScaler.linear(s.textScale),
            ),
            child: child ?? const SizedBox.shrink(),
          );
        },
      ),
    );
  }
}
