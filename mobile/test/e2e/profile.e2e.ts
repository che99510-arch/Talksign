import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:8000';
const PHOTO_PATH = process.env.E2E_PHOTO ?? '/tmp/e2e/photo.jpg';
const stamp = Date.now();
const password = 'Correct-horse-battery-9';

type Json = Record<string, any>;

async function call(
  method: string,
  path: string,
  { token, json, body }: { token?: string; json?: unknown; body?: FormData } = {},
): Promise<{ status: number; data: Json }> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload: BodyInit | undefined;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(json);
  } else if (body) {
    payload = body;
  }
  const response = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  const text = await response.text();
  let data: Json = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { status: response.status, data };
}

async function register(label: string): Promise<{ token: string; email: string }> {
  const email = `e2e-${stamp}-${label}@example.com`;
  const res = await call('POST', '/api/auth/register/', {
    json: { email, password, full_name: `Ada Lovelace ${label}` },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return { token: res.data.access, email };
}

const a = { token: '', email: '' };
const b = { token: '', email: '' };
let photoUrl = '';

test('a new account starts with its registered name and no username', async () => {
  Object.assign(a, await register('a'));
  const me = await call('GET', '/api/auth/me/', { token: a.token });
  assert.equal(me.status, 200);
  assert.equal(me.data.full_name, 'Ada Lovelace a');
  assert.equal(me.data.username, null);
  Object.assign(b, await register('b'));
});

test('display name and full name save and come back on the profile', async () => {
  const res = await call('PATCH', '/api/auth/me/', {
    token: a.token,
    json: { display_name: 'Ada', full_name: 'Ada King' },
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.display_name, 'Ada');
  assert.equal(res.data.full_name, 'Ada King');

  const me = await call('GET', '/api/auth/me/', { token: a.token });
  assert.equal(me.data.display_name, 'Ada');
  assert.equal(me.data.full_name, 'Ada King');
});

test('a username with @ and capitals is normalized to lowercase without the @', async () => {
  const res = await call('PATCH', '/api/auth/me/', { token: a.token, json: { username: 'ada_l' } });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.username, 'ada_l');

  const own = await call('GET', '/api/auth/username/check/?username=%40Ada_L', { token: a.token });
  assert.equal(own.status, 200, JSON.stringify(own.data));
  assert.equal(own.data.username, 'ada_l');
  assert.equal(own.data.available, true);
});

test('a username already used by another account is rejected', async () => {
  const check = await call('GET', '/api/auth/username/check/?username=ADA_L', { token: b.token });
  assert.equal(check.status, 200, JSON.stringify(check.data));
  assert.equal(check.data.available, false);
  assert.equal(check.data.reason, 'That username is already taken.');

  const res = await call('PATCH', '/api/auth/me/', { token: b.token, json: { username: 'ADA_L' } });
  assert.equal(res.status, 400);
  assert.match(JSON.stringify(res.data), /already taken/);
});

test('an invalid username is rejected and the stored one is unchanged', async () => {
  const bad = await call('PATCH', '/api/auth/me/', { token: a.token, json: { username: 'no spaces' } });
  assert.equal(bad.status, 400);
  const me = await call('GET', '/api/auth/me/', { token: a.token });
  assert.equal(me.data.username, 'ada_l');
});

test('a JPEG uploaded as a file becomes the profile photo', async () => {
  const bytes = readFileSync(PHOTO_PATH);
  const form = new FormData();
  form.append('photo', new Blob([bytes], { type: 'image/jpeg' }), 'photo.jpg');
  const res = await call('POST', '/api/auth/me/picture/', { token: a.token, body: form });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.ok(res.data.profile_picture_url, 'profile_picture_url should be set');
  photoUrl = res.data.profile_picture_url.startsWith('http')
    ? res.data.profile_picture_url
    : `${BASE}${res.data.profile_picture_url}`;

  const served = await fetch(photoUrl);
  assert.equal(served.status, 200);
  assert.match(served.headers.get('content-type') ?? '', /^image\/jpeg/);
  assert.equal((await served.arrayBuffer()).byteLength > 0, true);
});

test('a text file is rejected as a photo and the existing photo stays', async () => {
  const form = new FormData();
  form.append('photo', new Blob(['not an image'], { type: 'text/plain' }), 'notes.txt');
  const res = await call('POST', '/api/auth/me/picture/', { token: a.token, body: form });
  assert.equal(res.status, 400);
  assert.ok(res.data.photo, 'error should be keyed on photo');

  const me = await call('GET', '/api/auth/me/', { token: a.token });
  assert.ok(me.data.profile_picture_url, 'previous photo should remain');
});

test('removing the photo clears the URL and the old file is gone', async () => {
  const res = await call('DELETE', '/api/auth/me/picture/', { token: a.token });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.profile_picture_url, null);

  const gone = await fetch(photoUrl);
  assert.equal(gone.status, 404);
});

test('clearing the username sends null and frees it for another account', async () => {
  const cleared = await call('PATCH', '/api/auth/me/', { token: a.token, json: { username: null } });
  assert.equal(cleared.status, 200, JSON.stringify(cleared.data));
  assert.equal(cleared.data.username, null);

  const taken = await call('PATCH', '/api/auth/me/', { token: b.token, json: { username: 'ada_l' } });
  assert.equal(taken.status, 200, JSON.stringify(taken.data));
});
