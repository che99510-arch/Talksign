import { test } from 'node:test';
import assert from 'node:assert/strict';

import { notificationTarget } from '../src/notifications/target.ts';

test('a message notification opens its conversation', () => {
  assert.deepEqual(notificationTarget({ type: 'message', conversation_id: 42 }), {
    kind: 'conversation',
    conversationId: 42,
  });
});

test('a call notification opens the calls tab', () => {
  assert.deepEqual(notificationTarget({ type: 'call', call_id: 7 }), { kind: 'call' });
});

test('a group call notification opens the group conversation where the call banner is', () => {
  assert.deepEqual(notificationTarget({ type: 'group_call', call_id: 9, conversation_id: 42 }), {
    kind: 'conversation',
    conversationId: 42,
  });
});

test('a message notification without a numeric conversation id is ignored', () => {
  assert.equal(notificationTarget({ type: 'message', conversation_id: '42' }), null);
  assert.equal(notificationTarget({ type: 'message' }), null);
});

test('unknown or missing payloads are ignored', () => {
  assert.equal(notificationTarget({ type: 'promo' }), null);
  assert.equal(notificationTarget(null), null);
  assert.equal(notificationTarget('message'), null);
  assert.equal(notificationTarget(undefined), null);
});
