import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/animations/motion.dart';
import '../../core/models/models.dart';
import '../../core/providers.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

/// Sign-recognition camera (feature 4 / MVP item 4): the camera frames the
/// signer, the model proposes a gloss with an honest confidence tier, and
/// the user can accept it or flag it as wrong. Low/Unknown results are
/// never presented as a translation (blueprint Flow B / F6).
class SignCameraScreen extends ConsumerStatefulWidget {
  const SignCameraScreen({super.key});

  @override
  ConsumerState<SignCameraScreen> createState() => _SignCameraScreenState();
}

class _SignCameraScreenState extends ConsumerState<SignCameraScreen>
    with SingleTickerProviderStateMixin {
  SignResult? _result;
  bool _capturing = true;
  bool _everResult = false;
  Timer? _rollTimer;
  late final AnimationController _scan;

  @override
  void initState() {
    super.initState();
    _scan = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2200),
      lowerBound: 0,
      upperBound: 1,
    )..repeat(reverse: true);
    WidgetsBinding.instance.addPostFrameCallback((_) => _startEngine());
  }

  void _startEngine() {
    final engine = ref.read(signEngineProvider);
    engine.start(onResult: (r) {
      if (!mounted) return;
      setState(() {
        _result = r;
        _everResult = true;
      });
    });
    // Demo engine rolls once on start; keep rolling while capturing so the
    // screen behaves like a live camera loop.
    _rollTimer?.cancel();
    _rollTimer = Timer.periodic(const Duration(milliseconds: 3400), (_) {
      if (!_capturing) return;
      ref.read(signEngineProvider).stop();
      ref.read(signEngineProvider).start(onResult: (r) {
        if (!mounted) return;
        setState(() => _result = r);
      });
    });
  }

  @override
  void dispose() {
    _rollTimer?.cancel();
    _scan.dispose();
    ref.read(signEngineProvider).stop();
    super.dispose();
  }

  void _toggleCapture() {
    setState(() => _capturing = !_capturing);
    if (_capturing) {
      _startEngine();
    } else {
      _rollTimer?.cancel();
      ref.read(signEngineProvider).stop();
    }
    if (ref.read(settingsProvider).s.haptics) {
      HapticFeedback.selectionClick();
    }
  }

  void _accept(SignResult r) {
    setState(() => _result = null);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        backgroundColor: Neo.ink,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        content: Text('Added to message: "${r.topChoice.word}"'),
      ),
    );
  }

  Future<void> _flagWrong(SignResult r) async {
    final settings = ref.read(settingsProvider);
    final withLandmarks =
        settings.s.consents[ConsentKind.dataContribution]?.granted ?? false;
    final report = FeedbackReport(
      id: 'fb-${DateTime.now().millisecondsSinceEpoch}',
      referenceText: r.topChoice.word,
      predictedText: r.topChoice.word,
      kind: FeedbackKind.wasWrong,
      at: DateTime.now(),
      modelVersion: r.modelVersion,
      includeLandmarks: withLandmarks,
    );
    await ref.read(signRepoProvider).submitFeedback(report);
    await settings.addFeedback(report);
    if (!mounted) return;
    setState(() => _result = null);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        backgroundColor: Neo.ink,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        content: Text(
          withLandmarks
              ? 'Flagged — your landmark data was included (consent on)'
              : 'Flagged — nothing shared (consent off)',
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(settingsProvider);
    final s = settings.s;

    return Scaffold(
      backgroundColor: const Color(0xFF17142B),
      body: SafeArea(
        child: Column(
          children: [
            // ---- Header ---------------------------------------------------
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 14, 18, 4),
              child: Row(
                children: [
                  Pressable(
                    onTap: () => Navigator.of(context).maybePop(),
                    child: const Icon(Icons.arrow_back_ios_new_rounded,
                        color: Colors.white70, size: 20),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Text('Sign to text',
                        style: Neo.title.copyWith(color: Colors.white)),
                  ),
                  Text(
                    _capturing ? 'Camera live' : 'Paused',
                    style: Neo.bodyMuted.copyWith(
                      color: _capturing ? Neo.accentA : Colors.white38,
                      fontSize: 12.5,
                    ),
                  ),
                ],
              ),
            ),

            // ---- Camera viewport with scanning frame ---------------------
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 12),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(28),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      // Simulated camera feed (LiveKit/camera plugin in live
                      // build): soft gradient stage so the frame reads as a
                      // viewfinder even without a physical camera.
                      const DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [Color(0xFF2A2547), Color(0xFF141126)],
                          ),
                        ),
                      ),
                      // Silhouette hint
                      const Center(
                        child: Icon(Icons.accessibility_new_rounded,
                            size: 150, color: Color(0x14FFFFFF)),
                      ),
                      // Scan line
                      AnimatedBuilder(
                        animation: _scan,
                        builder: (context, _) => Positioned(
                          left: 24,
                          right: 24,
                          top: 40 + _scan.value * 300,
                          child: Container(
                            height: 2,
                            decoration: BoxDecoration(
                              gradient: LinearGradient(colors: [
                                Colors.transparent,
                                Neo.accentA.withValues(alpha: 0.9),
                                Colors.transparent,
                              ]),
                              boxShadow: [
                                BoxShadow(
                                  color: Neo.accentA.withValues(alpha: 0.5),
                                  blurRadius: 12,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                      // Corner brackets
                      const Positioned(
                        top: 26,
                        left: 26,
                        child: _CornerBracket(Alignment.topLeft),
                      ),
                      const Positioned(
                        top: 26,
                        right: 26,
                        child: _CornerBracket(Alignment.topRight),
                      ),
                      const Positioned(
                        bottom: 26,
                        left: 26,
                        child: _CornerBracket(Alignment.bottomLeft),
                      ),
                      const Positioned(
                        bottom: 26,
                        right: 26,
                        child: _CornerBracket(Alignment.bottomRight),
                      ),
                      // Hint strip
                      Positioned(
                        left: 0,
                        right: 0,
                        bottom: 62,
                        child: Center(
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 14, vertical: 7),
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: 0.45),
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: Text(
                              'Keep your hands and face inside the frame',
                              style: Neo.bodyMuted.copyWith(
                                  color: Colors.white70, fontSize: 12.5),
                            ),
                          ),
                        ),
                      ),
                      // Capture button
                      Positioned(
                        left: 0,
                        right: 0,
                        bottom: 0,
                        child: Center(
                          child: Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Pressable(
                              onTap: _toggleCapture,
                              child: AnimatedContainer(
                                duration: const Duration(milliseconds: 260),
                                width: 64,
                                height: 64,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: _capturing
                                      ? Colors.white
                                      : const Color(0xFFE4574F),
                                  border: Border.all(
                                    color: _capturing
                                        ? Neo.accent
                                        : Colors.white30,
                                    width: 4,
                                  ),
                                  boxShadow: _capturing
                                      ? [
                                          BoxShadow(
                                            color: Neo.accent
                                                .withValues(alpha: 0.45),
                                            blurRadius: 20,
                                          ),
                                        ]
                                      : null,
                                ),
                                child: Icon(
                                  _capturing
                                      ? Icons.panorama_fish_eye_rounded
                                      : Icons.play_arrow_rounded,
                                  color: _capturing ? Neo.accent : Colors.white,
                                  size: 30,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),

            // ---- Recognition result card ---------------------------------
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 0, 18, 18),
              child: _result == null
                  ? _IdleResultCard(started: _everResult, capturing: _capturing)
                  : _ResultCard(
                      result: _result!,
                      onAccept: () => _accept(_result!),
                      onFlag: () => _flagWrong(_result!),
                      captionSize: s.captionSize,
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CornerBracket extends StatelessWidget {
  const _CornerBracket(this.alignment);
  final Alignment alignment;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 34,
      height: 34,
      child: DecoratedBox(
        decoration: BoxDecoration(
          border: Border(
            top: alignment.y < 0
                ? const BorderSide(color: Neo.accentA, width: 3)
                : BorderSide.none,
            bottom: alignment.y > 0
                ? const BorderSide(color: Neo.accentA, width: 3)
                : BorderSide.none,
            left: alignment.x < 0
                ? const BorderSide(color: Neo.accentA, width: 3)
                : BorderSide.none,
            right: alignment.x > 0
                ? const BorderSide(color: Neo.accentA, width: 3)
                : BorderSide.none,
          ),
          borderRadius: BorderRadius.circular(6),
        ),
      ),
    );
  }
}

/// Waiting state: shows what the engine is doing while no sign is detected.
class _IdleResultCard extends StatelessWidget {
  const _IdleResultCard({required this.started, required this.capturing});
  final bool started;
  final bool capturing;

  @override
  Widget build(BuildContext context) {
    return NeuCard(
      padding: const EdgeInsets.all(18),
      child: Row(
        children: [
          SizedBox(
            width: 26,
            height: 26,
            child: capturing
                ? const CircularProgressIndicator(
                    strokeWidth: 2.4, color: Neo.accent)
                : const Icon(Icons.pause_rounded,
                    color: Neo.inkMuted, size: 22),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Text(
              !capturing
                  ? 'Camera paused — tap the button to start signing.'
                  : started
                      ? 'Watching for signs… results appear here with an honest confidence tier.'
                      : 'Warming up the recognition model…',
              style: Neo.bodyMuted,
            ),
          ),
        ],
      ),
    );
  }
}

/// The recognition card: top choice + tier, alternatives with probabilities,
/// landmark-quality meter, and the accept / flag actions.
class _ResultCard extends StatelessWidget {
  const _ResultCard({
    required this.result,
    required this.onAccept,
    required this.onFlag,
    required this.captionSize,
  });
  final SignResult result;
  final VoidCallback onAccept;
  final VoidCallback onFlag;
  final double captionSize;

  @override
  Widget build(BuildContext context) {
    final confident = result.tier == ConfidenceTier.high ||
        result.tier == ConfidenceTier.medium;

    return Entrance(
      popped: true,
      child: NeuCard(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: AnimatedNumberText(
                    value: result.topChoice.probability,
                    builder: (p) => Text(
                      result.tier == ConfidenceTier.unknown
                          ? 'Not sure yet'
                          : '"${result.topChoice.word}"',
                      style: Neo.display.copyWith(
                        fontSize: captionSize + 4,
                        color: confident ? Neo.ink : Neo.inkMuted,
                      ),
                    ),
                  ),
                ),
                TierChip(tier: result.tier),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              result.tier == ConfidenceTier.low ||
                      result.tier == ConfidenceTier.unknown
                  ? 'Too uncertain to translate — keep signing, or use text.'
                  : 'Confidence ${(result.topChoice.probability * 100).round()}% · model ${result.modelVersion}',
              style: Neo.bodyMuted.copyWith(fontSize: 12.5),
            ),
            if (result.alternatives.isNotEmpty) ...[
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  for (final alt in result.alternatives)
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: Neo.bgDeep,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        '${alt.word} ${(alt.probability * 100).round()}%',
                        style:
                            Neo.bodyMuted.copyWith(fontSize: 12.5),
                      ),
                    ),
                ],
              ),
            ],
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: GradientButton(
                    label: confident ? 'Add to message' : 'Try again',
                    icon: confident
                        ? Icons.check_rounded
                        : Icons.refresh_rounded,
                    onPressed: confident ? onAccept : onFlag,
                  ),
                ),
                if (confident) ...[
                  const SizedBox(width: 10),
                  Pressable(
                    onTap: onFlag,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 14),
                      decoration: BoxDecoration(
                        color: Neo.bgDeep,
                        borderRadius: BorderRadius.circular(16),                              boxShadow: Neo.raisedSoft,
                      ),
                      child: const Icon(Icons.flag_outlined,
                          color: Neo.tierMedium, size: 20),
                    ),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}
