import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:8000';
const stamp = Date.now();
const password = 'Correct-horse-battery-9';
const ONE_PIXEL_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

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
    json: { email: `e2e-admin-${stamp}-${label}@example.com`, password, full_name: `Admin ${label}` },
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
const erin: Account = { id: 0, token: '' };
const frank: Account = { id: 0, token: '' };
let groupId = 0;
let inviteCode = '';

const detail = (who: Account) => call('GET', `/api/chat/conversations/${groupId}/`, { token: who.token });
const messages = async (who: Account) => {
  const res = await call('GET', `/api/chat/conversations/${groupId}/messages/`, { token: who.token });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return (Array.isArray(res.data) ? res.data : res.data.results) as Json[];
};
const say = (who: Account, body: string) =>
  call('POST', `/api/chat/conversations/${groupId}/messages/`, { token: who.token, json: { kind: 'text', body } });

test('setup: alice creates a group with bob and posts a message before anyone else joins', async () => {
  Object.assign(alice, await account('alice'));
  Object.assign(bob, await account('bob'));
  Object.assign(carol, await account('carol'));
  Object.assign(dave, await account('dave'));
  Object.assign(erin, await account('erin'));
  Object.assign(frank, await account('frank'));

  const created = await call('POST', '/api/chat/conversations/', {
    token: alice.token,
    json: { kind: 'group', title: 'Team', user_ids: [bob.id, dave.id] },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  groupId = created.data.id;

  const sent = await say(alice, 'before anyone joined');
  assert.equal(sent.status, 201, JSON.stringify(sent.data));
});

test('only admins can edit group info when that setting is on', async () => {
  const on = await call('PATCH', `/api/chat/conversations/${groupId}/`, {
    token: alice.token,
    json: { edit_info_admins_only: true },
  });
  assert.equal(on.status, 200, JSON.stringify(on.data));

  const blocked = await call('PATCH', `/api/chat/conversations/${groupId}/`, {
    token: bob.token,
    json: { title: 'Hijacked' },
  });
  assert.equal(blocked.status, 403, JSON.stringify(blocked.data));

  const renamed = await call('PATCH', `/api/chat/conversations/${groupId}/`, {
    token: alice.token,
    json: { title: 'Team Alpha' },
  });
  assert.equal(renamed.status, 200, JSON.stringify(renamed.data));
  assert.equal(renamed.data.title, 'Team Alpha');

  await call('PATCH', `/api/chat/conversations/${groupId}/`, {
    token: alice.token,
    json: { edit_info_admins_only: false },
  });
  const open = await call('PATCH', `/api/chat/conversations/${groupId}/`, {
    token: bob.token,
    json: { description: 'Bob can edit now' },
  });
  assert.equal(open.status, 200, JSON.stringify(open.data));
});

test('when send-admins-only is on, members cannot post but admins can', async () => {
  await call('PATCH', `/api/chat/conversations/${groupId}/`, {
    token: alice.token,
    json: { send_admins_only: true },
  });

  const blocked = await say(bob, 'can I talk?');
  assert.equal(blocked.status, 403, JSON.stringify(blocked.data));

  const allowed = await say(alice, 'announcement');
  assert.equal(allowed.status, 201, JSON.stringify(allowed.data));

  await call('PATCH', `/api/chat/conversations/${groupId}/`, {
    token: alice.token,
    json: { send_admins_only: false },
  });
  const reopened = await say(bob, 'thanks');
  assert.equal(reopened.status, 201, JSON.stringify(reopened.data));
});

test('a new member joins through the invite link and cannot see earlier history', async () => {
  const link = await call('GET', `/api/chat/conversations/${groupId}/invite/`, { token: alice.token });
  assert.equal(link.status, 200, JSON.stringify(link.data));
  inviteCode = link.data.code;

  const preview = await call('GET', `/api/chat/invites/${inviteCode}/`, { token: carol.token });
  assert.equal(preview.status, 200, JSON.stringify(preview.data));
  assert.equal(preview.data.title, 'Team Alpha');
  assert.equal(preview.data.already_member, false);

  const joined = await call('POST', `/api/chat/invites/${inviteCode}/join/`, { token: carol.token });
  assert.equal(joined.status, 200, JSON.stringify(joined.data));
  assert.equal(joined.data.status, 'joined');

  const hidden = (await messages(carol)).map((m) => m.body);
  assert.ok(!hidden.includes('before anyone joined'), 'carol should not see messages from before she joined');

  await say(alice, 'after carol joined');
  const visible = (await messages(carol)).map((m) => m.body);
  assert.ok(visible.includes('after carol joined'));
});

test('with approval on, an invite creates a pending request that an admin can accept', async () => {
  const on = await call('PATCH', `/api/chat/conversations/${groupId}/`, {
    token: alice.token,
    json: { approve_new_members: true },
  });
  assert.equal(on.status, 200, JSON.stringify(on.data));

  const pending = await call('POST', `/api/chat/invites/${inviteCode}/join/`, { token: erin.token });
  assert.equal(pending.status, 200, JSON.stringify(pending.data));
  assert.equal(pending.data.status, 'requested');
  assert.equal(pending.data.conversation, null);

  const notAdmin = await call('GET', `/api/chat/conversations/${groupId}/requests/`, { token: bob.token });
  assert.equal(notAdmin.status, 403, JSON.stringify(notAdmin.data));

  const list = await call('GET', `/api/chat/conversations/${groupId}/requests/`, { token: alice.token });
  assert.equal(list.status, 200, JSON.stringify(list.data));
  const ids = (Array.isArray(list.data) ? list.data : list.data.results).map((r: Json) => r.user.id);
  assert.ok(ids.includes(erin.id));

  const approved = await call('POST', `/api/chat/conversations/${groupId}/requests/${erin.id}/approve/`, { token: alice.token });
  assert.ok(approved.status === 200 || approved.status === 204, JSON.stringify(approved.data));
  assert.equal((await detail(erin)).status, 200);
});

test('an admin can deny a pending request, and the person stays out', async () => {
  const pending = await call('POST', `/api/chat/invites/${inviteCode}/join/`, { token: frank.token });
  assert.equal(pending.data.status, 'requested');

  const denied = await call('DELETE', `/api/chat/conversations/${groupId}/requests/${frank.id}/`, { token: alice.token });
  assert.equal(denied.status, 204, JSON.stringify(denied.data));
  assert.equal((await detail(frank)).status, 404);
});

test('mute sets and clears the muted-until time for the viewer', async () => {
  const muted = await call('PUT', `/api/chat/conversations/${groupId}/mute/`, {
    token: bob.token,
    json: { duration: '8h' },
  });
  assert.equal(muted.status, 200, JSON.stringify(muted.data));
  assert.notEqual(muted.data.muted_until, null);

  const cleared = await call('PUT', `/api/chat/conversations/${groupId}/mute/`, {
    token: bob.token,
    json: { duration: 'off' },
  });
  assert.equal(cleared.status, 200, JSON.stringify(cleared.data));
  assert.equal(cleared.data.muted_until, null);
});

test('the creator cannot be demoted, but an admin can promote and demote others', async () => {
  const selfDemote = await call('DELETE', `/api/chat/conversations/${groupId}/members/${alice.id}/admin/`, { token: alice.token });
  assert.equal(selfDemote.status, 403, JSON.stringify(selfDemote.data));

  const promoted = await call('PUT', `/api/chat/conversations/${groupId}/members/${bob.id}/admin/`, { token: alice.token });
  assert.ok(promoted.status === 200 || promoted.status === 204, JSON.stringify(promoted.data));
  const afterPromote = await detail(carol);
  const bobRow = (afterPromote.data.members as { id: number; is_admin: boolean }[]).find((m) => m.id === bob.id);
  assert.equal(bobRow?.is_admin, true);

  const demoted = await call('DELETE', `/api/chat/conversations/${groupId}/members/${bob.id}/admin/`, { token: alice.token });
  assert.ok(demoted.status === 200 || demoted.status === 204, JSON.stringify(demoted.data));
});

test('an admin resets the invite link and the old link stops working', async () => {
  const reset = await call('POST', `/api/chat/conversations/${groupId}/invite/reset/`, { token: alice.token });
  assert.equal(reset.status, 200, JSON.stringify(reset.data));
  assert.notEqual(reset.data.code, inviteCode);

  const stale = await call('GET', `/api/chat/invites/${inviteCode}/`, { token: dave.token });
  assert.equal(stale.status, 404);
});

test('an admin sets and removes the group photo', async () => {
  const form = new FormData();
  const bytes = Buffer.from(ONE_PIXEL_PNG, 'base64');
  form.append('image', new Blob([bytes], { type: 'image/png' }), 'group.png');
  const uploaded = await fetch(`${BASE}/api/chat/conversations/${groupId}/icon/`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${alice.token}` },
    body: form,
  });
  const uploadedBody = (await uploaded.json()) as Json;
  assert.equal(uploaded.status, 200, JSON.stringify(uploadedBody));
  assert.ok(uploadedBody.icon_url, 'icon_url should be set after upload');

  const removed = await call('DELETE', `/api/chat/conversations/${groupId}/icon/`, { token: alice.token });
  assert.ok(removed.status === 200 || removed.status === 204, JSON.stringify(removed.data));
  assert.equal((await detail(alice)).data.icon_url, null);
});

test('system notices in the thread cannot be deleted', async () => {
  const system = (await messages(alice)).find((m) => m.kind === 'system');
  assert.ok(system, 'a system notice should exist after membership changes');
  const res = await call('DELETE', `/api/chat/messages/${system.id}/`, { token: alice.token });
  assert.equal(res.status, 403, JSON.stringify(res.data));
});
