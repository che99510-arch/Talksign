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
    json: { email: `e2e-disappear-${stamp}-${label}@example.com`, password, full_name: `Timer ${label}` },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const token = res.data.access as string;
  const patched = await call('PATCH', '/api/auth/me/', { token, json: { discoverable: true } });
  assert.equal(patched.status, 200, JSON.stringify(patched.data));
  return { id: res.data.user.id as number, token };
}

const alice: Account = { id: 0, token: '' };
const bob: Account = { id: 0, token: '' };
const dave: Account = { id: 0, token: '' };
const erin: Account = { id: 0, token: '' };
let groupId = 0;
let directId = 0;

const setTimer = (who: Account, conversationId: number, seconds: number | null) =>
  call('PUT', `/api/chat/conversations/${conversationId}/disappearing/`, { token: who.token, json: { seconds } });

test('setup: alice, bob, dave and erin, a group led by alice, and a direct chat with bob', async () => {
  Object.assign(alice, await account('alice'));
  Object.assign(bob, await account('bob'));
  Object.assign(dave, await account('dave'));
  Object.assign(erin, await account('erin'));

  const group = await call('POST', '/api/chat/conversations/', {
    token: alice.token,
    json: { kind: 'group', title: 'Timer crew', user_ids: [bob.id, dave.id] },
  });
  assert.equal(group.status, 201, JSON.stringify(group.data));
  groupId = group.data.id;

  const direct = await call('POST', '/api/chat/conversations/', {
    token: alice.token,
    json: { kind: 'direct', user_id: bob.id },
  });
  assert.equal(direct.status, 201, JSON.stringify(direct.data));
  directId = direct.data.id;
});

test('a new conversation has no disappearing timer', async () => {
  const res = await call('GET', `/api/chat/conversations/${groupId}/`, { token: alice.token });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.disappearing_seconds, null);
});

test('an admin turns the timer on and every member sees it', async () => {
  const res = await setTimer(alice, groupId, 86400);
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.disappearing_seconds, 86400);

  const seen = await call('GET', `/api/chat/conversations/${groupId}/`, { token: bob.token });
  assert.equal(seen.data.disappearing_seconds, 86400);
});

test('a group member cannot change the timer', async () => {
  const res = await setTimer(bob, groupId, null);
  assert.equal(res.status, 403, JSON.stringify(res.data));
});

test('someone outside the group cannot see or change its timer', async () => {
  const res = await setTimer(erin, groupId, null);
  assert.equal(res.status, 404, JSON.stringify(res.data));
});

test('only the offered timers are accepted', async () => {
  const res = await setTimer(alice, groupId, 3600);
  assert.equal(res.status, 400, JSON.stringify(res.data));
  const after = await call('GET', `/api/chat/conversations/${groupId}/`, { token: alice.token });
  assert.equal(after.data.disappearing_seconds, 86400);
});

test('either person in a direct chat can set the timer', async () => {
  const byBob = await setTimer(bob, directId, 604800);
  assert.equal(byBob.status, 200, JSON.stringify(byBob.data));
  assert.equal(byBob.data.disappearing_seconds, 604800);

  const byAlice = await setTimer(alice, directId, 7776000);
  assert.equal(byAlice.status, 200, JSON.stringify(byAlice.data));
  assert.equal(byAlice.data.disappearing_seconds, 7776000);
});

test('turning the timer off returns it to null for everyone', async () => {
  const res = await setTimer(alice, groupId, null);
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.disappearing_seconds, null);
  const seen = await call('GET', `/api/chat/conversations/${groupId}/`, { token: bob.token });
  assert.equal(seen.data.disappearing_seconds, null);
});
