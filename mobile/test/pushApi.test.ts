import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createAccountApi } from '../src/api/accounts.ts';

type Call = { path: string; method?: string; body?: unknown };

function fakeApi() {
  const calls: Call[] = [];
  const client = {
    storage: { read: async () => null, write: async () => {}, clear: async () => {} },
    request: async (path: string, options?: { method?: string; body?: unknown }) => {
      calls.push({ path, method: options?.method, body: options?.body });
      return undefined;
    },
  };
  return { api: createAccountApi(client as unknown as Parameters<typeof createAccountApi>[0]), calls };
}

test('registering a push token posts the token and platform to the account endpoint', async () => {
  const { api, calls } = fakeApi();
  await api.registerPushToken('ExponentPushToken[abc]', 'android');
  assert.deepEqual(calls[0], {
    path: '/api/auth/push-tokens/',
    method: 'POST',
    body: { token: 'ExponentPushToken[abc]', platform: 'android' },
  });
});

test('removing a push token sends the token on the same endpoint', async () => {
  const { api, calls } = fakeApi();
  await api.removePushToken('ExponentPushToken[abc]');
  assert.deepEqual(calls[0], {
    path: '/api/auth/push-tokens/',
    method: 'DELETE',
    body: { token: 'ExponentPushToken[abc]' },
  });
});
