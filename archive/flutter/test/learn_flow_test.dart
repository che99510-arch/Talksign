import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:toksign/core/providers.dart';

/// End-to-end walk-through of the Learn module exactly as a user moves
/// through it: home → unit → lesson → play the sign sequence, then the
/// flashcard quiz (reveal → grade).
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  /// The default test viewport (800×600) hides list items below the fold;
  /// grow it so the full Learn pages are laid out and hit-testable.
  void enlargeViewport(WidgetTester tester) {
    tester.view.physicalSize = const Size(1200, 8000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
  }

  Future<Widget> harness() async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    return ProviderScope(
      overrides: [sharedPrefsProvider.overrideWithValue(prefs)],
      child: const MaterialApp(home: LearnScreen()),
    );
  }

  testWidgets('Learn home lists the practice card and all 8 units',
      (tester) async {
    enlargeViewport(tester);
    await tester.pumpWidget(await harness());
    await tester.pumpAndSettle();

    expect(find.text('Learn BSL'), findsOneWidget);
    // All 26 lessons are unseen → every card is due.
    expect(find.text('Practice — 26 cards due'), findsOneWidget);
    for (final unit in [
      'Fingerspelling alphabet',
      'Greetings & introductions',
      'Numbers 1–10',
      'People & family',
      'Feelings & states',
      'Asking questions',
      'Keeping the conversation going',
      'International Sign',
    ]) {
      expect(find.text(unit), findsOneWidget, reason: 'unit "$unit" listed');
    }
  });

  testWidgets('unit → lesson → play sign sequence', (tester) async {
    enlargeViewport(tester);
    await tester.pumpWidget(await harness());
    await tester.pumpAndSettle();

    // Open the greetings unit.
    await tester.tap(find.text('Greetings & introductions'));
    await tester.pumpAndSettle();

    // Practice-this-unit badge + embedded source playlist card.
    expect(find.text('Practice this unit — 5 due'), findsOneWidget);
    expect(
      find.text('Watch the full playlist — Beginner ASL Course'),
      findsOneWidget,
    );

    // Open lesson 1.
    await tester.tap(find.text('Say hello'));
    await tester.pumpAndSettle();
    expect(find.text('Play sequence'), findsOneWidget);
    expect(find.text('HELLO'), findsOneWidget);

    // Play: the button locks while the step plays, then returns.
    await tester.tap(find.text('Play sequence'));
    await tester.pump();
    expect(find.text('Playing…'), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 900));
    await tester.pumpAndSettle();
    expect(find.text('Play sequence'), findsOneWidget);
    expect(find.text('HELLO'), findsOneWidget);
  });

  testWidgets('alphabet lesson renders the A–Z rhythm trainer',
      (tester) async {
    enlargeViewport(tester);
    await tester.pumpWidget(await harness());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Fingerspelling alphabet'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Letters A–Z'));
    await tester.pumpAndSettle();

    expect(find.text('Run A–Z rhythm'), findsOneWidget);
    expect(find.text('A'), findsOneWidget);
    expect(find.text('Z'), findsOneWidget);

    await tester.tap(find.text('Run A–Z rhythm'));
    await tester.pump();
    expect(find.text('Stop rhythm'), findsOneWidget);
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.text('Stop rhythm'));
    await tester.pump();
    expect(find.text('Run A–Z rhythm'), findsOneWidget);
  });

  testWidgets('practice quiz: reveal answer, grade, advance, finish card',
      (tester) async {
    enlargeViewport(tester);
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    await tester.pumpWidget(ProviderScope(
      overrides: [sharedPrefsProvider.overrideWithValue(prefs)],
      child: const MaterialApp(home: PracticeScreen()),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Practice'), findsOneWidget);
    expect(find.text('1 / 26'), findsOneWidget);

    // Front of card 1 (alphabet lesson).
    expect(find.text('Letters A–Z'), findsOneWidget);
    expect(find.text('Reveal answer'), findsOneWidget);

    await tester.tap(find.text('Reveal answer'));
    await tester.pumpAndSettle();
    expect(
      find.textContaining('Fingerspelling lesson'),
      findsOneWidget,
    );

    // Grade it → advances to card 2.
    await tester.tap(find.text('Got it'));
    await tester.pumpAndSettle();
    expect(find.text('2 / 26'), findsOneWidget);
    expect(find.text('Say hello'), findsOneWidget);

    // The grade was recorded: unit badge now shows one fewer due card.
    final store = prefs.getString('practice_v1') ?? '';
    expect(store.contains('alphabet/1'), isTrue);

    // Flush any zero-delay entrance timers before teardown.
    await tester.pump(const Duration(seconds: 1));
  });
}
