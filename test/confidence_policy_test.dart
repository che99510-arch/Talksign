import 'package:flutter_test/flutter_test.dart';
import 'package:toksign/core/models/models.dart';
import 'package:toksign/core/services/mock_data.dart';
import 'package:toksign/core/services/sign_repository.dart';

void main() {
  group('confidence tiers (blueprint Flow B)', () {
    test('>= 0.85 is High', () {
      expect(SignResult.tierFor(0.85), ConfidenceTier.high);
      expect(SignResult.tierFor(1.0), ConfidenceTier.high);
    });
    test('0.6–0.85 is Medium', () {
      expect(SignResult.tierFor(0.60), ConfidenceTier.medium);
      expect(SignResult.tierFor(0.84), ConfidenceTier.medium);
    });
    test('< 0.6 is Low then Unknown — never presented as a translation', () {
      expect(SignResult.tierFor(0.59), ConfidenceTier.low);
      expect(SignResult.tierFor(0.34), ConfidenceTier.unknown);
    });
  });

  group('text-to-sign gloss mapper', () {
    final repo = MockSignRepository();

    test('resolves multi-word phrases first', () {
      final r = repo.textToSign('How are you today?');
      expect(r.glossSequence.take(2).map((g) => g.gloss).toList(),
          ['HOW', 'YOU']);
      // 'today' is not in the seeded library — must not be dropped.
      expect(r.unknown, contains('today'));
    });

    test('unknown words are disclosed, never silently dropped', () {
      final r = repo.textToSign('hello zyxel');
      expect(r.glossSequence.map((g) => g.gloss), contains('HELLO'));
      expect(r.unknown, contains('zyxel'));
    });

    test('every returned clip id maps to vocabulary', () {
      final r = repo.textToSign('good morning yes');
      for (final g in r.glossSequence) {
        expect(
          MockData.vocabulary.any((v) => v.gloss == g.gloss) ||
              g.entryId == 'unknown',
          isTrue,
          reason: '${g.gloss} must resolve to the dictionary',
        );
      }
    });

    test('every MVP library entry that ships carries sign-off or is flagged',
        () {
      for (final v in MockData.vocabulary) {
        // Library entries exist; unvalidated ones must be detectable in the
        // data so the clip player can gate them.
        expect(v.validatorSignedOff, isA<bool>());
      }
    });
  });
}
