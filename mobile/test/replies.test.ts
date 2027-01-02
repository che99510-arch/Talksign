import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { Conversation } from '../src/api/types.ts';
import { REPLY_PREVIEW_MAX, replyPreviewText, replySenderName, truncatePreview } from '../src/chat/replies.ts';

test('previews describe each kind of message', () => {
  assert.equal(replyPreviewText({ kind: 'text', body: 'Lunch at noon?' }), 'Lunch at noon?');
  assert.equal(replyPreviewText({ kind: 'aac_speech', body: 'I need a break' }), 'I need a break');
  assert.equal(replyPreviewText({ kind: 'sign_video', body: '' }), 'Sign clip');
  assert.equal(replyPreviewText({ kind: 'sign_video', body: 'Where is the bus stop' }), 'Sign clip: Where is the bus stop');
  assert.equal(replyPreviewText({ kind: 'voice_note', body: '' }), 'Voice note');
});

test('long and multi-line previews are shortened to one line', () => {
  assert.equal(truncatePreview('one\n\ntwo   three'), 'one two three');
  const long = 'a'.repeat(REPLY_PREVIEW_MAX + 20);
  const shortened = truncatePreview(long);
  assert.equal(Array.from(shortened).length, REPLY_PREVIEW_MAX);
  assert.ok(shortened.endsWith('…'));
});

test('emoji are not split when a preview is shortened', () => {
  const shortened = truncatePreview('😀'.repeat(REPLY_PREVIEW_MAX + 5));
  assert.equal(Array.from(shortened).length, REPLY_PREVIEW_MAX);
  assert.ok(!shortened.includes('�'));
});

test('sender names read as You, the member name, or Member when unknown', () => {
  const conversation = {
    members: [
      { id: 1, display_name: 'Alice', is_admin: true },
      { id: 2, display_name: 'Bob', is_admin: false },
      { id: 3, display_name: '', is_admin: false },
    ],
  } as unknown as Conversation;
  assert.equal(replySenderName(conversation, 1, 1), 'You');
  assert.equal(replySenderName(conversation, 2, 1), 'Bob');
  assert.equal(replySenderName(conversation, 3, 1), 'Member');
  assert.equal(replySenderName(conversation, 99, 1), 'Member');
});
