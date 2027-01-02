import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { ChatMessage, Conversation } from '../src/api/types.ts';
import {
  conversationTitle,
  dayLabel,
  filterConversations,
  formatClock,
  frequentPeers,
  formatDuration,
  listTime,
  mergeMessages,
  messagePreview,
  modeTag,
  receiptFor,
  threadRows,
  withPresence,
} from '../src/chat/format.ts';

const NOW = new Date(2026, 5, 10, 15, 0);

function message(overrides: Partial<ChatMessage> & { id: number }): ChatMessage {
  return {
    conversation_id: 1,
    sender_id: 2,
    mine: false,
    kind: 'text',
    body: 'hello',
    mime_type: '',
    byte_size: null,
    duration_ms: null,
    reactions: [],
    reply_to_id: null,
    reply_to: null,
    poll: null,
    created_at: new Date(2026, 5, 10, 9, 30).toISOString(),
    ...overrides,
  };
}

function conversation(overrides: Partial<Conversation> & { id: number }): Conversation {
  return {
    kind: 'direct',
    title: '',
    description: '',
    icon_url: null,
    created_by_id: null,
    settings: { edit_info_admins_only: false, send_admins_only: false, add_admins_only: false, invite_admins_only: false, approve_new_members: false },
    is_admin: false,
    muted_until: null,
    disappearing_seconds: null,
    participants: [{ id: 2, display_name: 'Amadou', username: null, comm_mode: 'deaf', profile_picture_url: null, online: false }],
    members: [],
    unread_count: 0,
    last_message: null,
    updated_at: NOW.toISOString(),
    created_at: NOW.toISOString(),
    ...overrides,
  };
}

test('a direct chat is titled by the other person and a group by its name', () => {
  assert.equal(conversationTitle(conversation({ id: 1 })), 'Amadou');
  assert.equal(conversationTitle(conversation({ id: 2, kind: 'group', title: 'Project', participants: [] })), 'Project');
});

test('mode tags follow the communication mode', () => {
  assert.equal(modeTag('deaf'), 'Sign');
  assert.equal(modeTag('non_speaking'), 'AAC');
  assert.equal(modeTag('hearing'), 'Hearing');
  assert.equal(modeTag(null), null);
});

test('previews describe each message kind', () => {
  assert.equal(messagePreview(null), 'No messages yet');
  assert.equal(messagePreview(message({ id: 1, body: 'See you' })), 'See you');
  assert.equal(messagePreview(message({ id: 2, kind: 'aac_speech', body: 'I need help' })), 'Quick phrase: I need help');
  assert.equal(messagePreview(message({ id: 3, kind: 'sign_video', duration_ms: 4200 })), 'Video clip • 0:04');
  assert.equal(messagePreview(message({ id: 4, kind: 'voice_note', duration_ms: 65000 })), 'Voice note • 1:05');
});

test('durations and clock times are formatted for display', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatClock(new Date(2026, 5, 10, 14, 5).toISOString()), '2:05 PM');
  assert.equal(formatClock(new Date(2026, 5, 10, 0, 7).toISOString()), '12:07 AM');
});

test('list times show the clock today, Yesterday, a weekday within a week, then the date', () => {
  assert.equal(listTime(new Date(2026, 5, 10, 10, 42).toISOString(), NOW), '10:42 AM');
  assert.equal(listTime(new Date(2026, 5, 9, 23, 0).toISOString(), NOW), 'Yesterday');
  assert.equal(listTime(new Date(2026, 5, 7, 12, 0).toISOString(), NOW), 'Sun');
  assert.equal(listTime(new Date(2026, 4, 1, 12, 0).toISOString(), NOW), 'May 1');
  assert.equal(dayLabel(new Date(2026, 5, 10, 8, 0).toISOString(), NOW), 'Today');
});

test('the list filters by Unread and Groups and by name', () => {
  const list = [
    conversation({ id: 1, unread_count: 2 }),
    conversation({ id: 2, kind: 'group', title: 'Software Project', participants: [] }),
    conversation({ id: 3, participants: [{ id: 9, display_name: 'Therese M.', username: null, comm_mode: null, profile_picture_url: null, online: false }] }),
  ];
  assert.deepEqual(filterConversations(list, 'all', '').map((c) => c.id), [1, 2, 3]);
  assert.deepEqual(filterConversations(list, 'unread', '').map((c) => c.id), [1]);
  assert.deepEqual(filterConversations(list, 'groups', '').map((c) => c.id), [2]);
  assert.deepEqual(filterConversations(list, 'all', '  therese ').map((c) => c.id), [3]);
});

test('frequent contacts are the most recent direct peers, each listed once', () => {
  const peer = (id: number) => ({ id, display_name: `Person ${id}`, username: null, comm_mode: null, profile_picture_url: null, online: false });
  const list = [
    conversation({ id: 1, updated_at: new Date(2026, 5, 1).toISOString(), participants: [peer(2)] }),
    conversation({ id: 2, kind: 'group', title: 'Team', participants: [peer(3)], updated_at: new Date(2026, 5, 9).toISOString() }),
    conversation({ id: 3, updated_at: new Date(2026, 5, 8).toISOString(), participants: [peer(4)] }),
    conversation({ id: 4, updated_at: new Date(2026, 5, 7).toISOString(), participants: [peer(4)] }),
  ];
  assert.deepEqual(frequentPeers(list, 8).map((p) => p.id), [4, 2]);
  assert.deepEqual(frequentPeers(list, 1).map((p) => p.id), [4]);
});

test('a presence update changes only the matching participant', () => {
  const list = [conversation({ id: 1 })];
  const online = withPresence(list, 2, true);
  assert.equal(online[0].participants[0].online, true);
  assert.equal(list[0].participants[0].online, false);
  assert.equal(withPresence(online, 99, false)[0].participants[0].online, true);
  assert.equal(withPresence(online, 2, false)[0].participants[0].online, false);
});

test('merging messages keeps one copy per id in order', () => {
  const merged = mergeMessages(
    [message({ id: 2 }), message({ id: 1, media_url: 'https://x/media' })],
    [message({ id: 2, body: 'edited' }), message({ id: 3 })],
  );
  assert.deepEqual(merged.map((m) => m.id), [1, 2, 3]);
  assert.equal(merged[1].body, 'edited');
  assert.equal(mergeMessages([message({ id: 1, media_url: 'u' })], [message({ id: 1 })])[0].media_url, 'u');
});

test('a sent message is read once the peer has read past it', () => {
  assert.equal(receiptFor(message({ id: 5, mine: true }), 4), 'sent');
  assert.equal(receiptFor(message({ id: 5, mine: true }), 5), 'read');
});

test('the thread puts a day heading above each day, newest first for an inverted list', () => {
  const rows = threadRows(
    [
      message({ id: 1, created_at: new Date(2026, 5, 9, 9, 0).toISOString() }),
      message({ id: 2, created_at: new Date(2026, 5, 10, 9, 0).toISOString() }),
      message({ id: 3, created_at: new Date(2026, 5, 10, 9, 5).toISOString() }),
    ],
    NOW,
  );
  assert.deepEqual(
    rows.map((row) => (row.kind === 'day' ? row.label : row.message.id)),
    [3, 2, 'Today', 1, 'Yesterday'],
  );
});
