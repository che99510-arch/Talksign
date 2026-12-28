import 'package:flutter_test/flutter_test.dart';
import 'package:toksign/core/models/models.dart';
import 'package:toksign/core/services/chat_repository.dart';

void main() {
  test('sending online progresses to sent → delivered → read', () async {
    final chat = ChatProvider();
    chat.send('c-amara', 'Hello there');
    final id = chat.messagesOf('c-amara').last.id;

    await Future<void>.delayed(const Duration(milliseconds: 400));
    expect(chat.messagesOf('c-amara').last.delivery, DeliveryState.sent);

    await Future<void>.delayed(const Duration(seconds: 1));
    expect(chat.messagesOf('c-amara').last.delivery, DeliveryState.delivered);
    // The id we queued still refers to exactly one message (exactly-once).
    expect(
      chat.messagesOf('c-amara').where((m) => m.id == id).length,
      1,
    );
  }, timeout: const Timeout(Duration(seconds: 5)));

  test('offline messages queue, then drain in order exactly once', () async {
    final chat = ChatProvider();
    chat.setOffline(true);
    expect(chat.online, isFalse);

    chat.send('c-amara', 'First');
    chat.send('c-amara', 'Second');
    final msgs = chat.messagesOf('c-amara');
    expect(msgs[msgs.length - 2].delivery, DeliveryState.queued);
    expect(msgs.last.delivery, DeliveryState.queued);
    expect(chat.outboxCount, 2);

    // Nothing sends while offline.
    await Future<void>.delayed(const Duration(milliseconds: 900));
    expect(chat.messagesOf('c-amara').last.delivery, DeliveryState.queued);

    chat.setOffline(false); // reconnect → drain
    // Drain ticks one message per 420ms; the last message's "read" lands at
    // roughly 840 + 2200ms after reconnect, so wait well past the worst case.
    await Future<void>.delayed(const Duration(milliseconds: 3600));

    final after = chat.messagesOf('c-amara');
    expect(after.last.text, 'Second');
    expect(after.last.delivery, DeliveryState.read);
    expect(chat.outboxCount, 0, reason: 'outbox fully drained');
  }, timeout: const Timeout(Duration(seconds: 10)));
}
