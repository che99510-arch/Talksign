import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/animations/motion.dart';
import '../../core/providers.dart';
import '../../core/services/curriculum.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

/// A quiz card: one curriculum lesson scheduled by the Leitner store.
class _DeckEntry {
  const _DeckEntry({required this.unit, required this.lesson, required this.index});
  final LearningUnit unit;
  final Lesson lesson;
  final int index;

  String get id => '${unit.id}/$index';
}

/// Spaced-repetition flashcard practice over the Learn curriculum:
/// front = goal ("how do you say …?"), back = the gloss sequence, graded
/// Again / Got it into five Leitner boxes persisted in SharedPreferences.
class PracticeScreen extends ConsumerStatefulWidget {
  const PracticeScreen({super.key, this.unitId});
  final String? unitId;

  @override
  ConsumerState<PracticeScreen> createState() => _PracticeScreenState();
}

class _PracticeScreenState extends ConsumerState<PracticeScreen> {
  List<_DeckEntry> _deck = const [];
  List<_DeckEntry> _queue = const [];
  var _pos = 0;
  var _revealed = false;
  var _againCount = 0;
  var _doneCount = 0;
  var _finished = false;
  var _loaded = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_loaded) {
      _loaded = true;
      _buildDeck();
    }
  }

  void _buildDeck() {
    final store = ref.read(practiceStoreProvider);
    final now = DateTime.now();
    final all = <_DeckEntry>[];
    for (final unit in Curriculum.units) {
      if (widget.unitId != null && unit.id != widget.unitId) continue;
      for (final (i, lesson) in unit.lessons.indexed) {
        all.add(_DeckEntry(unit: unit, lesson: lesson, index: i + 1));
      }
    }
    setState(() {
      _deck = all;
      _queue = all.where((e) => store.isDue(e.id, now)).toList();
      _pos = 0;
      _revealed = false;
      _againCount = 0;
      _doneCount = 0;
      _finished = _queue.isEmpty;
    });
  }

  void _grade(bool gotIt) {
    final entry = _queue[_pos];
    final store = ref.read(practiceStoreProvider);
    store.grade(entry.id, gotIt);
    if (ref.read(settingsProvider).s.haptics) {
      HapticFeedback.selectionClick();
    }
    setState(() {
      if (!gotIt) {
        // Leitner behaviour: a failed card returns to the end of today's
        // session so it comes up again before the summary.
        _againCount++;
        _queue.add(entry);
      } else {
        _doneCount++;
      }
      _revealed = false;
      _pos++;
      if (_pos >= _queue.length) _finished = true;
    });
  }

  @override
  Widget build(BuildContext context) {
    final scope = widget.unitId == null
        ? 'All units'
        : (Curriculum.byId(widget.unitId)?.title ?? 'Practice');

    return Scaffold(
      backgroundColor: Neo.bg,
      body: SafeArea(
        child: Column(
          children: [
            // ---- Header ---------------------------------------------------
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 8),
              child: Row(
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
                        const Text('Practice', style: Neo.display),
                        Text(scope,
                            style: Neo.bodyMuted.copyWith(fontSize: 13)),
                      ],
                    ),
                  ),
                  if (!_finished && _queue.isNotEmpty)
                    Text(
                      '${_pos + 1} / ${_queue.length}',
                      style: Neo.title.copyWith(fontSize: 15),
                    ),
                ],
              ),
            ),

            Expanded(
              child: _finished
                  ? _buildSummary()
                  : _buildCard(_queue[_pos]),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSummary() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Entrance(
          popped: true,
          child: NeuCard(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.emoji_events_rounded,
                    size: 44, color: Neo.tierHigh),
                const SizedBox(height: 14),
                Text(
                  _deck.isEmpty ? 'Nothing to practice yet' : 'Session done',
                  style: Neo.title.copyWith(fontSize: 19),
                ),
                const SizedBox(height: 8),
                Text(
                  _deck.isEmpty
                      ? 'Complete a lesson first — every lesson you open '
                          'joins the practice deck.'
                      : '$_doneCount card${_doneCount == 1 ? '' : 's'} kept'
                          '${_againCount > 0 ? ', $_againCount scheduled again in 10 minutes' : ''}. '
                          'Cards return on a 1 → 3 → 7 → 21 → 30 day schedule.',
                  textAlign: TextAlign.center,
                  style: Neo.bodyMuted,
                ),
                const SizedBox(height: 18),
                GradientButton(
                  label: 'Back to learning',
                  icon: Icons.school_rounded,
                  onPressed: () => Navigator.of(context).maybePop(),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildCard(_DeckEntry entry) {
    final lesson = entry.lesson;

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
      child: Entrance(
        key: ValueKey('${entry.id}-$_pos'),
        popped: true,
        child: NeuCard(
          padding: const EdgeInsets.all(22),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Eyebrow: unit · lesson number
              Text(
                '${entry.unit.title} · ${entry.index}',
                style: Neo.bodyMuted.copyWith(
                    fontSize: 12.5, letterSpacing: 0.6),
              ),
              const SizedBox(height: 10),
              Text(lesson.title, style: Neo.title.copyWith(fontSize: 21)),
              const SizedBox(height: 8),
              Expanded(
                child: SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const SizedBox(height: 6),
                      Text(
                        _revealed ? 'Answer' : 'How would you sign this?',
                        style: Neo.bodyMuted.copyWith(fontSize: 13),
                      ),
                      const SizedBox(height: 12),
                      if (!_revealed)
                        Text(lesson.goal, style: Neo.body.copyWith(fontSize: 16))
                      else ...[
                        if (lesson.steps.isNotEmpty)
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final (i, g) in lesson.steps.indexed)
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 13, vertical: 9),
                                  decoration: BoxDecoration(
                                    gradient: Neo.brand,
                                    borderRadius: BorderRadius.circular(14),
                                    boxShadow: Neo.glow,
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Text('${i + 1}',
                                          style: const TextStyle(
                                              color: Colors.white70,
                                              fontSize: 12,
                                              fontWeight: FontWeight.w700)),
                                      const SizedBox(width: 6),
                                      Text(g,
                                          style: Neo.title.copyWith(
                                              color: Colors.white,
                                              fontSize: 14.5)),
                                    ],
                                  ),
                                ),
                            ],
                          )
                        else
                          const Text(
                            'Fingerspelling lesson — run the A–Z rhythm from '
                            'the lesson page.',
                            style: Neo.bodyMuted,
                          ),
                        if (lesson.tip != null) ...[
                          const SizedBox(height: 14),
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Icon(Icons.lightbulb_outline_rounded,
                                  color: Neo.tierMedium, size: 19),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(lesson.tip!,
                                    style: Neo.body.copyWith(fontSize: 14)),
                              ),
                            ],
                          ),
                        ],
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
              if (!_revealed)
                GradientButton(
                  label: 'Reveal answer',
                  icon: Icons.visibility_outlined,
                  onPressed: () => setState(() => _revealed = true),
                )
              else
                Row(
                  children: [
                    Expanded(
                      child: Pressable(
                        onTap: () => _grade(false),
                        child: Container(
                          padding:
                              const EdgeInsets.symmetric(vertical: 16),
                          decoration: BoxDecoration(
                            color: Neo.bgDeep,
                            borderRadius: BorderRadius.circular(18),
                            boxShadow: Neo.raisedSoft,
                          ),
                          child: const Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(Icons.replay_rounded,
                                  size: 19, color: Neo.tierLow),
                              SizedBox(width: 8),
                              Text('Again',
                                  style: TextStyle(
                                      color: Neo.tierLow,
                                      fontWeight: FontWeight.w700,
                                      fontSize: 15)),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: GradientButton(
                        label: 'Got it',
                        icon: Icons.check_rounded,
                        onPressed: () => _grade(true),
                      ),
                    ),
                  ],
                ),
            ],
          ),
        ),
      ),
    );
  }
}
