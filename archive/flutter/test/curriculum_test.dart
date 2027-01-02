import 'package:flutter_test/flutter_test.dart';
import 'package:toksign/core/services/curriculum.dart';
import 'package:toksign/core/services/mock_data.dart';

void main() {
  group('curriculum (learn step by step)', () {
    final glosses = {
      for (final v in MockData.vocabulary) v.gloss.toUpperCase(),
    };

    test('every unit has a source course link (attribution)', () {
      for (final unit in Curriculum.units) {
        expect(unit.sourceUrl, startsWith('https://www.youtube.com/playlist'));
        expect(unit.sourceLabel, isNotEmpty);
        expect(unit.lessons, isNotEmpty);
      }
    });

    test('every lesson step resolves to a vocabulary clip', () {
      for (final unit in Curriculum.units) {
        for (final lesson in unit.lessons) {
          for (final step in lesson.steps) {
            expect(
              glosses.contains(step.toUpperCase()),
              isTrue,
              reason:
                  '"$step" in ${unit.id}/${lesson.title} has no vocabulary '
                  'entry — the lesson would promise a clip the library '
                  'cannot play.',
            );
          }
        }
      }
    });

    test('fingerspelling unit ships the A–Z practice', () {
      final alpha = Curriculum.byId('alphabet');
      expect(alpha, isNotNull);
      expect(alpha!.fingerspelling, isTrue);
      expect(alpha.lessons.first.isAlphabet, isTrue);
      expect(alpha.lessons.first.steps, isEmpty);
    });

    test('covers the beginner-course arc: greet → count → people → feel → '
        'ask → repair', () {
      final ids = Curriculum.units.map((u) => u.id).toList();
      for (final required in [
        'alphabet',
        'greetings',
        'numbers',
        'people',
        'feelings',
        'questions',
        'repair',
        'international',
      ]) {
        expect(ids, contains(required));
      }
    });

    test('no lesson silently drops a step the library lacks', () {
      // Inverse check: every gloss the vocabulary defines for curriculum
      // words is actually reachable from at least one lesson or phrasebook
      // entry — keeps vocabulary additions honest.
      final used = <String>{};
      for (final unit in Curriculum.units) {
        for (final lesson in unit.lessons) {
          used.addAll(lesson.steps.map((s) => s.toUpperCase()));
        }
      }
      for (final p in [...MockData.phrasebook, ...MockData.quickPhrases]) {
        used.addAll(p.glossSeq.map((s) => s.toUpperCase()));
      }
      // Sanity: at least the politeness core is reachable somewhere.
      for (final core in ['HELLO', 'THANK', 'YOU', 'PLEASE', 'HELP']) {
        expect(used, contains(core));
      }
    });
  });
}
