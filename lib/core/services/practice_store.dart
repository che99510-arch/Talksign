import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// A card's scheduling state. Boxes run 1–5; box 1 means "due again soon".
class CardState {
  const CardState({required this.box, required this.due});
  final int box;
  final DateTime due;

  Map<String, dynamic> toJson() => {'box': box, 'due': due.toIso8601String()};

  factory CardState.fromJson(Map<String, dynamic> json) => CardState(
        box: (json['box'] as num?)?.toInt() ?? 1,
        due: DateTime.parse(json['due'] as String),
      );
}

/// Leitner-box spaced repetition over curriculum lessons (the flashcard
/// practice that pairs with the Learn module).
///
/// * "Again"  → box 1, due in 10 minutes (you will see it before the
///   session ends in normal use).
/// * "Got it" → next box, due in 1d → 3d → 7d → 21d → 30d.
///
/// A lesson never practiced counts as due — beginners always have
/// something waiting. State persists across restarts under `practice_v1`.
class PracticeStore extends ChangeNotifier {
  PracticeStore(this._prefs);

  static const String prefsKey = 'practice_v1';
  static const Duration againIn = Duration(minutes: 10);
  static const List<Duration> boxIntervals = [
    Duration(days: 1),
    Duration(days: 3),
    Duration(days: 7),
    Duration(days: 21),
    Duration(days: 30),
  ];

  final SharedPreferences _prefs;
  final Map<String, CardState> _cards = {};

  void load() {
    final raw = _prefs.getString(prefsKey);
    if (raw == null || raw.isEmpty) return;
    try {
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      for (final e in decoded.entries) {
        _cards[e.key] = CardState.fromJson(
          Map<String, dynamic>.from(e.value as Map),
        );
      }
    } catch (_) {
      // Corrupt payload: start fresh rather than crash practice.
      _cards.clear();
    }
  }

  void _save() {
    final payload = {
      for (final e in _cards.entries) e.key: e.value.toJson(),
    };
    _prefs.setString(prefsKey, jsonEncode(payload));
  }

  CardState? stateFor(String id) => _cards[id];

  /// Unseen cards are always due; seen cards are due once `due` passes.
  bool isDue(String id, [DateTime? now]) {
    final card = _cards[id];
    if (card == null) return true;
    return !card.due.isAfter(now ?? DateTime.now());
  }

  /// Number of due cards out of `allIds` (unseen included).
  int dueCount(Iterable<String> allIds, [DateTime? now]) {
    var n = 0;
    for (final id in allIds) {
      if (isDue(id, now)) n++;
    }
    return n;
  }

  /// The next due date among unseen/due cards (for the "all caught up"
  /// empty state), or null when nothing is scheduled at all.
  DateTime? nextDue(Iterable<String> allIds) {
    DateTime? soonest;
    for (final id in allIds) {
      final card = _cards[id];
      if (card == null) continue; // unseen → due now, not "later"
      if (soonest == null || card.due.isBefore(soonest)) soonest = card.due;
    }
    return soonest;
  }

  /// Grade a card. `gotIt` advances a box; otherwise the card restarts at
  /// box 1 after the short "again" interval.
  void grade(String id, bool gotIt, [DateTime? now]) {
    final n = now ?? DateTime.now();
    final old = _cards[id]?.box ?? 1;
    final box = gotIt ? (old + 1).clamp(1, 5) : 1;
    final due = gotIt
        ? n.add(boxIntervals[(box - 1).clamp(0, boxIntervals.length - 1)])
        : n.add(againIn);
    _cards[id] = CardState(box: box, due: due);
    _save();
    notifyListeners();
  }

  /// Test seam: wipe all scheduling state.
  void reset() {
    _cards.clear();
    _prefs.remove(prefsKey);
    notifyListeners();
  }
}
