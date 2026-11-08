import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/animations/motion.dart';
import '../../core/models/models.dart';
import '../../core/providers.dart';
import '../../core/services/sign_repository.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

/// A running call. Media comes from LiveKit in the live build
/// (livekit_client); here the two participant tiles are rendered locally so
/// the full interpreter behaviour is testable without the media server.
class CallScreen extends ConsumerStatefulWidget {
  const CallScreen({super.key});

  @override
  ConsumerState<CallScreen> createState() => _CallScreenState();
}

class _CallScreenState extends ConsumerState<CallScreen> {
  bool _micOn = true;
  bool _camOn = true;
  bool _panelOpen = true;
  final List<CaptionSegment> _captions = [];
  CaptionSegment? _partial;
  SignResult? _lastSign;
  bool _reviewMode = false;
  StreamSubscription? _sub;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _startStreams());
  }

  void _startStreams() {
    final speech = ref.read(speechProvider);
    speech.start(
      onPartial: (seg) => setState(() => _partial = seg),
      onFinal: (seg) => setState(() {
        _captions.add(seg);
        _partial = null;
      }),
    );
    final engine = ref.read(signEngineProvider);
    engine.start(
      onResult: (r) => setState(() => _lastSign = r),
    );
  }

  @override
  void dispose() {
    _sub?.cancel();
    ref.read(speechProvider).stop();
    ref.read(signEngineProvider).stop();
    super.dispose();
  }

  void _acceptSign(SignResult r) {
    // Accepting a Medium result inserts the top choice; Low/Unknown can
    // never be auto-sent (blueprint F6).
    setState(() => _lastSign = null);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        backgroundColor: Neo.ink,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        content: Text('Sent: "${r.topChoice.word}"'),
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
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        backgroundColor: Neo.ink,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        content: Text(
          withLandmarks
              ? 'Thanks — flagged with your landmark data'
              : 'Thanks — flagged (no data shared, consent off)',
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(settingsProvider);
    final s = settings.s;
    final signRepo = ref.watch(signRepoProvider);

    return Scaffold(
      backgroundColor: const Color(0xFF17142B),
      body: SafeArea(
        child: Stack(
          children: [
            // ---- Video stage (LiveKit videoTrackRenderer in live build) --
            Column(
              children: [
                _CallHeader(
                  peerName: 'Tunde Ekwe',
                  duration: const Duration(minutes: 4),
                  onEnd: () => Navigator.of(context).maybePop(),
                ),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: _RemoteTile(camOn: true, captionSize: s.captionSize),
                  ),
                ),
              ],
            ),
            // ---- Interpreter panel ------------------------------------
            AnimatedPositioned(
              duration: const Duration(milliseconds: 380),
              curve: Curves.easeOutCubic,
              left: 12,
              right: 12,
              bottom: _panelOpen ? 96 : -420,
              child: InterpreterPanel(
                captions: _captions,
                partial: _partial,
                lastSign: _lastSign,
                reviewMode: _reviewMode,
                onToggleReview: () =>
                    setState(() => _reviewMode = !_reviewMode),
                onAcceptSign: _acceptSign,
                onFlagWrong: _flagWrong,
                signRepo: signRepo,
                readAloud: s.readSignsAloud,
              ),
            ),
            // ---- Controls ---------------------------------------------
            Positioned(
              left: 0,
              right: 0,
              bottom: 18,
              child: _CallControls(
                micOn: _micOn,
                camOn: _camOn,
                panelOpen: _panelOpen,
                onMic: () {
                  setState(() => _micOn = !_micOn);
                  if (s.haptics) HapticFeedback.selectionClick();
                },
                onCam: () => setState(() => _camOn = !_camOn),
                onPanel: () => setState(() => _panelOpen = !_panelOpen),
                onEnd: () => Navigator.of(context).maybePop(),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// ---- Remote video tile -----------------------------------------------------
class _RemoteTile extends StatelessWidget {
  const _RemoteTile({required this.camOn, required this.captionSize});
  final bool camOn;
  final double captionSize;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(30),
      child: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0xFF2A2550), Color(0xFF1D1936)],
          ),
        ),
        child: Stack(
          children: [
            Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const PulsingHalo(
                    color: Color(0xFF9D8DF8),
                    radius: 44,
                    child: CircleAvatar(
                      radius: 44,
                      backgroundColor: Color(0x33FFFFFF),
                      child: Text(
                        'TE',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 30,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    camOn ? 'video connected' : 'camera off',
                    style: const TextStyle(color: Color(0x99FFFFFF)),
                  ),
                ],
              ),
            ),
            if (!camOn)
              const SizedBox.expand(),
          ],
        ),
      ),
    );
  }
}

class _CallHeader extends StatelessWidget {
  const _CallHeader({
    required this.peerName,
    required this.duration,
    required this.onEnd,
  });
  final String peerName;
  final Duration duration;
  final VoidCallback onEnd;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
        child: Row(
          children: [
            Container(
              padding:
                  const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(16),
              ),
              child: Row(
                children: [
                  const Icon(Icons.videocam_rounded,
                      color: Color(0xFF9D8DF8), size: 17),
                  const SizedBox(width: 8),
                  Text(
                    '$peerName · 04:12',
                    style: const TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
            const Spacer(),
            NeuIconButton(
              icon: Icons.call_end_rounded,
              iconColor: Colors.white,
              background: Neo.tierLow,
              onTap: onEnd,
            ),
          ],
        ),
      );
}

class _CallControls extends StatelessWidget {
  const _CallControls({
    required this.micOn,
    required this.camOn,
    required this.panelOpen,
    required this.onMic,
    required this.onCam,
    required this.onPanel,
    required this.onEnd,
  });

  final bool micOn;
  final bool camOn;
  final bool panelOpen;
  final VoidCallback onMic;
  final VoidCallback onCam;
  final VoidCallback onPanel;
  final VoidCallback onEnd;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        _RoundControl(
          icon: micOn ? Icons.mic_rounded : Icons.mic_off_rounded,
          label: micOn ? 'Mute' : 'Unmute',
          onTap: onMic,
        ),
        const SizedBox(width: 12),
        _RoundControl(
          icon: camOn ? Icons.videocam_rounded : Icons.videocam_off_rounded,
          label: camOn ? 'Stop video' : 'Start video',
          onTap: onCam,
          active: !camOn,
        ),
        const SizedBox(width: 12),
        _RoundControl(
          icon: Icons.translate_rounded,
          label: panelOpen ? 'Hide panel' : 'Show panel',
          onTap: onPanel,
          active: panelOpen,
        ),
        const SizedBox(width: 12),
        _RoundControl(
          icon: Icons.call_end_rounded,
          label: 'End',
          onTap: onEnd,
          danger: true,
        ),
      ],
    );
  }
}

class _RoundControl extends StatelessWidget {
  const _RoundControl({
    required this.icon,
    required this.label,
    required this.onTap,
    this.active = false,
    this.danger = false,
  });
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool active;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final Color bg;
    final Color fg;
    if (danger) {
      bg = Neo.tierLow;
      fg = Colors.white;
    } else if (active) {
      bg = const Color(0x339D8DF8);
      fg = const Color(0xFFB7ACFC);
    } else {
      bg = Colors.white.withValues(alpha: 0.08);
      fg = Colors.white;
    }
    return Semantics(
      button: true,
      label: label,
      child: Pressable(
        onTap: onTap,
        child: Container(
          width: 60,
          height: 60,
          decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
          child: Icon(icon, color: fg),
        ),
      ),
    );
  }
}

/// ---- The interpreter panel -------------------------------------------------
class InterpreterPanel extends ConsumerWidget {
  const InterpreterPanel({
    super.key,
    required this.captions,
    required this.partial,
    required this.lastSign,
    required this.reviewMode,
    required this.onToggleReview,
    required this.onAcceptSign,
    required this.onFlagWrong,
    required this.signRepo,
    required this.readAloud,
  });

  final List<CaptionSegment> captions;
  final CaptionSegment? partial;
  final SignResult? lastSign;
  final bool reviewMode;
  final VoidCallback onToggleReview;
  final ValueChanged<SignResult> onAcceptSign;
  final ValueChanged<SignResult> onFlagWrong;
  final SignRepository signRepo;
  final bool readAloud;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Entrance(
      popped: true,
      child: Container(
        constraints: const BoxConstraints(maxHeight: 380),
        decoration: BoxDecoration(
          color: Neo.bg,
          borderRadius: BorderRadius.circular(30),
          boxShadow: [
            ...Neo.raised,
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.25),
              blurRadius: 40,
              offset: const Offset(0, 18),
            ),
          ],
        ),
        child: DefaultTabController(
          length: 3,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const SizedBox(height: 8),
              _PanelTabs(reviewMode: reviewMode, onToggleReview: onToggleReview),
              Flexible(
                child: TabBarView(
                  children: [
                    _CaptionsTab(captions: captions, partial: partial),
                    _SignTab(
                      lastSign: lastSign,
                      onAccept: onAcceptSign,
                      onFlag: onFlagWrong,
                      readAloud: readAloud,
                    ),
                    _TextToSignTab(signRepo: signRepo),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PanelTabs extends StatelessWidget {
  const _PanelTabs({required this.reviewMode, required this.onToggleReview});
  final bool reviewMode;
  final VoidCallback onToggleReview;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14),
      child: Row(
        children: [
          Expanded(
            child: TabBar(
              indicatorSize: TabBarIndicatorSize.tab,
              dividerColor: Colors.transparent,
              labelColor: Neo.accent,
              unselectedLabelColor: Neo.inkMuted,
              indicator: BoxDecoration(
                gradient: Neo.brand,
                borderRadius: BorderRadius.circular(16),
              ),
              labelStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
              tabs: const [
                Tab(height: 40, text: 'Captions'),
                Tab(height: 40, text: 'Sign → Text'),
                Tab(height: 40, text: 'Text → Sign'),
              ],
            ),
          ),
          const SizedBox(width: 10),
          Tooltip(
            message: reviewMode
                ? 'Review mode: confirm before sending'
                : 'Auto-send recognised signs',
            child: Pressable(
              onTap: onToggleReview,
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 220),
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: reviewMode ? Neo.accentA.withValues(alpha: .2) : Neo.surface,
                  shape: BoxShape.circle,
                  boxShadow: Neo.raisedSoft,
                ),
                child: Icon(
                  reviewMode ? Icons.fact_check_rounded : Icons.bolt_rounded,
                  size: 20,
                  color: reviewMode ? Neo.accent : Neo.inkMuted,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// ---- Tab 1: live captions -------------------------------------------------
class _CaptionsTab extends StatelessWidget {
  const _CaptionsTab({required this.captions, required this.partial});
  final List<CaptionSegment> captions;
  final CaptionSegment? partial;

  @override
  Widget build(BuildContext context) {
    return ListView(
      reverse: true,
      padding: const EdgeInsets.fromLTRB(18, 8, 18, 16),
      children: [
        if (partial != null)
          _CaptionLine(
            segment: partial!,
            size: 16,
            muted: true,
          ),
        for (final c in captions.reversed)
          _CaptionLine(segment: c, size: 17, muted: false),
        if (captions.isEmpty && partial == null)
          const Padding(
            padding: EdgeInsets.only(top: 26),
            child: Center(
              child: Text(
                'Listening… speak and captions appear here.',
                style: Neo.bodyMuted,
              ),
            ),
          ),
      ],
    );
  }
}

class _CaptionLine extends StatelessWidget {
  const _CaptionLine({
    required this.segment,
    required this.size,
    required this.muted,
  });
  final CaptionSegment segment;
  final double size;
  final bool muted;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            segment.speaker,
            style: Neo.label.copyWith(fontSize: 10.5),
          ),
          const SizedBox(height: 2),
          AnimatedOpacity(
            duration: const Duration(milliseconds: 220),
            opacity: muted ? 0.6 : 1,
            child: Text(
              muted ? '${segment.text} …' : segment.text,
              style: Neo.body.copyWith(fontSize: size),
            ),
          ),
        ],
      ),
    );
  }
}

/// ---- Tab 2: sign → text with honest confidence ---------------------------
class _SignTab extends StatelessWidget {
  const _SignTab({
    required this.lastSign,
    required this.onAccept,
    required this.onFlag,
    required this.readAloud,
  });

  final SignResult? lastSign;
  final ValueChanged<SignResult> onAccept;
  final ValueChanged<SignResult> onFlag;
  final bool readAloud;

  @override
  Widget build(BuildContext context) {
    final r = lastSign;
    if (r == null) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text(
            'Hold your hands in view. Recognised signs appear here with '
            'their confidence.',
            textAlign: TextAlign.center,
            style: Neo.bodyMuted,
          ),
        ),
      );
    }

    final canAutoSend = r.tier == ConfidenceTier.high;
    final needsConfirm = r.tier == ConfidenceTier.medium;

    return ListView(
      padding: const EdgeInsets.all(18),
      children: [
        // Result hero with the tier chip — the honesty layer.
        Entrance(
          popped: true,
          child: Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Neo.surface,
              borderRadius: BorderRadius.circular(24),
              boxShadow: Neo.raisedSoft,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    TierChip(tier: r.tier),
                    const Spacer(),
                    Text(
                      '${(r.topChoice.probability * 100).round()}%',
                      style: Neo.bodyMuted.copyWith(
                        fontWeight: FontWeight.w800,
                        fontSize: 13,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  r.tier == ConfidenceTier.high || r.tier == ConfidenceTier.medium
                      ? '"${r.topChoice.word}"'
                      : 'Not sure what you signed',
                  style: Neo.display.copyWith(fontSize: 26),
                ),
                const SizedBox(height: 6),
                Text(
                  'Model ${r.modelVersion} · hand visibility '
                  '${(r.landmarkQuality * 100).round()}%',
                  style: Neo.bodyMuted.copyWith(fontSize: 12),
                ),
              ],
            ),
          ),
        ),
        if (r.alternatives.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const SectionLabel('Alternatives'),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final a in r.alternatives)
                      Chip(
                        label: Text(
                          '${a.word} · ${(a.probability * 100).round()}%',
                          style: Neo.bodyMuted.copyWith(fontSize: 12.5),
                        ),
                        backgroundColor: Neo.surface,
                        side: BorderSide.none,
                      ),
                  ],
                ),
              ],
            ),
          ),
        const SizedBox(height: 18),
        if (canAutoSend || needsConfirm)
          GradientButton(
            label: needsConfirm ? 'Confirm & send' : 'Send again',
            icon: Icons.send_rounded,
            onPressed: () => onAccept(r),
          )
        else
          const NeuCard(
            color: Neo.surfaceAlt,
            shadows: Neo.raisedSoft,
            child: Row(
              children: [
                Icon(Icons.info_outline_rounded, color: Neo.tierUnknown),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Low confidence is never sent automatically. Repeat the '
                    'sign, type it, or pick an alternative.',
                    style: Neo.bodyMuted,
                  ),
                ),
              ],
            ),
          ),
        const SizedBox(height: 10),
        TextButton.icon(
          onPressed: () => onFlag(r),
          icon: const Icon(Icons.flag_rounded, size: 17, color: Neo.inkMuted),
          label: const Text('This was wrong', style: Neo.bodyMuted),
        ),
      ],
    );
  }
}

/// ---- Tab 3: text → sign ---------------------------------------------------
class _TextToSignTab extends StatefulWidget {
  const _TextToSignTab({required this.signRepo});
  final SignRepository signRepo;

  @override
  State<_TextToSignTab> createState() => _TextToSignTabState();
}

class _TextToSignTabState extends State<_TextToSignTab> {
  final _controller = TextEditingController();
  TextToSignResult? _result;
  int _playhead = 0;
  Timer? _player;

  @override
  void dispose() {
    _controller.dispose();
    _player?.cancel();
    super.dispose();
  }

  void _translate() {
    final r = widget.signRepo.textToSign(_controller.text);
    setState(() {
      _result = r;
      _playhead = 0;
    });
    _player?.cancel();
    _player = Timer.periodic(const Duration(milliseconds: 700), (t) {
      if (_result == null || _playhead >= _result!.glossSequence.length) {
        t.cancel();
        return;
      }
      setState(() => _playhead++);
    });
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(18),
      children: [
        Row(
          children: [
            Expanded(
              child: NeuTextField(
                controller: _controller,
                hint: 'Type something to sign…',
                onSubmitted: (_) => _translate(),
              ),
            ),
            const SizedBox(width: 10),
            Pressable(
              onTap: _translate,
              child: Container(
                width: 52,
                height: 52,
                decoration: BoxDecoration(
                  gradient: Neo.brand,
                  borderRadius: BorderRadius.circular(18),
                  boxShadow: Neo.glow,
                ),
                child: const Icon(Icons.arrow_forward_rounded,
                    color: Colors.white),
              ),
            ),
          ],
        ),
        const SizedBox(height: 18),
        if (_result == null)
          const Padding(
            padding: EdgeInsets.only(top: 20),
            child: Text(
              'Words play as validated sign clips. Unsupported words are '
              'marked — never dropped silently.',
              style: Neo.bodyMuted,
            ),
          )
        else ...[
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final (i, g) in _result!.glossSequence.indexed)
                Entrance(
                  index: i,
                  popped: true,
                  child: _GlossTile(
                    gloss: g.gloss,
                    playing: i < _playhead,
                  ),
                ),
              for (final u in _result!.unknown)
                _UnknownWord(word: u),
            ],
          ),
          if (_result!.glossSequence.isEmpty && _result!.unknown.isNotEmpty)
            const Padding(
              padding: EdgeInsets.only(top: 14),
              child: Text(
                'None of these words are in the validated library yet — they '
                'will be fingerspelled or shown as text once clips exist.',
                style: Neo.bodyMuted,
              ),
            ),
        ],
      ],
    );
  }
}

class _GlossTile extends StatelessWidget {
  const _GlossTile({required this.gloss, required this.playing});
  final String gloss;
  final bool playing;

  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      duration: const Duration(milliseconds: 300),
      curve: Curves.easeOutCubic,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        gradient: playing ? Neo.brand : null,
        color: playing ? null : Neo.surface,
        borderRadius: BorderRadius.circular(16),
        boxShadow: playing ? Neo.glow : Neo.raisedSoft,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            Icons.play_circle_fill_rounded,
            size: 18,
            color: playing ? Colors.white : Neo.accent,
          ),
          const SizedBox(width: 6),
          Text(
            gloss,
            style: TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 13,
              color: playing ? Colors.white : Neo.ink,
            ),
          ),
        ],
      ),
    );
  }
}

class _UnknownWord extends StatelessWidget {
  const _UnknownWord({required this.word});
  final String word;

  @override
  Widget build(BuildContext context) => Tooltip(
        message: 'No validated clip yet — shown as text',
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: Neo.surfaceAlt,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: Neo.tierMedium.withValues(alpha: 0.5),
              strokeAlign: BorderSide.strokeAlignInside,
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.help_outline_rounded,
                  size: 16, color: Neo.tierMedium),
              const SizedBox(width: 6),
              Text(
                '$word · no clip',
                style: Neo.bodyMuted.copyWith(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
      );
}
