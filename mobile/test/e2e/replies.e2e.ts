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
    json: { email: `e2e-reply-${stamp}-${label}@example.com`, password, full_name: `Reply ${label}` },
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
const dave: Account = { id: 0, token: '' };
let directId = 0;
let lunchId = 0;
let replyId = 0;
let groupId = 0;
let secretId = 0;

const listFor = (who: Account, conversation: number) =>
  call('GET', `/api/chat/conversations/${conversation}/messages/`, { token: who.token });

test('setup: alice sends a message to bob', async () => {
  Object.assign(alice, await account('alice'));
  Object.assign(bob, await account('bob'));
  Object.assign(carol, await account('carol'));
  Object.assign(dave, await account('dave'));

  const direct = await call('POST', '/api/chat/conversations/', {
    token: alice.token,
    json: { kind: 'direct', user_id: bob.id },
  });
  assert.ok(direct.status === 200 || direct.status === 201, JSON.stringify(direct.data));
  directId = direct.data.id;

  const sent = await call('POST', `/api/chat/conversations/${directId}/messages/`, {
    token: alice.token,
    json: { kind: 'text', body: 'Lunch at noon?' },
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.data));
  lunchId = sent.data.id;
  assert.equal(sent.data.reply_to_id, null);
  assert.equal(sent.data.reply_to, null);
});

test('bob replies and the reply carries a preview of the original', async () => {
  const res = await call('POST', `/api/chat/conversations/${directId}/messages/`, {
    token: bob.token,
    json: { kind: 'text', body: 'Yes, see you there', reply_to_id: lunchId },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  replyId = res.data.id;
  assert.equal(res.data.reply_to_id, lunchId);
  assert.deepEqual(res.data.reply_to, { id: lunchId, sender_id: alice.id, kind: 'text', body: 'Lunch at noon?' });
});

test('alice sees the same preview when she loads the thread', async () => {
  const list = await listFor(alice, directId);
  assert.equal(list.status, 200, JSON.stringify(list.data));
  const reply = list.data.results.find((m: Json) => m.id === replyId);
  assert.equal(reply.reply_to.body, 'Lunch at noon?');
  assert.equal(reply.reply_to.sender_id, alice.id);
});

test('a reply must point at a message in the same conversation', async () => {
  const elsewhere = await call('POST', '/api/chat/conversations/', {
    token: carol.token,
    json: { kind: 'direct', user_id: alice.id },
  });
  const outside = await call('POST', `/api/chat/conversations/${elsewhere.data.id}/messages/`, {
    token: carol.token,
    json: { kind: 'text', body: 'Private to carol and alice' },
  });
  assert.equal(outside.status, 201, JSON.stringify(outside.data));

  const res = await call('POST', `/api/chat/conversations/${directId}/messages/`, {
    token: bob.token,
    json: { kind: 'text', body: 'Quoting you', reply_to_id: outside.data.id },
  });
  assert.equal(res.status, 400, JSON.stringify(res.data));
  assert.ok('reply_to_id' in res.data);
});

test('a non-member cannot post a reply in the conversation', async () => {
  const res = await call('POST', `/api/chat/conversations/${directId}/messages/`, {
    token: carol.token,
    json: { kind: 'text', body: 'Gatecrashing', reply_to_id: lunchId },
  });
  assert.equal(res.status, 404, JSON.stringify(res.data));
});

test('people added later see no preview of messages from before they joined', async () => {
  const group = await call('POST', '/api/chat/conversations/', {
    token: alice.token,
    json: { kind: 'group', title: 'Plans', user_ids: [bob.id, carol.id] },
  });
  assert.equal(group.status, 201, JSON.stringify(group.data));
  groupId = group.data.id;

  const secret = await call('POST', `/api/chat/conversations/${groupId}/messages/`, {
    token: alice.token,
    json: { kind: 'text', body: 'Secret plan' },
  });
  assert.equal(secret.status, 201, JSON.stringify(secret.data));
  secretId = secret.data.id;

  const added = await call('POST', `/api/chat/conversations/${groupId}/members/`, {
    token: alice.token,
    json: { user_ids: [dave.id] },
  });
  assert.equal(added.status, 200, JSON.stringify(added.data));

  const quote = await call('POST', `/api/chat/conversations/${groupId}/messages/`, {
    token: bob.token,
    json: { kind: 'text', body: 'Count me in', reply_to_id: secretId },
  });
  assert.equal(quote.status, 201, JSON.stringify(quote.data));

  const list = await listFor(dave, groupId);
  assert.equal(list.status, 200, JSON.stringify(list.data));
  assert.ok(!list.data.results.some((m: Json) => m.body === 'Secret plan'));
  const reply = list.data.results.find((m: Json) => m.body === 'Count me in');
  assert.equal(reply.reply_to_id, null);
  assert.equal(reply.reply_to, null);

  const attempt = await call('POST', `/api/chat/conversations/${groupId}/messages/`, {
    token: dave.token,
    json: { kind: 'text', body: 'Me too', reply_to_id: secretId },
  });
  assert.equal(attempt.status, 400, JSON.stringify(attempt.data));
});

test('deleting the original leaves replies without a preview', async () => {
  const removed = await call('DELETE', `/api/chat/messages/${lunchId}/`, { token: alice.token });
  assert.equal(removed.status, 204, JSON.stringify(removed.data));

  const list = await listFor(bob, directId);
  const reply = list.data.results.find((m: Json) => m.id === replyId);
  assert.ok(reply, 'the reply itself is kept');
  assert.equal(reply.reply_to_id, null);
  assert.equal(reply.reply_to, null);
});
