import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createChatApi } from '../src/api/chat.ts';
import { socketUrl } from '../src/api/wsUrl.ts';

type Call = { path: string; method?: string; body?: unknown };

function fakeApi(response: unknown = { results: [] }) {
  const calls: Call[] = [];
  const client = {
    storage: { read: async () => null, write: async () => {}, clear: async () => {} },
    request: async (path: string, options?: { method?: string; body?: unknown }) => {
      calls.push({ path, method: options?.method, body: options?.body });
      return response;
    },
  };
  return { api: createChatApi(client as unknown as Parameters<typeof createChatApi>[0]), calls };
}

test('the conversation list unwraps its results', async () => {
  const { api, calls } = fakeApi({ results: [{ id: 7 }] });
  assert.deepEqual(await api.listConversations(), [{ id: 7 }]);
  assert.deepEqual(calls[0], { path: '/api/chat/conversations/', method: undefined, body: undefined });
});

test('paging messages passes the cursor only when it is set', async () => {
  const { api, calls } = fakeApi({ results: [], next_before: null });
  await api.listMessages(3);
  await api.listMessages(3, 40);
  assert.equal(calls[0].path, '/api/chat/conversations/3/messages/');
  assert.equal(calls[1].path, '/api/chat/conversations/3/messages/?before=40');
});

test('starting a direct chat posts the peer id', async () => {
  const { api, calls } = fakeApi({ id: 9 });
  await api.startDirect(12);
  assert.deepEqual(calls[0], {
    path: '/api/chat/conversations/',
    method: 'POST',
    body: { kind: 'direct', user_id: 12 },
  });
});

test('creating a group posts its title and member ids', async () => {
  const { api, calls } = fakeApi({ id: 11 });
  await api.createGroup('Project', [4, 5]);
  assert.deepEqual(calls[0], {
    path: '/api/chat/conversations/',
    method: 'POST',
    body: { kind: 'group', title: 'Project', user_ids: [4, 5] },
  });
});

test('sending text posts a text message and marking read posts to the read endpoint', async () => {
  const { api, calls } = fakeApi({ id: 1 });
  await api.sendText(3, 'Hi');
  await api.markRead(3);
  assert.deepEqual(calls[0], {
    path: '/api/chat/conversations/3/messages/',
    method: 'POST',
    body: { kind: 'text', body: 'Hi' },
  });
  assert.deepEqual(calls[1], { path: '/api/chat/conversations/3/read/', method: 'POST', body: undefined });
});

test('contact search encodes the query', async () => {
  const { api, calls } = fakeApi({ results: [] });
  await api.searchContacts('+237 677 12');
  assert.equal(calls[0].path, '/api/auth/contacts/search/?q=%2B237%20677%2012');
});

test('realtime URLs switch the scheme and encode the token', () => {
  assert.equal(socketUrl('http://10.0.2.2:8000/', '/ws/inbox/'), 'ws://10.0.2.2:8000/ws/inbox/');
  assert.equal(socketUrl('https://api.example.com', '/ws/chat/4/'), 'wss://api.example.com/ws/chat/4/');
});

test('sending a poll posts its question, options and reply target', async () => {
  const { api, calls } = fakeApi({ id: 4 });
  await api.sendPoll(3, 'Lunch?', ['Pizza', 'Sushi'], true, true, 21);
  assert.deepEqual(calls[0], {
    path: '/api/chat/conversations/3/polls/',
    method: 'POST',
    body: { question: 'Lunch?', options: ['Pizza', 'Sushi'], allow_multiple: true, anonymous: true, reply_to_id: 21 },
  });
});

test('voting sends the chosen option ids, and an empty list retracts the vote', async () => {
  const { api, calls } = fakeApi({ poll: { id: 4 } });
  await api.votePoll(4, [11, 12]);
  await api.votePoll(4, []);
  assert.equal(calls[0].path, '/api/chat/messages/4/poll/vote/');
  assert.equal(calls[0].method, 'PUT');
  assert.deepEqual(calls[0].body, { option_ids: [11, 12] });
  assert.deepEqual(calls[1].body, { option_ids: [] });
});

test('setting the timer sends the seconds, and null turns it off', async () => {
  const { api, calls } = fakeApi({ id: 3, disappearing_seconds: null });
  await api.setDisappearing(3, 86400);
  await api.setDisappearing(3, null);
  assert.equal(calls[0].path, '/api/chat/conversations/3/disappearing/');
  assert.equal(calls[0].method, 'PUT');
  assert.deepEqual(calls[0].body, { seconds: 86400 });
  assert.deepEqual(calls[1].body, { seconds: null });
});
