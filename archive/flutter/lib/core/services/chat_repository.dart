import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';

import '../models/models.dart';
import 'mock_data.dart';

/// Offline-first chat with the outbox pattern from blueprint 4.4:
/// messages always append locally, then drain in order exactly once when
/// the (simulated) connection returns.
class ChatProvider extends ChangeNotifier {
  ChatProvider() {
    _seed();
  }

  final Map<String, List<Message>> _messages = {};
  final Map<String, Conversation> _conversations = {};
  final List<String> _outbox = [];
  Timer? _drainTimer;

  bool get online => !_offline;
  bool _offline = false;

  Map<String, Conversation> get conversations =>
      Map.unmodifiable(_conversations);
  List<String> get outboxIds => List.unmodifiable(_outbox);
  int get outboxCount => _outbox.length;

  void _seed() {
    final now = DateTime.now();
    final seed = <(Conversation, List<Message>)>[
      (
        Conversation(
          id: 'c-amara',
          peer: MockData.amara,
          title: 'Amara Okoye',
          lastPreview: 'See you in the demo call',
          lastAt: now.subtract(const Duration(minutes: 38)),
          unread: 2,
        ),
        [
          Message(
            id: 'm1',
            conversationId: 'c-amara',
            senderId: 'amara',
            text: 'Hello! Ready to test the interpreter panel today?',
            at: now.subtract(const Duration(minutes: 42)),
            delivery: DeliveryState.read,
          ),
          Message(
            id: 'm2',
            conversationId: 'c-amara',
            senderId: 'me',
            text: 'Yes — I can join in five minutes.',
            at: now.subtract(const Duration(minutes: 40)),
            delivery: DeliveryState.read,
            isMine: true,
          ),
          Message(
            id: 'm3',
            conversationId: 'c-amara',
            senderId: 'amara',
            text: 'See you in the demo call',
            at: now.subtract(const Duration(minutes: 38)),
            delivery: DeliveryState.delivered,
          ),
        ],
      ),
      (
        Conversation(
          id: 'c-tunde',
          peer: MockData.tunde,
          title: 'Tunde Ekwe',
          lastPreview: 'I will speak in short sentences',
          lastAt: now.subtract(const Duration(hours: 3)),
          unread: 0,
        ),
        [
          Message(
            id: 'm4',
            conversationId: 'c-tunde',
            senderId: 'tunde',
            text: 'I will speak in short sentences',
            at: now.subtract(const Duration(hours: 3)),
            delivery: DeliveryState.read,
          ),
        ],
      ),
      (
        Conversation(
          id: 'c-grace',
          peer: MockData.grace,
          title: 'Grace Mbah',
          lastPreview: 'Quick phrases are helping a lot',
          lastAt: now.subtract(const Duration(days: 1, hours: 2)),
          unread: 0,
        ),
        [
          Message(
            id: 'm5',
            conversationId: 'c-grace',
            senderId: 'grace',
            text: 'Quick phrases are helping a lot',
            at: now.subtract(const Duration(days: 1, hours: 2)),
            delivery: DeliveryState.read,
          ),
        ],
      ),
    ];
    for (final (c, ms) in seed) {
      _conversations[c.id] = c;
      _messages[c.id] = ms;
    }
  }

  List<Message> messagesOf(String conversationId) {
    final list = _messages[conversationId] ?? const <Message>[];
    return List.unmodifiable(list);
  }

  void openConversation(String id) {
    final c = _conversations[id];
    if (c != null && c.unread > 0) {
      _conversations[id] = _copyConv(c, unread: 0);
      notifyListeners();
    }
  }

  void refresh() => notifyListeners();

  /// Sends with the full offline contract: append → queue → drain in
  /// order, exactly once (idempotent by client-generated message id).
  void send(String conversationId, String text, {String? id}) {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;
    final msgId = id ??
        'out-${DateTime.now().microsecondsSinceEpoch}-'
            '${rng.nextInt(999999)}';
    final msg = Message(
      id: msgId,
      conversationId: conversationId,
      senderId: 'me',
      text: trimmed,
      at: DateTime.now(),
      delivery: _offline ? DeliveryState.queued : DeliveryState.sending,
      isMine: true,
    );
    _messages.putIfAbsent(conversationId, () => []).add(msg);
    _touchConversation(conversationId, trimmed);
    if (_offline) {
      if (!_outbox.contains(msgId)) _outbox.add(msgId);
    } else {
      _simulateJourney(msg);
    }
    notifyListeners();
  }

  final Random rng = Random(7);

  /// Simulated delivery pipeline: sending → sent → delivered → read.
  void _simulateJourney(Message msg) {
    _patch(msg.id, DeliveryState.sent, after: const Duration(milliseconds: 240));
    _patch(msg.id, DeliveryState.delivered,
        after: const Duration(milliseconds: 900));
    _patch(msg.id, DeliveryState.read, after: const Duration(milliseconds: 2200));
  }

  void _patch(String id, DeliveryState delivery, {required Duration after}) {
    Timer(after, () {
      for (final list in _messages.values) {
        for (var i = 0; i < list.length; i++) {
          if (list[i].id == id && list[i].delivery.index < delivery.index) {
            list[i] = list[i].copyWith(delivery: delivery);
            _touchConversation(list[i].conversationId, list[i].text);
            notifyListeners();
            return;
          }
        }
      }
    });
  }

  void _touchConversation(String id, String preview) {
    final c = _conversations[id];
    if (c == null) return;
    _conversations[id] = _copyConv(c, lastPreview: preview, lastAt: DateTime.now());
  }

  Conversation _copyConv(
    Conversation c, {
    String? lastPreview,
    DateTime? lastAt,
    int? unread,
  }) =>
      Conversation(
        id: c.id,
        peer: c.peer,
        title: c.title,
        lastPreview: lastPreview ?? c.lastPreview,
        lastAt: lastAt ?? c.lastAt,
        unread: unread ?? c.unread,
        isGroup: c.isGroup,
      );

  // ---- Connectivity (demo switch; real code: connectivity_plus) -----------

  void setOffline(bool offline) {
    if (_offline == offline) return;
    _offline = offline;
    if (offline) {
      // Everything not delivered yet joins the outbox in order.
      for (final list in _messages.values) {
        for (final m in list) {
          if (m.isMine &&
              (m.delivery == DeliveryState.sending ||
                  m.delivery == DeliveryState.failed)) {
            _patch(m.id, DeliveryState.queued, after: Duration.zero);
            if (!_outbox.contains(m.id)) _outbox.add(m.id);
          }
        }
      }
    } else {
      _drainOutbox();
    }
    notifyListeners();
  }

  void _drainOutbox() {
    _drainTimer?.cancel();
    _drainTimer = Timer.periodic(const Duration(milliseconds: 420), (t) {
      if (_outbox.isEmpty) {
        t.cancel();
        return;
      }
      final id = _outbox.removeAt(0); // strictly in-order
      for (final list in _messages.values) {
        final i = list.indexWhere((m) => m.id == id);
        if (i >= 0) {
          // Idempotency: an already-sent message is never re-sent.
          if (list[i].delivery.index < DeliveryState.sent.index) {
            _simulateJourney(list[i]);
          }
          break;
        }
      }
      notifyListeners();
    });
  }

  @override
  void dispose() {
    _drainTimer?.cancel();
    super.dispose();
  }
}
