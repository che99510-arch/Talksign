import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/animations/motion.dart';
import '../../core/logo/toksign_logo.dart';
import '../../core/models/models.dart';
import '../../core/providers.dart';
import '../../core/services/mock_data.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

/// Splash → onboarding → consent. One flowing, animated journey: the logo
/// assembles itself on the splash, then the same mark leads into the story
/// slides so the brand never "restarts".
class IntroScreen extends ConsumerStatefulWidget {
  const IntroScreen({super.key});

  @override
  ConsumerState<IntroScreen> createState() => _IntroScreenState();
}

class _IntroScreenState extends ConsumerState<IntroScreen> {
  bool _splash = true;
  Timer? _t;

  @override
  void initState() {
    super.initState();
    _t = Timer(const Duration(milliseconds: 1900), () {
      if (mounted) setState(() => _splash = false);
    });
  }

  @override
  void dispose() {
    _t?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Neo.bg,
      body: AnimatedSwitcher(
        duration: const Duration(milliseconds: 480),
        switchInCurve: Curves.easeOutCubic,
        switchOutCurve: Curves.easeInCubic,
        child: _splash
            ? const _Splash(key: ValueKey('splash'))
            : const _OnboardingPager(key: ValueKey('pager')),
      ),
    );
  }
}

/// ---- Splash: the mark assembles, then breathes ------------------------
class _Splash extends StatefulWidget {
  const _Splash({super.key});

  @override
  State<_Splash> createState() => _SplashState();
}

class _SplashState extends State<_Splash> with TickerProviderStateMixin {
  late final AnimationController _tile =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 700))
        ..forward();
  late final AnimationController _word =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 500))
        ..forward(from: 0.25);
  late final AnimationController _breathe =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 1400))
        ..repeat(reverse: true);

  @override
  void dispose() {
    _tile.dispose();
    _word.dispose();
    _breathe.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final tileScale = Tween(begin: 0.55, end: 1.0)
        .animate(CurvedAnimation(parent: _tile, curve: Curves.easeOutBack));
    final tileFade = Tween(begin: 0.0, end: 1.0)
        .animate(CurvedAnimation(parent: _tile, curve: Curves.easeOut));
    final wordRise = Tween(begin: Offset(0, 0.35), end: Offset.zero)
        .animate(CurvedAnimation(parent: _word, curve: Curves.easeOutCubic));
    final breathe = 1 + 0.025 * Curves.easeInOut.transform(_breathe.value);

    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          FadeTransition(
            opacity: tileFade,
            child: ScaleTransition(
              scale: tileScale,
              child: Transform.scale(
                scale: breathe,
                child: const TokSignTile(size: 118),
              ),
            ),
          ),
          const SizedBox(height: 26),
          SlideTransition(
            position: wordRise,
            child: FadeTransition(
              opacity: _word,
              child: const TokSignWordmark(size: 40),
            ),
          ),
          const SizedBox(height: 8),
          FadeTransition(
            opacity: _word,
            child: const Text('Speak. Sign. Understand.', style: Neo.bodyMuted),
          ),
        ],
      ),
    );
  }
}

/// ---- Onboarding story (3 slides) --------------------------------------
class _StorySlide {
  const _StorySlide(this.icon, this.title, this.body);
  final String title;
  final String body;
  final IconData icon;
}

class _OnboardingPager extends StatefulWidget {
  const _OnboardingPager({super.key});

  @override
  State<_OnboardingPager> createState() => _OnboardingPagerState();
}

class _OnboardingPagerState extends State<_OnboardingPager> {
  final _controller = PageController();
  var _page = 0;

  static const _slides = [
    _StorySlide(
      Icons.record_voice_over_rounded,
      'Two-way, in real time',
      'Speech becomes captions, and your signs become text — both in one '
      'interpreter panel, right next to the call.',
    ),
    _StorySlide(
      Icons.sensors,
      'Your hands stay yours',
      'Sign recognition runs on your device. Video never leaves your phone. '
      'Nothing about how you sign is uploaded without clear consent.',
    ),
    _StorySlide(
      Icons.handyman,
      'Honest about AI',
      'Every recognition shows how sure it is. Uncertain results say "not '
      'sure" — they never pretend to be a translation.',
    ),
  ];

  void _next() {
    if (_page == _slides.length - 1) {
      GoRouter.of(context).go('/consent');
      return;
    }
    _controller.nextPage(
      duration: const Duration(milliseconds: 460),
      curve: Curves.easeOutCubic,
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Expanded(
          child: PageView.builder(
            controller: _controller,
            itemCount: _slides.length,
            onPageChanged: (i) => setState(() => _page = i),
            itemBuilder: (context, i) {
              final s = _slides[i];
              return Padding(
                padding: const EdgeInsets.fromLTRB(28, 64, 28, 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    TokSignMark(size: 64),
                    const Spacer(),
                    Entrance(
                      index: 0,
                      popped: true,
                      child: Container(
                        width: 92,
                        height: 92,
                        decoration: BoxDecoration(
                          gradient: Neo.brand,
                          borderRadius: BorderRadius.circular(28),
                          boxShadow: Neo.glow,
                        ),
                        child: Icon(s.icon, color: Colors.white, size: 40),
                      ),
                    ),
                    const SizedBox(height: 26),
                    Entrance(
                      index: 1,
                      child: Text(s.title, style: Neo.display),
                    ),
                    const SizedBox(height: 10),
                    Entrance(
                      index: 2,
                      child: Text(s.body, style: Neo.bodyMuted, maxLines: 4),
                    ),
                    const Spacer(),
                  ],
                ),
              );
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(28, 0, 28, 34),
          child: Row(
            children: [
              ...List.generate(_slides.length, (i) {
                final active = i == _page;
                return AnimatedContainer(
                  duration: const Duration(milliseconds: 300),
                  curve: Curves.easeOut,
                  margin: const EdgeInsets.only(right: 7),
                  width: active ? 26 : 9,
                  height: 9,
                  decoration: BoxDecoration(
                    gradient: active ? Neo.brand : null,
                    color: active ? null : Neo.inkFaint,
                    borderRadius: BorderRadius.circular(6),
                  ),
                );
              }),
              const Spacer(),
              Pressable(
                onTap: _next,
                child: Container(
                  width: 58,
                  height: 58,
                  decoration: const BoxDecoration(
                    gradient: Neo.brand,
                    shape: BoxShape.circle,
                    boxShadow: Neo.glow,
                  ),
                  child: const Icon(Icons.arrow_forward_rounded,
                      color: Colors.white),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// ---- Consent ------------------------------------------------------------
class ConsentScreen extends ConsumerStatefulWidget {
  const ConsentScreen({super.key});

  @override
  ConsumerState<ConsentScreen> createState() => _ConsentScreenState();
}

class _ConsentScreenState extends ConsumerState<ConsentScreen> {
  bool dataContribution = false;
  bool recording = false;

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(settingsProvider);
    final saved = settings.s.consents;
    if (saved.isNotEmpty && !dataContribution && !recording) {
      dataContribution = saved[ConsentKind.dataContribution]?.granted ?? false;
      recording = saved[ConsentKind.recording]?.granted ?? false;
    }

    return Scaffold(
      backgroundColor: Neo.bg,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(24, 24, 24, 30),
          children: [
            const SizedBox(height: 8),
            Entrance(
              child: TokSignWordmark(size: 26),
            ),
            const SizedBox(height: 22),
            Entrance(
              index: 1,
              child: const Text('Consent, first', style: Neo.display),
            ),
            const SizedBox(height: 10),
            Entrance(
              index: 2,
              child: const Text(
                'Your video stays on your device. Two things are optional — '
                'and only ever happen with your recorded, withdrawable consent.',
                style: Neo.bodyMuted,
              ),
            ),
            const SizedBox(height: 26),
            Entrance(
              index: 3,
              child: NeuCard(
                child: _ConsentTile(
                  title: 'Help improve recognition',
                  body:
                      'Share anonymous hand-movement data (landmarks — never '
                      'video) so future models understand more signs.',
                  value: dataContribution,
                  kind: ConsentKind.dataContribution,
                  onChanged: (v) => setState(() => dataContribution = v),
                ),
              ),
            ),
            const SizedBox(height: 14),
            Entrance(
              index: 4,
              child: NeuCard(
                child: _ConsentTile(
                  title: 'Allow recordings',
                  body:
                      'Records consent for any call clip review. Off by '
                      'default for every call, always.',
                  value: recording,
                  kind: ConsentKind.recording,
                  onChanged: (v) => setState(() => recording = v),
                ),
              ),
            ),
            const SizedBox(height: 18),
            Entrance(
              index: 5,
              child: NeuCard(
                color: Neo.surfaceAlt,
                shadows: Neo.raisedSoft,
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: const [
                    Icon(Icons.privacy_tip_outlined, color: Neo.inkMuted),
                    SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        MockData.responsibleAi,
                        style: Neo.bodyMuted,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 26),
            Entrance(
              index: 6,
              child: GradientButton(
                label: 'Continue',
                onPressed: () async {
                  final s = ref.read(settingsProvider);
                  await s.setConsent(
                      ConsentKind.dataContribution, dataContribution);
                  await s.setConsent(ConsentKind.recording, recording);
                  await s.completeOnboarding();
                  if (context.mounted) context.go('/auth');
                },
              ),
            ),
            const SizedBox(height: 10),
            Entrance(
              index: 7,
              child: TextButton(
                onPressed: () async {
                  final s = ref.read(settingsProvider);
                  await s.setConsent(ConsentKind.dataContribution, false);
                  await s.setConsent(ConsentKind.recording, false);
                  await s.completeOnboarding();
                  if (context.mounted) context.go('/auth');
                },
                child: const Text(
                  'Continue without sharing anything',
                  style: Neo.bodyMuted,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ConsentTile extends StatelessWidget {
  const _ConsentTile({
    required this.title,
    required this.body,
    required this.value,
    required this.kind,
    required this.onChanged,
  });

  final String title;
  final String body;
  final bool value;
  final ConsentKind kind;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Switch(
          value: value,
          activeThumbColor: Neo.accent,
          onChanged: onChanged,
        ),
        const SizedBox(width: 6),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: Neo.title),
              const SizedBox(height: 4),
              Text(body, style: Neo.bodyMuted),
            ],
          ),
        ),
      ],
    );
  }
}
