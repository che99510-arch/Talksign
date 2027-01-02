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
    json: { email: `e2e-pin-${stamp}-${label}@example.com`, password, full_name: `Pin ${label}` },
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
let groupId = 0;
let directId = 0;
const notes: number[] = [];

const pin = (who: Account, messageId: number) =>
  call('PUT', `/api/chat/messages/${messageId}/pin/`, { token: who.token });
const unpin = (who: Account, messageId: number) =>
  call('DELETE', `/api/chat/messages/${messageId}/pin/`, { token: who.token });
const pinnedFor = (who: Account, conversation: number) =>
  call('GET', `/api/chat/conversations/${conversation}/pinned/`, { token: who.token });
const pinnedIds = async (who: Account, conversation: number) =>
  (await pinnedFor(who, conversation)).data.results.map((m: Json) => m.id);

async function post(who: Account, conversation: number, body: string) {
  const res = await call('POST', `/api/chat/conversations/${conversation}/messages/`, {
    token: who.token,
    json: { kind: 'text', body },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data.id as number;
}

test('setup: a group with alice as admin and four notes to pin', async () => {
  Object.assign(alice, await account('alice'));
  Object.assign(bob, await account('bob'));
  Object.assign(carol, await account('carol'));
  Object.assign(dave, await account('dave'));

  const group = await call('POST', '/api/chat/conversations/', {
    token: alice.token,
    json: { kind: 'group', title: 'Plans', user_ids: [bob.id, dave.id] },
  });
  assert.equal(group.status, 201, JSON.stringify(group.data));
  groupId = group.data.id;

  for (const body of ['Meeting at 5', 'Bring slides', 'Parking code 4411', 'Snacks on me']) {
    notes.push(await post(alice, groupId, body));
  }
});

test('an admin pins a message and every member sees it', async () => {
  const res = await pin(alice, notes[0]);
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.deepEqual(res.data.results.map((m: Json) => m.id), [notes[0]]);
  assert.deepEqual(await pinnedIds(bob, groupId), [notes[0]]);
});

test('a member cannot pin or unpin in a group', async () => {
  const pinAttempt = await pin(bob, notes[1]);
  assert.equal(pinAttempt.status, 403, JSON.stringify(pinAttempt.data));

  const unpinAttempt = await unpin(bob, notes[0]);
  assert.equal(unpinAttempt.status, 403, JSON.stringify(unpinAttempt.data));
  assert.deepEqual(await pinnedIds(alice, groupId), [notes[0]]);
});

test('no more than three pins at once', async () => {
  assert.equal((await pin(alice, notes[1])).status, 200);
  assert.equal((await pin(alice, notes[2])).status, 200);

  const fourth = await pin(alice, notes[3]);
  assert.equal(fourth.status, 400, JSON.stringify(fourth.data));
  assert.ok('detail' in fourth.data);
});

test('unpinning frees a slot and the newest pin comes first', async () => {
  const removed = await unpin(alice, notes[0]);
  assert.equal(removed.status, 200, JSON.stringify(removed.data));
  assert.deepEqual(await pinnedIds(bob, groupId), [notes[2], notes[1]]);

  assert.equal((await pin(alice, notes[3])).status, 200);
  assert.deepEqual(await pinnedIds(bob, groupId), [notes[3], notes[2], notes[1]]);
});

test('either person can pin in a direct chat', async () => {
  const direct = await call('POST', '/api/chat/conversations/', {
    token: alice.token,
    json: { kind: 'direct', user_id: bob.id },
  });
  assert.ok(direct.status === 200 || direct.status === 201, JSON.stringify(direct.data));
  directId = direct.data.id;
  const note = await post(alice, directId, 'Pick a day');

  const res = await pin(bob, note);
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.deepEqual(await pinnedIds(alice, directId), [note]);
});

test('deleting a pinned message removes it from the pins', async () => {
  const removed = await call('DELETE', `/api/chat/messages/${notes[3]}/`, { token: alice.token });
  assert.equal(removed.status, 204, JSON.stringify(removed.data));
  assert.deepEqual(await pinnedIds(bob, groupId), [notes[2], notes[1]]);
});

test('someone added later sees no pins from before they joined', async () => {
  const added = await call('POST', `/api/chat/conversations/${groupId}/members/`, {
    token: alice.token,
    json: { user_ids: [carol.id] },
  });
  assert.equal(added.status, 200, JSON.stringify(added.data));

  assert.deepEqual(await pinnedIds(carol, groupId), []);
  assert.equal((await pin(carol, notes[1])).status, 404);
});

test('an outsider cannot read the pins', async () => {
  const outsider = await pinnedFor(dave, directId);
  assert.equal(outsider.status, 404, JSON.stringify(outsider.data));

  const anonymous = await call('GET', `/api/chat/conversations/${groupId}/pinned/`);
  assert.equal(anonymous.status, 401, JSON.stringify(anonymous.data));
});
