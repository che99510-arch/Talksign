import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createApiClient } from '../src/api/client.ts';
import { createChatApi } from '../src/api/chat.ts';

const storage = {
  read: async () => ({ access: 'access-token', refresh: 'refresh-token' }),
  write: async () => {},
  clear: async () => {},
};

test('a FormData body is sent unchanged, without a JSON content type', async () => {
  const sent: RequestInit[] = [];
  const client = createApiClient({
    baseUrl: 'https://api.example',
    storage,
    fetchImpl: async (_url, init) => {
      sent.push(init);
      return new Response(JSON.stringify({ id: 1 }), { status: 201 });
    },
  });
  const form = new FormData();
  form.append('kind', 'voice_note');
  await client.request('/api/chat/conversations/1/messages/', { method: 'POST', body: form });

  assert.equal(sent[0].body, form);
  assert.equal((sent[0].headers as Record<string, string>)['Content-Type'], undefined);
  assert.equal((sent[0].headers as Record<string, string>).Authorization, 'Bearer access-token');
});

test('a JSON body is still sent as JSON', async () => {
  const sent: RequestInit[] = [];
  const client = createApiClient({
    baseUrl: 'https://api.example',
    storage,
    fetchImpl: async (_url, init) => {
      sent.push(init);
      return new Response(JSON.stringify({ id: 1 }), { status: 201 });
    },
  });
  await client.request('/api/chat/conversations/1/messages/', { method: 'POST', body: { kind: 'text', body: 'hi' } });

  assert.equal(sent[0].body, JSON.stringify({ kind: 'text', body: 'hi' }));
  assert.equal((sent[0].headers as Record<string, string>)['Content-Type'], 'application/json');
});

test('a voice note is posted with its kind, duration and audio file', async () => {
  const captured: { path?: string; options?: { method?: string; body?: unknown } } = {};
  const client = {
    request: async (path: string, options?: { method?: string; body?: unknown }) => {
      captured.path = path;
      captured.options = options;
      return { id: 1 };
    },
  };
  await createChatApi(client as unknown as Parameters<typeof createChatApi>[0]).sendVoiceNote(7, {
    uri: 'file:///cache/note.m4a',
    durationMs: 4200,
  });

  assert.equal(captured.path, '/api/chat/conversations/7/messages/');
  assert.equal(captured.options?.method, 'POST');
  const form = captured.options?.body as FormData;
  assert.equal(form.get('kind'), 'voice_note');
  assert.equal(form.get('duration_ms'), '4200');
  assert.notEqual(form.get('file'), null);
});

test('a sign clip is posted with its kind, duration, caption and video file', async () => {
  const captured: { path?: string; options?: { method?: string; body?: unknown } } = {};
  const client = {
    request: async (path: string, options?: { method?: string; body?: unknown }) => {
      captured.path = path;
      captured.options = options;
      return { id: 2 };
    },
  };
  await createChatApi(client as unknown as Parameters<typeof createChatApi>[0]).sendSignVideo(7, {
    uri: 'file:///cache/clip.mp4',
    durationMs: 8000,
    caption: 'Hello there',
  });

  assert.equal(captured.path, '/api/chat/conversations/7/messages/');
  const form = captured.options?.body as FormData;
  assert.equal(form.get('kind'), 'sign_video');
  assert.equal(form.get('duration_ms'), '8000');
  assert.equal(form.get('body'), 'Hello there');
  assert.notEqual(form.get('file'), null);
});

test('deleting a message sends a DELETE for that message', async () => {
  const captured: { path?: string; options?: { method?: string } } = {};
  const client = {
    request: async (path: string, options?: { method?: string }) => {
      captured.path = path;
      captured.options = options;
      return undefined;
    },
  };
  await createChatApi(client as unknown as Parameters<typeof createChatApi>[0]).deleteMessage(9);

  assert.equal(captured.path, '/api/chat/messages/9/');
  assert.equal(captured.options?.method, 'DELETE');
});

test('a sign clip without a caption omits the body field', async () => {
  const captured: { options?: { body?: unknown } } = {};
  const client = {
    request: async (_path: string, options?: { body?: unknown }) => {
      captured.options = options;
      return { id: 3 };
    },
  };
  await createChatApi(client as unknown as Parameters<typeof createChatApi>[0]).sendSignVideo(7, {
    uri: 'file:///cache/clip.mp4',
    durationMs: 3000,
    caption: '',
  });

  assert.equal((captured.options?.body as FormData).has('body'), false);
});

test('message search encodes the query and returns the results list', async () => {
  const captured: { path?: string } = {};
  const client = {
    request: async (path: string) => {
      captured.path = path;
      return { results: [{ id: 4, body: 'Lunch?' }] };
    },
  };
  const results = await createChatApi(client as unknown as Parameters<typeof createChatApi>[0]).searchMessages(
    7,
    'lunch & tea',
  );

  assert.equal(captured.path, '/api/chat/conversations/7/messages/search/?q=lunch%20%26%20tea');
  assert.deepEqual(results, [{ id: 4, body: 'Lunch?' }]);
});
