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
    json: { email: `e2e-groupcall-${stamp}-${label}@example.com`, password, full_name: `Call ${label}` },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const token = res.data.access as string;
  const patched = await call('PATCH', '/api/auth/me/', { token, json: { discoverable: true } });
  assert.equal(patched.status, 200, JSON.stringify(patched.data));
  return { id: res.data.user.id as number, token };
}

const labels = ['alice', 'bob', 'dave', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'erin'];
const who: Record<string, Account> = {};
const members = ['bob', 'dave', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6'];
let groupId = 0;
let firstCallId = 0;

const join = (label: string, callId: number) =>
  call('POST', `/api/calls/group/${callId}/join/`, { token: who[label].token });
const leave = (label: string, callId: number) =>
  call('POST', `/api/calls/group/${callId}/leave/`, { token: who[label].token });

test('setup: ten accounts and a group led by alice with eight invitees', async () => {
  for (const label of labels) who[label] = await account(label);
  const group = await call('POST', '/api/chat/conversations/', {
    token: who.alice.token,
    json: { kind: 'group', title: 'Call crew', user_ids: members.map((label) => who[label].id) },
  });
  assert.equal(group.status, 201, JSON.stringify(group.data));
  groupId = group.data.id;
});

test('alice starts a call that only members can see or join', async () => {
  const start = await call('POST', '/api/calls/group/', {
    token: who.alice.token,
    json: { conversation_id: groupId, media: 'audio' },
  });
  assert.equal(start.status, 201, JSON.stringify(start.data));
  assert.equal(start.data.status, 'active');
  assert.equal(start.data.participants.length, 1);
  firstCallId = start.data.id;

  const memberList = await call('GET', '/api/calls/group/', { token: who.bob.token });
  assert.ok(memberList.data.results.some((item: Json) => item.id === firstCallId));

  const outsiderList = await call('GET', '/api/calls/group/', { token: who.erin.token });
  assert.ok(!outsiderList.data.results.some((item: Json) => item.id === firstCallId));

  const outsiderJoin = await call('POST', `/api/calls/group/${firstCallId}/join/`, { token: who.erin.token });
  assert.equal(outsiderJoin.status, 404, JSON.stringify(outsiderJoin.data));
});

test('a second member joins, starting again returns the live call, and a busy person cannot place a direct call', async () => {
  const bobJoin = await join('bob', firstCallId);
  assert.equal(bobJoin.status, 200, JSON.stringify(bobJoin.data));
  assert.equal(bobJoin.data.participants.length, 2);

  const again = await call('POST', '/api/calls/group/', {
    token: who.alice.token,
    json: { conversation_id: groupId, media: 'audio' },
  });
  assert.equal(again.status, 200, JSON.stringify(again.data));
  assert.equal(again.data.id, firstCallId);

  const direct = await call('POST', '/api/calls/', {
    token: who.alice.token,
    json: { callee_id: who.erin.id, media: 'audio' },
  });
  assert.equal(direct.status, 409, JSON.stringify(direct.data));
});

test('eight people fit and a ninth member is turned away as full', async () => {
  for (const label of ['dave', 'm1', 'm2', 'm3', 'm4', 'm5']) {
    const res = await join(label, firstCallId);
    assert.equal(res.status, 200, `${label}: ${JSON.stringify(res.data)}`);
  }
  const ninth = await join('m6', firstCallId);
  assert.equal(ninth.status, 409, JSON.stringify(ninth.data));
  assert.match(JSON.stringify(ninth.data), /full/);

  const detail = await call('GET', `/api/calls/group/${firstCallId}/`, { token: who.alice.token });
  assert.equal(detail.data.participants.length, 8);
});

test('media tokens need a live seat', async () => {
  const notSeated = await call('POST', `/api/calls/group/${firstCallId}/media-token/`, { token: who.m6.token });
  assert.equal(notSeated.status, 409, JSON.stringify(notSeated.data));

  const seated = await call('POST', `/api/calls/group/${firstCallId}/media-token/`, { token: who.bob.token });
  assert.notEqual(seated.status, 409, JSON.stringify(seated.data));
});

test('a seat frees up when someone leaves, and a repeat leave is refused', async () => {
  const left = await leave('m5', firstCallId);
  assert.equal(left.status, 200, JSON.stringify(left.data));
  assert.equal(left.data.participants.length, 7);

  const repeat = await leave('m5', firstCallId);
  assert.equal(repeat.status, 409, JSON.stringify(repeat.data));
  assert.match(JSON.stringify(repeat.data), /not on this call/);

  const takesSeat = await join('m6', firstCallId);
  assert.equal(takesSeat.status, 200, JSON.stringify(takesSeat.data));
  assert.equal(takesSeat.data.participants.length, 8);
});

test('when the last person leaves the call ends and cannot be joined', async () => {
  const order = ['alice', 'bob', 'dave', 'm1', 'm2', 'm3', 'm4', 'm6'];
  let last: { status: number; data: Json } = { status: 0, data: {} };
  for (const label of order) {
    last = await leave(label, firstCallId);
    assert.equal(last.status, 200, `${label}: ${JSON.stringify(last.data)}`);
  }
  assert.equal(last.data.status, 'ended');

  const late = await join('dave', firstCallId);
  assert.equal(late.status, 409, JSON.stringify(late.data));
  assert.match(JSON.stringify(late.data), /ended/);

  const listed = await call('GET', '/api/calls/group/', { token: who.bob.token });
  assert.ok(!listed.data.results.some((item: Json) => item.id === firstCallId));
});

test('after a call ends the group can start a new one', async () => {
  const fresh = await call('POST', '/api/calls/group/', {
    token: who.alice.token,
    json: { conversation_id: groupId, media: 'video' },
  });
  assert.equal(fresh.status, 201, JSON.stringify(fresh.data));
  assert.notEqual(fresh.data.id, firstCallId);
});
