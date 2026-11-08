import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/animations/motion.dart';
import '../../core/providers.dart';
import '../../core/services/mock_data.dart';
import '../../core/services/sign_repository.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

/// Text → sign (feature 6): typed text becomes an ordered gloss sequence
/// that plays back clip by clip. Unsupported words are disclosed, never
/// dropped. The phrasebook offers one-tap validated phrases (MVP item 6).
class TextToSignScreen extends ConsumerStatefulWidget {
  const TextToSignScreen({super.key});

  @override
  ConsumerState<TextToSignScreen> createState() => _TextToSignScreenState();
}

class _TextToSignScreenState extends ConsumerState<TextToSignScreen> {
  final _controller = TextEditingController();
  TextToSignResult? _result;
  int _playhead = 0;
  Timer? _player;
  bool _playing = false;

  @override
  void dispose() {
    _controller.dispose();
    _player?.cancel();
    super.dispose();
  }

  void _translate([String? preset]) {
    final text = preset ?? _controller.text;
    if (text.trim().isEmpty) return;
    if (preset != null) _controller.text = text;
    final r = ref.read(signRepoProvider).textToSign(text);
    setState(() {
      _result = r;
      _playhead = 0;
      _playing = true;
    });
    if (ref.read(settingsProvider).s.haptics) {
      HapticFeedback.selectionClick();
    }
    _player?.cancel();
    _player = Timer.periodic(const Duration(milliseconds: 700), (t) {
      if (_result == null || _playhead >= _result!.glossSequence.length) {
        t.cancel();
        if (mounted) setState(() => _playing = false);
        return;
      }
      setState(() => _playhead++);
    });
  }

  void _replay() {
    if (_result == null || _result!.glossSequence.isEmpty) return;
    setState(() {
      _playhead = 0;
      _playing = true;
    });
    _player?.cancel();
    _player = Timer.periodic(const Duration(milliseconds: 700), (t) {
      if (_playhead >= _result!.glossSequence.length) {
        t.cancel();
        if (mounted) setState(() => _playing = false);
        return;
      }
      setState(() => _playhead++);
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Neo.bg,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
          children: [
            // ---- Header ---------------------------------------------------
            Row(
              children: [
                Pressable(
                  onTap: () => Navigator.of(context).maybePop(),
                  child: Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: Neo.surface,
                      shape: BoxShape.circle,
                      boxShadow: Neo.raisedSoft,
                    ),
                    child: const Icon(Icons.arrow_back_ios_new_rounded,
                        size: 18, color: Neo.ink),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Text to sign', style: Neo.display),
                      Text('Validated BSL clips for supported phrases',
                          style: Neo.bodyMuted.copyWith(fontSize: 13)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 22),

            // ---- Input ----------------------------------------------------
            Row(
              children: [
                Expanded(
                  child: NeuTextField(
                    controller: _controller,
                    hint: 'Type a phrase to see it signed…',
                    onSubmitted: (_) => _translate(),
                  ),
                ),
                const SizedBox(width: 10),
                Pressable(
                  onTap: () => _translate(),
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

            // ---- Phrasebook quick fill ------------------------------------
            const SectionLabel('Phrasebook'),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final p in MockData.phrasebook)
                  Pressable(
                    onTap: () => _translate(p.text),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 14, vertical: 10),
                      decoration: BoxDecoration(
                        color: Neo.surface,
                        borderRadius: BorderRadius.circular(16),
                        boxShadow: Neo.raisedSoft,
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.sign_language_rounded,
                              size: 17, color: Neo.accent),
                          const SizedBox(width: 7),
                          Text(p.text, style: Neo.body.copyWith(fontSize: 14)),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 24),

            // ---- Playback stage -------------------------------------------
            if (_result == null)
              const NeuCard(
                padding: EdgeInsets.all(20),
                child: Column(
                  children: [
                    Icon(Icons.movie_filter_outlined,
                        size: 40, color: Neo.inkMuted),
                    SizedBox(height: 12),
                    Text(
                      'Type a phrase or pick one from the phrasebook. Each '
                      'word plays as a validated sign clip in BSL word order.',
                      textAlign: TextAlign.center,
                      style: Neo.bodyMuted,
                    ),
                  ],
                ),
              )
            else ...[
              SectionLabel(
                  'BSL word order · ${_result!.glossSequence.length} clips'),
              const SizedBox(height: 10),
              NeuCard(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Gloss timeline
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final (i, g) in _result!.glossSequence.indexed)
                          Entrance(
                            index: i,
                            popped: true,
                            child: _GlossClipTile(
                              gloss: g.gloss,
                              active: i == _playhead - 1 && _playing,
                              played: i < _playhead,
                            ),
                          ),
                        for (final u in _result!.unknown)
                          Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 12, vertical: 9),
                            decoration: BoxDecoration(
                              color: Neo.tierMedium.withValues(alpha: 0.14),
                              borderRadius: BorderRadius.circular(14),
                              border:
                                  Border.all(color: Neo.tierMedium, width: 1.2),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.help_outline_rounded,
                                    size: 15, color: Neo.tierMedium),
                                const SizedBox(width: 6),
                                Text('$u — no clip yet',
                                    style: Neo.bodyMuted.copyWith(
                                        fontSize: 13,
                                        color: Neo.tierMedium)),
                              ],
                            ),
                          ),
                      ],
                    ),
                    if (_result!.glossSequence.isEmpty &&
                        _result!.unknown.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 12),
                        child: Text(
                          'None of these words are in the validated library '
                          'yet — they will be fingerspelled or shown as text '
                          'once clips exist.',
                          style: Neo.bodyMuted,
                        ),
                      ),
                    const SizedBox(height: 16),
                    Row(
                      children: [
                        Expanded(
                          child: GradientButton(
                            label: _playing ? 'Playing…' : 'Replay signs',
                            icon: Icons.replay_rounded,
                            enabled: !_playing &&
                                _result!.glossSequence.isNotEmpty,
                            onPressed: _replay,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Pressable(
                          onTap: () => setState(() => _result = null),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 16, vertical: 14),
                            decoration: BoxDecoration(
                              color: Neo.bgDeep,
                              borderRadius: BorderRadius.circular(16),
                              boxShadow: Neo.raisedSoft,
                            ),
                            child: const Icon(Icons.delete_outline_rounded,
                                size: 20, color: Neo.inkMuted),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 24),

            // ---- Vocabulary with sign-off badges ---------------------------
            const SectionLabel('Validated vocabulary'),
            const SizedBox(height: 10),
            const Text(
              'Every clip in the library carries native-signer sign-off. '
              'Unvalidated entries are gated before playback.',
              style: Neo.bodyMuted,
            ),
            const SizedBox(height: 12),
            for (final (i, v) in MockData.vocabulary.indexed)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Entrance(
                  index: i,
                  child: NeuCard(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
                    child: Row(
                      children: [
                        const Icon(Icons.movie_creation_outlined,
                            size: 20, color: Neo.accent),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(v.gloss,
                                  style: Neo.title
                                      .copyWith(fontSize: 15)),
                              Text('“${v.word}” · ${v.language}',
                                  style: Neo.bodyMuted
                                      .copyWith(fontSize: 12.5)),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: (v.validatorSignedOff
                                    ? Neo.tierHigh
                                    : Neo.tierMedium)
                                .withValues(alpha: 0.16),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                v.validatorSignedOff
                                    ? Icons.verified_rounded
                                    : Icons.pending_actions_rounded,
                                size: 14,
                                color: v.validatorSignedOff
                                    ? Neo.tierHigh
                                    : Neo.tierMedium,
                              ),
                              const SizedBox(width: 5),
                              Text(
                                v.validatorSignedOff ? 'Signed off' : 'Pending',
                                style: Neo.bodyMuted.copyWith(
                                  fontSize: 12,
                                  color: v.validatorSignedOff
                                      ? Neo.tierHigh
                                      : Neo.tierMedium,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _GlossClipTile extends StatelessWidget {
  const _GlossClipTile({
    required this.gloss,
    required this.active,
    required this.played,
  });
  final String gloss;
  final bool active;
  final bool played;

  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      duration: const Duration(milliseconds: 320),
      curve: Curves.easeOutCubic,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
      decoration: BoxDecoration(
        gradient: active ? Neo.brand : null,
        color: active ? null : (played ? Neo.accent.withValues(alpha: 0.13) : Neo.bgDeep),
        borderRadius: BorderRadius.circular(15),
        boxShadow: active ? Neo.glow : Neo.raisedSoft,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            active
                ? Icons.play_circle_fill_rounded
                : played
                    ? Icons.check_circle_rounded
                    : Icons.videocam_outlined,
            size: 17,
            color: active
                ? Colors.white
                : played
                    ? Neo.accent
                    : Neo.inkMuted,
          ),
          const SizedBox(width: 7),
          Text(
            gloss,
            style: Neo.title.copyWith(
              fontSize: 14.5,
              color: active ? Colors.white : Neo.ink,
            ),
          ),
        ],
      ),
    );
  }
}
