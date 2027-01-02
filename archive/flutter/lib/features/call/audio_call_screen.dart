import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/animations/motion.dart';
import '../../core/models/models.dart';
import '../../core/providers.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

/// Audio-only call: the peer's speech becomes live captions (feature 5) and
/// the user can reply by voice (TTS) or by typing (speak-for-me). The
/// interpreter strip shows the current sign-language rendition where clips
/// exist (feature 6).
class AudioCallScreen extends ConsumerStatefulWidget {
  const AudioCallScreen({super.key});

  @override
  ConsumerState<AudioCallScreen> createState() => _AudioCallScreenState();
}

class _AudioCallScreenState extends ConsumerState<AudioCallScreen> {
  bool _micOn = true;
  bool _speakerOn = true;
  Duration _elapsed = Duration.zero;
  Timer? _ticker;
  final List<CaptionSegment> _captions = [];
  CaptionSegment? _partial;
  final _typed = TextEditingController();

  @override
  void initState() {
    super.initState();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() => _elapsed += const Duration(seconds: 1));
    });
    WidgetsBinding.instance.addPostFrameCallback((_) => _startSpeech());
  }

  void _startSpeech() {
    final speech = ref.read(speechProvider);
    speech.start(
      onPartial: (seg) => setState(() => _partial = seg),
      onFinal: (seg) => setState(() {
        _captions.add(seg);
        _partial = null;
      }),
    );
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _typed.dispose();
    ref.read(speechProvider).stop();
    super.dispose();
  }

  String get _timeLabel {
    final m = _elapsed.inMinutes.toString().padLeft(2, '0');
    final s = (_elapsed.inSeconds % 60).toString().padLeft(2, '0');
    return '$m:$s';
  }

  void _sendReply() {
    final text = _typed.text.trim();
    if (text.isEmpty) return;
    setState(() {
      _captions.add(CaptionSegment(
        id: 'me-${DateTime.now().millisecondsSinceEpoch}',
        text: text,
        isFinal: true,
        speaker: 'You',
        at: DateTime.now(),
      ));
      _typed.clear();
    });
    if (ref.read(settingsProvider).s.haptics) {
      HapticFeedback.selectionClick();
    }
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(settingsProvider);
    final s = settings.s;
    final recent = _captions.length > 4
        ? _captions.sublist(_captions.length - 4)
        : _captions;

    return Scaffold(
      backgroundColor: const Color(0xFF17142B),
      body: SafeArea(
        child: Column(
          children: [
            // ---- Header ---------------------------------------------------
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 14, 18, 6),
              child: Row(
                children: [
                  Pressable(
                    onTap: () => Navigator.of(context).maybePop(),
                    child: const Icon(Icons.keyboard_arrow_down_rounded,
                        color: Colors.white70, size: 30),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Amara Okoye',
                            style: Neo.title.copyWith(color: Colors.white)),
                        Text('Voice call · $_timeLabel',
                            style: Neo.bodyMuted
                                .copyWith(color: Colors.white54, fontSize: 13)),
                      ],
                    ),
                  ),
                  const Icon(Icons.record_voice_over_rounded,
                      color: Neo.accentA, size: 22),
                  const SizedBox(width: 6),
                  Text('AI captions on',
                      style: Neo.bodyMuted
                          .copyWith(color: Colors.white54, fontSize: 12.5)),
                ],
              ),
            ),

            // ---- Avatar with pulsing halo (speaking indicator) ------------
            const SizedBox(height: 26),
            PulsingHalo(
              active: _partial != null || _micOn,
              radius: 44,
              child: PersonAvatar(
                person: const Person(
                  id: 'amara',
                  name: 'Amara Okoye',
                  initials: 'AO',
                  communicationMode: CommunicationMode.sign,
                ),
                size: 108,
              ),
            ),
            const SizedBox(height: 14),
            Text(
              _partial != null ? 'Listening…' : 'Connected — voice only',
              style: Neo.bodyMuted.copyWith(color: Colors.white60),
            ),

            // ---- Live caption stack (the heart of an audio call) ----------
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 20, 18, 8),
                child: _CaptionStream(
                  captions: recent,
                  partial: _partial,
                  captionSize: s.captionSize,
                ),
              ),
            ),

            // ---- Reply bar (voice note or speak-for-me text) --------------
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 6),
              child: Row(
                children: [
                  Expanded(
                    child: Container(
                      decoration: BoxDecoration(
                        color: const Color(0xFF221E3D),
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(color: const Color(0x33FFFFFF)),
                      ),
                      child: TextField(
                        controller: _typed,
                        style: const TextStyle(color: Colors.white),
                        decoration: const InputDecoration(
                          hintText: 'Type what you want to say…',
                          hintStyle: TextStyle(color: Colors.white38),
                          border: InputBorder.none,
                          contentPadding: EdgeInsets.symmetric(
                              horizontal: 18, vertical: 14),
                        ),
                        onSubmitted: (_) => _sendReply(),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Pressable(
                    onTap: _sendReply,
                    child: Container(
                      width: 50,
                      height: 50,
                      decoration: BoxDecoration(
                        gradient: Neo.brand,
                        shape: BoxShape.circle,
                        boxShadow: Neo.glow,
                      ),
                      child: const Icon(Icons.send_rounded,
                          color: Colors.white, size: 21),
                    ),
                  ),
                ],
              ),
            ),

            // ---- Call controls -------------------------------------------
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 6, 18, 18),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: [
                  _AudioControl(
                    icon: _micOn ? Icons.mic_rounded : Icons.mic_off_rounded,
                    label: _micOn ? 'Mute' : 'Unmute',
                    danger: !_micOn,
                    onTap: () {
                      setState(() => _micOn = !_micOn);
                      if (s.haptics) HapticFeedback.selectionClick();
                    },
                  ),
                  _AudioControl(
                    icon: _speakerOn
                        ? Icons.volume_up_rounded
                        : Icons.volume_off_rounded,
                    label: _speakerOn ? 'Speaker' : 'Earpiece',
                    onTap: () => setState(() => _speakerOn = !_speakerOn),
                  ),
                  _AudioControl(
                    icon: Icons.close_rounded,
                    label: 'End',
                    danger: true,
                    onTap: () => Navigator.of(context).maybePop(),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Scrolling caption stack: finals stack up, the live partial glows at the
/// bottom with a soft wave animation.
class _CaptionStream extends StatelessWidget {
  const _CaptionStream({
    required this.captions,
    required this.partial,
    required this.captionSize,
  });
  final List<CaptionSegment> captions;
  final CaptionSegment? partial;
  final double captionSize;

  @override
  Widget build(BuildContext context) {
    return ListView(
      reverse: true,
      children: [
        if (partial != null)
          _CaptionBubble(
            text: '${partial!.text}…',
            speaker: partial!.speaker,
            size: captionSize,
            live: true,
          ),
        for (final c in captions.reversed)
          _CaptionBubble(
            text: c.text,
            speaker: c.speaker,
            size: captionSize,
            live: false,
          ),
      ],
    );
  }
}

class _CaptionBubble extends StatelessWidget {
  const _CaptionBubble({
    required this.text,
    required this.speaker,
    required this.size,
    required this.live,
  });
  final String text;
  final String speaker;
  final double size;
  final bool live;

  @override
  Widget build(BuildContext context) {
    final isMe = speaker == 'You';
    return Entrance(
      popped: true,
      child: Align(
        alignment: isMe ? Alignment.centerRight : Alignment.centerLeft,
        child: Container(
          margin: const EdgeInsets.only(bottom: 10),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          constraints: const BoxConstraints(maxWidth: 320),
          decoration: BoxDecoration(
            color: isMe
                ? Neo.accent.withValues(alpha: 0.22)
                : const Color(0xFF221E3D),
            borderRadius: BorderRadius.circular(20),
            border: live
                ? Border.all(color: Neo.accentA.withValues(alpha: 0.7))
                : null,
            boxShadow: live
                ? [
                    BoxShadow(
                      color: Neo.accentA.withValues(alpha: 0.25),
                      blurRadius: 16,
                    ),
                  ]
                : null,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(speaker,
                  style: Neo.bodyMuted.copyWith(
                      fontSize: 11.5,
                      color: isMe ? Neo.accent : Colors.white54,
                      letterSpacing: 0.4)),
              const SizedBox(height: 3),
              Text(text,
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: size,
                    height: 1.35,
                    fontWeight: FontWeight.w500,
                  )),
            ],
          ),
        ),
      ),
    );
  }
}

class _AudioControl extends StatelessWidget {
  const _AudioControl({
    required this.icon,
    required this.label,
    required this.onTap,
    this.danger = false,
  });
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    return Pressable(
      onTap: onTap,
      child: Column(
        children: [
          Container(
            width: 62,
            height: 62,
            decoration: BoxDecoration(
              color: danger ? const Color(0xFFE4574F) : const Color(0xFF221E3D),
              shape: BoxShape.circle,
              boxShadow: danger ? Neo.glow : null,
            ),
            child: Icon(icon, color: Colors.white, size: 26),
          ),
          const SizedBox(height: 6),
          Text(label,
              style: Neo.bodyMuted
                  .copyWith(color: Colors.white60, fontSize: 12)),
        ],
      ),
    );
  }
}
