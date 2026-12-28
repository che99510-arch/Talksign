import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ApiError, createApiClient, errorMessage, type Tokens, type TokenStorage } from '../src/api/client.ts';

const BASE = 'http://api.test';

function memoryStorage(initial: Tokens | null) {
  let value = initial;
  const storage: TokenStorage = {
    read: async () => value,
    write: async (tokens) => {
      value = tokens;
    },
    clear: async () => {
      value = null;
    },
  };
  return { storage, peek: () => value };
}

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function authOf(init: RequestInit): string | undefined {
  return (init.headers as Record<string, string>).Authorization;
}

test('sends the bearer token and parses the JSON body', async () => {
  const { storage } = memoryStorage({ access: 'a1', refresh: 'r1' });
  const seen: string[] = [];
  const client = createApiClient({
    baseUrl: `${BASE}/`,
    storage,
    fetchImpl: async (url, init) => {
      seen.push(`${url} ${authOf(init)}`);
      return json(200, { id: 1 });
    },
  });

  const result = await client.request<{ id: number }>('/api/auth/me/');

  assert.deepEqual(result, { id: 1 });
  assert.deepEqual(seen, [`${BASE}/api/auth/me/ Bearer a1`]);
});

test('skips the Authorization header when auth is disabled', async () => {
  const { storage } = memoryStorage({ access: 'a1', refresh: 'r1' });
  let header: string | undefined = 'unset';
  const client = createApiClient({
    baseUrl: BASE,
    storage,
    fetchImpl: async (_url, init) => {
      header = authOf(init);
      return json(200, {});
    },
  });

  await client.request('/api/auth/login/', { method: 'POST', body: { email: 'a', password: 'b' }, auth: false });

  assert.equal(header, undefined);
});

test('returns undefined for a 204 response', async () => {
  const { storage } = memoryStorage(null);
  const client = createApiClient({ baseUrl: BASE, storage, fetchImpl: async () => new Response(null, { status: 204 }) });

  assert.equal(await client.request('/api/auth/push-tokens/', { method: 'DELETE' }), undefined);
});

test('refreshes an expired access token and retries once', async () => {
  const { storage, peek } = memoryStorage({ access: 'old', refresh: 'r1' });
  const refreshBodies: unknown[] = [];
  const client = createApiClient({
    baseUrl: BASE,
    storage,
    fetchImpl: async (url, init) => {
      if (url.endsWith('/api/auth/token/refresh/')) {
        refreshBodies.push(JSON.parse(String(init.body)));
        return json(200, { access: 'new', refresh: 'r2' });
      }
      return authOf(init) === 'Bearer new' ? json(200, { id: 2 }) : json(401, { detail: 'expired' });
    },
  });

  const result = await client.request<{ id: number }>('/api/auth/me/');

  assert.deepEqual(result, { id: 2 });
  assert.deepEqual(refreshBodies, [{ refresh: 'r1' }]);
  assert.deepEqual(peek(), { access: 'new', refresh: 'r2' });
});

test('shares one refresh between concurrent requests', async () => {
  const { storage } = memoryStorage({ access: 'old', refresh: 'r1' });
  let refreshCalls = 0;
  const client = createApiClient({
    baseUrl: BASE,
    storage,
    fetchImpl: async (url, init) => {
      if (url.endsWith('/api/auth/token/refresh/')) {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return json(200, { access: 'new', refresh: 'r2' });
      }
      return authOf(init) === 'Bearer new' ? json(200, { ok: true }) : json(401, {});
    },
  });

  const results = await Promise.all([client.request('/api/a/'), client.request('/api/b/')]);

  assert.deepEqual(results, [{ ok: true }, { ok: true }]);
  assert.equal(refreshCalls, 1);
});

test('clears the session when the refresh token is rejected', async () => {
  const { storage, peek } = memoryStorage({ access: 'old', refresh: 'r1' });
  let ended = 0;
  const client = createApiClient({
    baseUrl: BASE,
    storage,
    onSessionEnded: () => {
      ended += 1;
    },
    fetchImpl: async (url) => (url.endsWith('/token/refresh/') ? json(401, { detail: 'blacklisted' }) : json(401, {})),
  });

  await assert.rejects(client.request('/api/auth/me/'), (error: unknown) => error instanceof ApiError && error.status === 401);

  assert.equal(peek(), null);
  assert.equal(ended, 1);
});

test('keeps the session when the refresh fails on the network', async () => {
  const { storage, peek } = memoryStorage({ access: 'old', refresh: 'r1' });
  let ended = 0;
  const client = createApiClient({
    baseUrl: BASE,
    storage,
    onSessionEnded: () => {
      ended += 1;
    },
    fetchImpl: async (url) => {
      if (url.endsWith('/token/refresh/')) throw new TypeError('Network request failed');
      return json(401, {});
    },
  });

  await assert.rejects(client.request('/api/auth/me/'), TypeError);

  assert.deepEqual(peek(), { access: 'old', refresh: 'r1' });
  assert.equal(ended, 0);
});

test('reports a 401 without refreshing when no session exists', async () => {
  const { storage } = memoryStorage(null);
  const urls: string[] = [];
  const client = createApiClient({
    baseUrl: BASE,
    storage,
    fetchImpl: async (url) => {
      urls.push(url);
      return json(401, { detail: 'Authentication credentials were not provided.' });
    },
  });

  await assert.rejects(client.request('/api/auth/me/'), (error: unknown) => error instanceof ApiError && error.status === 401);

  assert.deepEqual(urls, [`${BASE}/api/auth/me/`]);
});

test('errorMessage surfaces the first field error from the API', () => {
  const error = new ApiError(400, { password: ['This password is too short.'] });
  assert.equal(errorMessage(error), 'This password is too short.');
});

test('errorMessage explains network failures and falls back to a generic message', () => {
  assert.equal(errorMessage(new TypeError('Network request failed')), "Can't reach BridgeSign. Check your connection.");
  assert.equal(errorMessage(new ApiError(500, '<html>')), 'Something went wrong. Please try again.');
});
