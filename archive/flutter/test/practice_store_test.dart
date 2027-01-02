import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:toksign/core/services/practice_store.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Future<SharedPreferences> freshPrefs() async {
    SharedPreferences.setMockInitialValues({});
    return SharedPreferences.getInstance();
  }

  group('practice store (spaced repetition)', () {
    test('every unseen card is due immediately', () async {
      final store = PracticeStore(await freshPrefs())..load();
      final ids = ['greetings/1', 'numbers/1', 'people/3'];
      expect(store.dueCount(ids), 3);
      expect(store.isDue('greetings/1'), isTrue);
    });

    test('"Got it" advances a box and schedules 1 → 3 → 7 → 21 → 30 days',
        () async {
      final store = PracticeStore(await freshPrefs())..load();
      final t0 = DateTime(2026, 10, 26, 9);

      store.grade('greetings/1', true, t0); // unseen(default 1) → box 2
      var card = store.stateFor('greetings/1')!;
      expect(card.box, 2);
      expect(card.due.difference(t0), const Duration(days: 3));

      store.grade('greetings/1', true, t0); // → box 3
      card = store.stateFor('greetings/1')!;
      expect(card.box, 3);
      expect(card.due.difference(t0), const Duration(days: 7));

      store.grade('greetings/1', true, t0); // → box 4
      expect(store.stateFor('greetings/1')!.due.difference(t0),
          const Duration(days: 21));

      store.grade('greetings/1', true, t0); // → box 5 (cap)
      expect(store.stateFor('greetings/1')!.due.difference(t0),
          const Duration(days: 30));

      store.grade('greetings/1', true, t0); // stays capped at 5
      expect(store.stateFor('greetings/1')!.box, 5);
    });

    test('"Again" restarts at box 1 after 10 minutes', () async {
      final store = PracticeStore(await freshPrefs())..load();
      final t0 = DateTime(2026, 10, 26, 9);
      store.grade('numbers/2', true, t0);
      store.grade('numbers/2', false, t0);
      final card = store.stateFor('numbers/2')!;
      expect(card.box, 1);
      expect(card.due.difference(t0), PracticeStore.againIn);
      // A graded card is no longer due today.
      expect(store.isDue('numbers/2', t0.add(const Duration(minutes: 1))),
          isFalse);
      expect(store.isDue('numbers/2', t0.add(const Duration(minutes: 11))),
          isTrue);
    });

    test('schedule survives a restart (persisted under practice_v1)',
        () async {
      final prefs = await freshPrefs();
      final store = PracticeStore(prefs)..load();
      store.grade('people/1', true);
      store.grade('feelings/2', false);

      // New store instance over the same prefs = app restart.
      final reloaded = PracticeStore(prefs)..load();
      expect(reloaded.stateFor('people/1')?.box, 2);
      expect(reloaded.stateFor('feelings/2')?.box, 1);
      expect(
        reloaded.stateFor('people/1')?.due,
        store.stateFor('people/1')?.due,
      );
    });

    test('nextDue reports the earliest scheduled review', () async {
      final store = PracticeStore(await freshPrefs())..load();
      final t0 = DateTime(2026, 10, 26, 9);
      store.grade('a/1', false, t0); // due t0 + 10m
      store.grade('b/1', true, t0); // due t0 + 3d
      final next = store.nextDue(['a/1', 'b/1', 'unseen/1']);
      expect(next, t0.add(PracticeStore.againIn));
      // All-unseen deck has nothing scheduled yet.
      expect(store.nextDue(['x/1']), isNull);
    });

    test('corrupt payload is discarded without crashing', () async {
      SharedPreferences.setMockInitialValues({
        PracticeStore.prefsKey: 'not json at all {{{',
      });
      final prefs = await SharedPreferences.getInstance();
      final store = PracticeStore(prefs)..load();
      expect(store.dueCount(['greetings/1']), 1); // fresh start
      store.grade('greetings/1', true); // and it can write again
      expect(store.stateFor('greetings/1'), isNotNull);
    });
  });
}
