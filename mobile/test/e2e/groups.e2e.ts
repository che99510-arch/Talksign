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

async function account(label: string, discoverable: boolean): Promise<Account> {
  const res = await call('POST', '/api/auth/register/', {
    json: { email: `e2e-${stamp}-${label}@example.com`, password, full_name: `Group ${label}` },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const token = res.data.access as string;
  const id = res.data.user.id as number;
  if (discoverable) {
    const patched = await call('PATCH', '/api/auth/me/', { token, json: { discoverable: true } });
    assert.equal(patched.status, 200, JSON.stringify(patched.data));
  }
  return { id, token };
}

const alice: Account = { id: 0, token: '' };
const bob: Account = { id: 0, token: '' };
const dave: Account = { id: 0, token: '' };
const erin: Account = { id: 0, token: '' };
const carol: Account = { id: 0, token: '' };
let groupId = 0;

const detail = (who: Account) => call('GET', `/api/chat/conversations/${groupId}/`, { token: who.token });
const removeUrl = (user: Account) => `/api/chat/conversations/${groupId}/members/${user.id}/`;
const memberIds = (data: Json) => (data.members as { id: number }[]).map((m) => m.id).sort((x, y) => x - y);
const adminOf = (data: Json) => (data.members as { id: number; is_admin: boolean }[]).find((m) => m.is_admin)?.id;

test('a discoverable group is created with its creator as admin', async () => {
  Object.assign(alice, await account('alice', true));
  Object.assign(bob, await account('bob', true));
  Object.assign(dave, await account('dave', true));
  Object.assign(erin, await account('erin', true));
  Object.assign(carol, await account('carol', false));

  const res = await call('POST', '/api/chat/conversations/', {
    token: alice.token,
    json: { kind: 'group', title: 'Team', user_ids: [bob.id, dave.id] },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  groupId = res.data.id;
  assert.deepEqual(memberIds(res.data), [alice.id, bob.id, dave.id].sort((x, y) => x - y));
  assert.equal(adminOf(res.data), alice.id);
});

test('every member sees the same member list, with the admin marked', async () => {
  for (const who of [alice, bob, dave]) {
    const res = await detail(who);
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(adminOf(res.data), alice.id);
    assert.equal(res.data.members.length, 3);
  }
});

test('a non-member cannot read the group', async () => {
  assert.equal((await detail(carol)).status, 404);
});

test('a hidden person cannot be added to a group', async () => {
  const res = await call('POST', `/api/chat/conversations/${groupId}/members/`, {
    token: bob.token,
    json: { user_ids: [carol.id] },
  });
  assert.equal(res.status, 400);
  assert.match(JSON.stringify(res.data), /cannot be added/);
});

test('any member can add a discoverable person', async () => {
  const res = await call('POST', `/api/chat/conversations/${groupId}/members/`, {
    token: bob.token,
    json: { user_ids: [erin.id] },
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.ok(memberIds(res.data).includes(erin.id));

  const seen = await detail(erin);
  assert.equal(seen.status, 200, 'the new member can open the group');
});

test('a member who is not the admin cannot remove someone else', async () => {
  const res = await call('DELETE', removeUrl(erin), { token: dave.token });
  assert.equal(res.status, 403);
  assert.equal((await detail(erin)).status, 200);
});

test('the admin removes a member, who then loses access', async () => {
  const res = await call('DELETE', removeUrl(dave), { token: alice.token });
  assert.equal(res.status, 204);

  assert.equal((await detail(dave)).status, 404);
  const list = await call('GET', '/api/chat/conversations/', { token: dave.token });
  assert.ok(!list.data.results.some((c: Json) => c.id === groupId), 'removed group leaves the list');

  const remaining = await detail(alice);
  assert.deepEqual(memberIds(remaining.data), [alice.id, bob.id, erin.id].sort((x, y) => x - y));
});

test('a member leaves and the group keeps going for the rest', async () => {
  const res = await call('DELETE', removeUrl(bob), { token: bob.token });
  assert.equal(res.status, 204);
  assert.equal((await detail(bob)).status, 404);
  assert.equal((await detail(erin)).status, 200);
});

test('when the creator leaves, the earliest remaining member becomes admin', async () => {
  const res = await call('DELETE', removeUrl(alice), { token: alice.token });
  assert.equal(res.status, 204);

  const after = await detail(erin);
  assert.equal(after.status, 200);
  assert.equal(adminOf(after.data), erin.id);
  assert.deepEqual(memberIds(after.data), [erin.id]);
});

test('the group is deleted when its last member leaves', async () => {
  const res = await call('DELETE', removeUrl(erin), { token: erin.token });
  assert.equal(res.status, 204);
  assert.equal((await detail(erin)).status, 404);
  const gone = await call('GET', `/api/chat/conversations/${groupId}/`, { token: alice.token });
  assert.equal(gone.status, 404);
});
