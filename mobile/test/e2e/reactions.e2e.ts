import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:8000';
const stamp = Date.now();
const password = 'Correct-horse-battery-9';

type Json = Record<string, any>;

async function call(
  method: string,
  path: string,
  { token, json }: { token?: string; json?: unknown } = {},
): Promise<{ status: number; data: Json }> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: json === undefined ? undefined : JSON.stringify(json),
  });
  const text = await response.text();
  let data: Json = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { status: response.status, data };
}

type Account = { id: number; token: string };

async function account(label: string): Promise<Account> {
  const res = await call('POST', '/api/auth/register/', {
    json: { email: `e2e-react-${stamp}-${label}@example.com`, password, full_name: `React ${label}` },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const token = res.data.access as string;
  const patched = await call('PATCH', '/api/auth/me/', { token, json: { discoverable: true } });
  assert.equal(patched.status, 200, JSON.stringify(patched.data));
  return { id: res.data.user.id as number, token };
}

const alice: Account = { id: 0, token: '' };
const bob: Account = { id: 0, token: '' };
const carol: Account = { id: 0, token: '' };
let conversationId = 0;
let messageId = 0;

const reaction = (who: Account, method: 'PUT' | 'DELETE', json?: unknown) =>
  call(method, `/api/chat/messages/${messageId}/reaction/`, { token: who.token, json });

test('setup: alice sends a message to bob', async () => {
  Object.assign(alice, await account('alice'));
  Object.assign(bob, await account('bob'));
  Object.assign(carol, await account('carol'));

  const direct = await call('POST', '/api/chat/conversations/', {
    token: alice.token,
    json: { kind: 'direct', user_id: bob.id },
  });
  assert.ok(direct.status === 200 || direct.status === 201, JSON.stringify(direct.data));
  conversationId = direct.data.id;

  const sent = await call('POST', `/api/chat/conversations/${conversationId}/messages/`, {
    token: alice.token,
    json: { kind: 'text', body: 'Lunch at noon?' },
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.data));
  messageId = sent.data.id;
  assert.deepEqual(sent.data.reactions, []);
});

test('bob reacts and alice sees the reaction on the message', async () => {
  const res = await reaction(bob, 'PUT', { emoji: '👍' });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.deepEqual(res.data.reactions, [{ user_id: bob.id, emoji: '👍' }]);

  const list = await call('GET', `/api/chat/conversations/${conversationId}/messages/`, { token: alice.token });
  assert.equal(list.status, 200, JSON.stringify(list.data));
  const listed = list.data.results.find((m: Json) => m.id === messageId);
  assert.deepEqual(listed.reactions, [{ user_id: bob.id, emoji: '👍' }]);
});

test('reacting again replaces the earlier emoji', async () => {
  const res = await reaction(bob, 'PUT', { emoji: '😂' });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.deepEqual(res.data.reactions, [{ user_id: bob.id, emoji: '😂' }]);
});

test('an emoji outside the offered set is rejected', async () => {
  const res = await reaction(bob, 'PUT', { emoji: '🎉' });
  assert.equal(res.status, 400, JSON.stringify(res.data));
  assert.ok('emoji' in res.data);
});

test('a non-member cannot react', async () => {
  const res = await reaction(carol, 'PUT', { emoji: '👍' });
  assert.equal(res.status, 404, JSON.stringify(res.data));
});

test('removing a reaction clears it for everyone', async () => {
  const res = await reaction(bob, 'DELETE');
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.deepEqual(res.data.reactions, []);

  const list = await call('GET', `/api/chat/conversations/${conversationId}/messages/`, { token: alice.token });
  const listed = list.data.results.find((m: Json) => m.id === messageId);
  assert.deepEqual(listed.reactions, []);
});
