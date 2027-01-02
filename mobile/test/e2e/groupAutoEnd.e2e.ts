import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:8000';
const stamp = Date.now();
const password = 'Correct-horse-battery-9';
const WINDOW_SECONDS = Number(process.env.E2E_ALONE_SECONDS ?? '3');
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
    json: { email: `e2e-autoend-${stamp}-${label}@example.com`, password, full_name: `Autoend ${label}` },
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
let groupId = 0;
let callId = 0;

test('setup: alice and bob share a group', async () => {
  Object.assign(alice, await account('alice'));
  Object.assign(bob, await account('bob'));
  Object.assign(carol, await account('carol'));
  const group = await call('POST', '/api/chat/conversations/', {
    token: alice.token,
    json: { kind: 'group', title: 'Window crew', user_ids: [bob.id, carol.id] },
  });
  assert.equal(group.status, 201, JSON.stringify(group.data));
  groupId = group.data.id;
});

test('a call stays open while two people are in it and is not ended early once the other person leaves', async () => {
  const start = await call('POST', '/api/calls/group/', {
    token: alice.token,
    json: { conversation_id: groupId, media: 'audio' },
  });
  assert.equal(start.status, 201, JSON.stringify(start.data));
  callId = start.data.id;

  const joined = await call('POST', `/api/calls/group/${callId}/join/`, { token: bob.token });
  assert.equal(joined.status, 200, JSON.stringify(joined.data));

  await pause((WINDOW_SECONDS + 1) * 1000);
  const stillTwo = await call('GET', '/api/calls/group/', { token: alice.token });
  assert.ok(stillTwo.data.results.some((item: Json) => item.id === callId), 'call should still be live with two people');

  const left = await call('POST', `/api/calls/group/${callId}/leave/`, { token: bob.token });
  assert.equal(left.status, 200, JSON.stringify(left.data));

  const justAlone = await call('GET', '/api/calls/group/', { token: alice.token });
  assert.ok(justAlone.data.results.some((item: Json) => item.id === callId), 'alone for less than the window');
});

test('the starter alone past the window gets the call ended and can place a direct call again', async () => {
  await pause((WINDOW_SECONDS + 1) * 1000);

  const listed = await call('GET', '/api/calls/group/', { token: alice.token });
  assert.ok(!listed.data.results.some((item: Json) => item.id === callId), 'call should have ended');

  const detail = await call('GET', `/api/calls/group/${callId}/`, { token: alice.token });
  assert.equal(detail.status, 200, JSON.stringify(detail.data));
  assert.equal(detail.data.status, 'ended');
  assert.ok(detail.data.ended_at, 'ended_at should be set');
  assert.ok(detail.data.participants.every((p: Json) => p.left_at), 'everyone should be marked as left');

  const direct = await call('POST', '/api/calls/', {
    token: alice.token,
    json: { callee_id: bob.id, media: 'audio' },
  });
  assert.equal(direct.status, 201, JSON.stringify(direct.data));
});
