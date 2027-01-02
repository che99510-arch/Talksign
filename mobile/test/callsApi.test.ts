import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { ApiClient } from '../src/api/client.ts';
import { createCallApi } from '../src/api/calls.ts';
import { createAiApi } from '../src/api/ai.ts';
import { createAccountApi } from '../src/api/accounts.ts';
import { createChatApi } from '../src/api/chat.ts';

type Call = { path: string; method?: string; body?: unknown };
type Client = ApiClient;

function fakeClient(response: unknown = { results: [] }) {
  const calls: Call[] = [];
  const client = {
    storage: { read: async () => null, write: async () => {}, clear: async () => {} },
    request: async (path: string, options?: { method?: string; body?: unknown }) => {
      calls.push({ path, method: options?.method, body: options?.body });
      return response;
    },
  };
  return { client: client as unknown as Client, calls };
}

test('listing calls unwraps results and filters by direction', async () => {
  const { client, calls } = fakeClient({ results: [{ id: 3 }] });
  const api = createCallApi(client);
  assert.deepEqual(await api.list(), [{ id: 3 }]);
  await api.list({ direction: 'incoming' });
  assert.equal(calls[0].path, '/api/calls/');
  assert.equal(calls[1].path, '/api/calls/?direction=incoming');
});

test('placing a call posts the callee and media type', async () => {
  const { client, calls } = fakeClient({ id: 8 });
  await createCallApi(client).create(12, 'video');
  assert.deepEqual(calls[0], { path: '/api/calls/', method: 'POST', body: { callee_id: 12, media: 'video' } });
});

test('call lifecycle actions hit their endpoints with POST', async () => {
  const { client, calls } = fakeClient({ id: 8 });
  const api = createCallApi(client);
  await api.answer(8);
  await api.decline(8);
  await api.end(8);
  await api.mediaToken(8);
  assert.deepEqual(
    calls.map((call) => [call.path, call.method]),
    [
      ['/api/calls/8/answer/', 'POST'],
      ['/api/calls/8/decline/', 'POST'],
      ['/api/calls/8/end/', 'POST'],
      ['/api/calls/8/media-token/', 'POST'],
    ],
  );
});

test('getting one call uses its detail path', async () => {
  const { client, calls } = fakeClient({ id: 4 });
  await createCallApi(client).get(4);
  assert.deepEqual(calls[0], { path: '/api/calls/4/', method: undefined, body: undefined });
});

test('text to sign posts the phrase to the AI bridge', async () => {
  const { client, calls } = fakeClient({ clips: [], unknown: [] });
  await createAiApi(client).textToSign('hello there');
  assert.deepEqual(calls[0], { path: '/api/ai/text-to-sign/', method: 'POST', body: { text: 'hello there' } });
});

test('deleting an account posts the password to the delete endpoint', async () => {
  const { client, calls } = fakeClient(undefined);
  await createAccountApi(client).deleteAccount('secret-pass');
  assert.deepEqual(calls[0], {
    path: '/api/auth/account/delete/',
    method: 'POST',
    body: { password: 'secret-pass' },
  });
});

test('AAC phrases are sent as aac_speech messages', async () => {
  const { client, calls } = fakeClient({ id: 1 });
  await createChatApi(client).sendAacSpeech(5, 'Thank you');
  assert.deepEqual(calls[0], {
    path: '/api/chat/conversations/5/messages/',
    method: 'POST',
    body: { kind: 'aac_speech', body: 'Thank you' },
  });
});

test('group calls list active calls and start them with the conversation and media', async () => {
  const { client, calls } = fakeClient({ results: [{ id: 5 }] });
  const api = createCallApi(client);
  assert.deepEqual(await api.listGroups(), [{ id: 5 }]);
  await api.startGroup(7, 'audio');
  assert.deepEqual(calls[0], { path: '/api/calls/group/', method: undefined, body: undefined });
  assert.deepEqual(calls[1], {
    path: '/api/calls/group/',
    method: 'POST',
    body: { conversation_id: 7, media: 'audio' },
  });
});

test('group call join, leave, and media token use their endpoints', async () => {
  const { client, calls } = fakeClient({ id: 5 });
  const api = createCallApi(client);
  await api.joinGroup(5);
  await api.leaveGroup(5);
  await api.groupMediaToken(5);
  assert.deepEqual(
    calls.map((call) => [call.path, call.method]),
    [
      ['/api/calls/group/5/join/', 'POST'],
      ['/api/calls/group/5/leave/', 'POST'],
      ['/api/calls/group/5/media-token/', 'POST'],
    ],
  );
});
