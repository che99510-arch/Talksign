import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/animations/motion.dart';
import '../../core/providers.dart';
import '../../core/services/curriculum.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

import 'playlist_player.dart';

/// Step-by-step learning home: units distilled from the team's source
/// courses (curriculum.dart), each linking back to the original playlist.
class LearnScreen extends ConsumerWidget {
  const LearnScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final due = ref.watch(practiceStoreProvider).dueCount(Curriculum.cardIds());
    return Scaffold(
      backgroundColor: Neo.bg,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
          children: [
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
                      const Text('Learn BSL', style: Neo.display),
                      Text('Eight units · source courses linked throughout',
                          style: Neo.bodyMuted.copyWith(fontSize: 13)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),
            // ---- Practice due card ----------------------------------------
            Entrance(
              popped: true,
              child: NeuCard(
                onTap: () => Navigator.of(context).push(MaterialPageRoute(
                  builder: (_) => const PracticeScreen(),
                )),
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    Container(
                      width: 46,
                      height: 46,
                      decoration: BoxDecoration(
                        gradient: due > 0
                            ? Neo.brand
                            : const LinearGradient(
                                colors: [Neo.inkFaint, Neo.inkFaint]),
                        borderRadius: BorderRadius.circular(15),
                        boxShadow: due > 0 ? Neo.glow : null,
                      ),
                      child: const Icon(Icons.psychology_alt_rounded,
                          color: Colors.white, size: 22),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            due > 0
                                ? 'Practice — $due card${due == 1 ? '' : 's'} due'
                                : 'Practice — all caught up',
                            style: Neo.title.copyWith(fontSize: 16),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            due > 0
                                ? 'Spaced repetition keeps signs from fading.'
                                : 'Next review cards appear on schedule.',
                            style: Neo.bodyMuted.copyWith(fontSize: 13),
                          ),
                        ],
                      ),
                    ),
                    const Icon(Icons.chevron_right_rounded,
                        color: Neo.inkMuted, size: 26),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),
            for (final (i, unit) in Curriculum.units.indexed)
              Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: Entrance(
                  index: i,
                  child: NeuCard(
                    onTap: () =>
                        Navigator.of(context).push(MaterialPageRoute(
                          builder: (_) => UnitScreen(unit: unit),
                        )),
                    padding: const EdgeInsets.all(18),
                    child: Row(
                      children: [
                        Container(
                          width: 48,
                          height: 48,
                          decoration: BoxDecoration(
                            gradient: Neo.brand,
                            borderRadius: BorderRadius.circular(16),
                            boxShadow: Neo.glow,
                          ),
                          child: Center(
                            child: Text(
                              '${Curriculum.units.indexOf(unit) + 1}',
                              style: Neo.title.copyWith(
                                  color: Colors.white, fontSize: 20),
                            ),
                          ),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(unit.title,
                                  style:
                                      Neo.title.copyWith(fontSize: 16.5)),
                              const SizedBox(height: 4),
                              Text(unit.subtitle,
                                  style:
                                      Neo.bodyMuted.copyWith(fontSize: 13)),
                              const SizedBox(height: 6),
                              Row(
                                children: [
                                  const Icon(Icons.play_circle_outline_rounded,
                                      size: 15, color: Neo.accent),
                                  const SizedBox(width: 5),
                                  Text(
                                    '${unit.lessons.length} lesson${unit.lessons.length == 1 ? '' : 's'}',
                                    style: Neo.bodyMuted
                                        .copyWith(fontSize: 12),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                        const Icon(Icons.chevron_right_rounded,
                            color: Neo.inkMuted, size: 26),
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

/// One unit: its ordered lessons plus the source-course link.
class UnitScreen extends StatelessWidget {
  const UnitScreen({super.key, required this.unit});
  final LearningUnit unit;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Neo.bg,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
          children: [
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
                  child: Text(unit.title, style: Neo.display),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(unit.subtitle, style: Neo.bodyMuted),
            const SizedBox(height: 18),
            // ---- Practice this unit (spaced repetition) -------------------
            _UnitPracticeButton(unit: unit),
            const SizedBox(height: 14),
            // ---- Embedded source playlist (web) / external link (mobile) ---
            PlaylistPlayer(
              sourceUrl: unit.sourceUrl,
              sourceLabel: unit.sourceLabel,
            ),
            const SizedBox(height: 20),
            for (final (i, lesson) in unit.lessons.indexed)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Entrance(
                  index: i,
                  child: NeuCard(
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => LessonScreen(
                          unit: unit,
                          lesson: lesson,
                          index: i + 1,
                        ),
                      ),
                    ),
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      children: [
                        Container(
                          width: 38,
                          height: 38,
                          decoration: BoxDecoration(
                            color: Neo.bgDeep,
                            shape: BoxShape.circle,
                            boxShadow: Neo.raisedSoft,
                          ),
                          child: Center(
                            child: Text('${i + 1}',
                                style: Neo.title.copyWith(fontSize: 15)),
                          ),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(lesson.title,
                                  style:
                                      Neo.title.copyWith(fontSize: 15.5)),
                              const SizedBox(height: 3),
                              Text(lesson.goal,
                                  style:
                                      Neo.bodyMuted.copyWith(fontSize: 13)),
                            ],
                          ),
                        ),
                        if (lesson.isAlphabet)
                          Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 9, vertical: 4),
                            decoration: BoxDecoration(
                              color: Neo.accent.withValues(alpha: 0.13),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: const Text('A–Z',
                                style: TextStyle(
                                    color: Neo.accent,
                                    fontWeight: FontWeight.w700,
                                    fontSize: 12)),
                          )
                        else
                          const Icon(Icons.chevron_right_rounded,
                              color: Neo.inkMuted, size: 26),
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

/// A single lesson: goal, playable gloss-step timeline, culture tip, and a
/// link back to the source course video/playlist.
class LessonScreen extends ConsumerStatefulWidget {
  const LessonScreen({
    super.key,
    required this.unit,
    required this.lesson,
    required this.index,
  });
  final LearningUnit unit;
  final Lesson lesson;
  final int index;

  @override
  ConsumerState<LessonScreen> createState() => _LessonScreenState();
}

class _LessonScreenState extends ConsumerState<LessonScreen> {
  int _playhead = 0;
  Timer? _player;
  bool _playing = false;
  int _reveal = 0; // flashcard: how many steps are revealed

  @override
  void dispose() {
    _player?.cancel();
    super.dispose();
  }

  void _play() {
    final steps = widget.lesson.steps;
    if (steps.isEmpty) return;
    _player?.cancel();
    setState(() {
      _playhead = 0;
      _reveal = 0;
      _playing = true;
    });
    _player = Timer.periodic(const Duration(milliseconds: 750), (t) {
      if (!mounted) return;
      setState(() {
        _playhead++;
        _reveal = _playhead;
      });
      if (_playhead >= steps.length) {
        t.cancel();
        setState(() => _playing = false);
      }
    });
    if (ref.read(settingsProvider).s.haptics) {
      HapticFeedback.selectionClick();
    }
  }

  Future<void> _openSource() async {
    final uri = Uri.parse(widget.unit.sourceUrl);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    final lesson = widget.lesson;
    final steps = lesson.steps;

    return Scaffold(
      backgroundColor: Neo.bg,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
          children: [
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
                  child: Text(
                    '${widget.unit.title} · ${widget.index}',
                    style: Neo.display.copyWith(fontSize: 20),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Text(lesson.title, style: Neo.title.copyWith(fontSize: 20)),
            const SizedBox(height: 6),
            Text(lesson.goal, style: Neo.bodyMuted),
            const SizedBox(height: 18),

            if (lesson.isAlphabet)
              const _FingerspellingGrid()
            else ...[
              // ---- Gloss step player ------------------------------------
              NeuCard(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.movie_filter_outlined,
                            size: 20, color: Neo.accent),
                        const SizedBox(width: 8),
                        Text('Sign sequence · ${steps.length} step${steps.length == 1 ? '' : 's'}',
                            style: Neo.bodyMuted.copyWith(fontSize: 13)),
                      ],
                    ),
                    const SizedBox(height: 14),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final (i, g) in steps.indexed)
                          _StepChip(
                            gloss: g,
                            order: i + 1,
                            active: i == _playhead - 1 && _playing,
                            played: i < _reveal,
                          ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    GradientButton(
                      label: _playing ? 'Playing…' : 'Play sequence',
                      icon: Icons.play_arrow_rounded,
                      enabled: !_playing,
                      onPressed: _play,
                    ),
                  ],
                ),
              ),
            ],

            // ---- Culture tip ---------------------------------------------
            if (lesson.tip != null) ...[
              const SizedBox(height: 14),
              Entrance(
                popped: true,
                child: NeuCard(
                  padding: const EdgeInsets.all(16),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(Icons.lightbulb_outline_rounded,
                          color: Neo.tierMedium, size: 22),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(lesson.tip!, style: Neo.body),
                      ),
                    ],
                  ),
                ),
              ),
            ],

            const SizedBox(height: 14),
            // ---- Source course -------------------------------------------
            Pressable(
              onTap: _openSource,
              child: Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Neo.surface,
                  borderRadius: BorderRadius.circular(Neo.radiusCard),
                  boxShadow: Neo.raisedSoft,
                ),
                child: Row(
                  children: [
                    const Icon(Icons.play_circle_fill_rounded,
                        color: Color(0xFFE4574F), size: 28),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        'Watch this lesson in ${widget.unit.sourceLabel}',
                        style: Neo.body.copyWith(fontSize: 14),
                      ),
                    ),
                    const Icon(Icons.open_in_new_rounded,
                        size: 17, color: Neo.inkMuted),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// "Practice this unit" entry card with a due-count badge.
class _UnitPracticeButton extends ConsumerWidget {
  const _UnitPracticeButton({required this.unit});
  final LearningUnit unit;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final due = ref
        .watch(practiceStoreProvider)
        .dueCount(Curriculum.cardIds(unitId: unit.id));
    return NeuCard(
      onTap: () => Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => PracticeScreen(unitId: unit.id),
      )),
      padding: const EdgeInsets.all(16),
      child: Row(
        children: [
          Container(
            width: 46,
            height: 46,
            decoration: BoxDecoration(
              gradient: due > 0
                  ? Neo.brand
                  : const LinearGradient(
                      colors: [Neo.inkFaint, Neo.inkFaint]),
              borderRadius: BorderRadius.circular(15),
              boxShadow: due > 0 ? Neo.glow : null,
            ),
            child: const Icon(Icons.fitness_center_rounded,
                color: Colors.white, size: 20),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  due > 0
                      ? 'Practice this unit — $due due'
                      : 'Practice this unit',
                  style: Neo.title.copyWith(fontSize: 15.5),
                ),
                const SizedBox(height: 3),
                Text(
                  due > 0
                      ? 'Flashcards on a 1 → 3 → 7 → 21 → 30 day schedule.'
                      : 'Nothing due right now — reviews appear on schedule.',
                  style: Neo.bodyMuted.copyWith(fontSize: 12.5),
                ),
              ],
            ),
          ),
          const Icon(Icons.chevron_right_rounded,
              color: Neo.inkMuted, size: 26),
        ],
      ),
    );
  }
}

class _StepChip extends StatelessWidget {
  const _StepChip({
    required this.gloss,
    required this.order,
    required this.active,
    required this.played,
  });
  final String gloss;
  final int order;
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
        color: active
            ? null
            : (played ? Neo.accent.withValues(alpha: 0.13) : Neo.bgDeep),
        borderRadius: BorderRadius.circular(15),
        boxShadow: active ? Neo.glow : Neo.raisedSoft,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 20,
            height: 20,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: active
                  ? Colors.white.withValues(alpha: 0.25)
                  : (played ? Neo.accent : Neo.inkFaint),
            ),
            child: Center(
              child: Text(
                '$order',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: active || played ? Colors.white : Neo.ink,
                ),
              ),
            ),
          ),
          const SizedBox(width: 8),
          Text(gloss,
              style: Neo.title.copyWith(
                  fontSize: 14.5, color: active ? Colors.white : Neo.ink)),
        ],
      ),
    );
  }
}

/// A–Z fingerspelling grid: letters light up in a steady rhythm so the
/// learner can sign along (the rhythm IS the lesson).
class _FingerspellingGrid extends StatefulWidget {
  const _FingerspellingGrid();

  @override
  State<_FingerspellingGrid> createState() => _FingerspellingGridState();
}

class _FingerspellingGridState extends State<_FingerspellingGrid>
    with SingleTickerProviderStateMixin {
  static const _letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  int _cursor = -1;
  Timer? _ticker;
  late final AnimationController _beat;

  @override
  void initState() {
    super.initState();
    _beat = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 520),
    );
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _beat.dispose();
    super.dispose();
  }

  void _toggleRun() {
    if (_ticker != null) {
      _ticker!.cancel();
      setState(() {
        _ticker = null;
        _cursor = -1;
      });
      return;
    }
    setState(() => _cursor = 0);
    _beat.repeat(reverse: true);
    _ticker = Timer.periodic(const Duration(milliseconds: 560), (t) {
      if (!mounted) return;
      setState(() => _cursor = (_cursor + 1) % _letters.length);
    });
  }

  @override
  Widget build(BuildContext context) {
    return NeuCard(
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.back_hand_rounded,
                  size: 20, color: Neo.accent),
              const SizedBox(width: 8),
              Expanded(
                child: Text('Two-handed BSL alphabet',
                    style: Neo.bodyMuted.copyWith(fontSize: 13)),
              ),
            ],
          ),
          const SizedBox(height: 14),
          GridView.count(
            crossAxisCount: 7,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            childAspectRatio: 1,
            children: [
              for (var i = 0; i < _letters.length; i++)
                AnimatedContainer(
                  duration: const Duration(milliseconds: 240),
                  decoration: BoxDecoration(
                    color: i == _cursor ? Neo.accent : Neo.bgDeep,
                    borderRadius: BorderRadius.circular(13),
                    boxShadow: i == _cursor ? Neo.glow : Neo.raisedSoft,
                  ),
                  child: Center(
                    child: Text(
                      _letters[i],
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                        color: i == _cursor ? Colors.white : Neo.ink,
                      ),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 16),
          GradientButton(
            label: _ticker != null ? 'Stop rhythm' : 'Run A–Z rhythm',
            icon: _ticker != null
                ? Icons.stop_rounded
                : Icons.play_arrow_rounded,
            onPressed: _toggleRun,
          ),
          const SizedBox(height: 8),
          Text(
            'Sign each letter on the beat — steady rhythm beats speed. '
            'Watch the source course for handshapes and placement.',
            style: Neo.bodyMuted.copyWith(fontSize: 12.5),
          ),
        ],
      ),
    );
  }
}
