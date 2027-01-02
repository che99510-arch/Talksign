import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { ApiClient } from '../src/api/client.ts';
import { createCallApi } from '../src/api/calls.ts';
import type { InterpreterRequest } from '../src/api/types.ts';
import { interpreterStatusText, interpreterView } from '../src/calls/interpreter.ts';

const ME = 1;
const PEER = 2;

function request(overrides: Partial<InterpreterRequest> = {}): InterpreterRequest {
  return {
    id: 9,
    call_id: 5,
    status: 'awaiting_consent',
    requested_by_id: PEER,
    created_at: '2027-01-01T10:00:00Z',
    responded_at: null,
    connected_at: null,
    closed_at: null,
    ...overrides,
  };
}

function fakeClient(response: unknown = { request: null }) {
  const calls: { path: string; method?: string }[] = [];
  const client = {
    request: async (path: string, options?: { method?: string }) => {
      calls.push({ path, method: options?.method });
      return response;
    },
  };
  return { client: client as unknown as ApiClient, calls };
}

test('no request means no interpreter view', () => {
  assert.deepEqual(interpreterView(null, ME), { kind: 'none' });
});

test('the person who asked waits, and the other person is asked to agree', () => {
  assert.deepEqual(interpreterView(request({ requested_by_id: ME }), ME), { kind: 'awaiting_peer' });
  assert.deepEqual(interpreterView(request({ requested_by_id: PEER }), ME), { kind: 'awaiting_me' });
});

test('queued and connected requests map to their own views', () => {
  assert.deepEqual(interpreterView(request({ status: 'queued' }), ME), { kind: 'queued' });
  assert.deepEqual(interpreterView(request({ status: 'connected' }), ME), { kind: 'connected' });
});

test('declined, cancelled, and closed requests show no active interpreter', () => {
  for (const status of ['declined', 'cancelled', 'closed'] as const) {
    assert.deepEqual(interpreterView(request({ status }), ME), { kind: 'none' });
  }
});

test('status text names the other person and hides when there is nothing to say', () => {
  assert.equal(interpreterStatusText({ kind: 'awaiting_peer' }, 'Sam'), 'Waiting for Sam to agree to an interpreter.');
  assert.equal(
    interpreterStatusText({ kind: 'awaiting_me' }, 'Sam'),
    'Sam asks for a sign language interpreter to join this call.',
  );
  assert.equal(interpreterStatusText({ kind: 'queued' }, 'Sam'), 'Looking for an interpreter. This can take a while.');
  assert.equal(interpreterStatusText({ kind: 'connected' }, 'Sam'), 'An interpreter is connected to this call.');
  assert.equal(interpreterStatusText({ kind: 'none' }, 'Sam'), '');
});

test('interpreter API reads the latest request and posts each action', async () => {
  const { client, calls } = fakeClient({ request: request() });
  const api = createCallApi(client);
  assert.equal((await api.getInterpreter(5))?.id, 9);
  await api.requestInterpreter(5);
  await api.respondInterpreter(9, true);
  await api.respondInterpreter(9, false);
  await api.closeInterpreter(9);
  assert.deepEqual(calls, [
    { path: '/api/calls/5/interpreter/', method: undefined },
    { path: '/api/calls/5/interpreter/', method: 'POST' },
    { path: '/api/calls/interpreter/9/accept/', method: 'POST' },
    { path: '/api/calls/interpreter/9/decline/', method: 'POST' },
    { path: '/api/calls/interpreter/9/close/', method: 'POST' },
  ]);
});

test('a call with no interpreter request returns null', async () => {
  const { client } = fakeClient({ request: null });
  assert.equal(await createCallApi(client).getInterpreter(5), null);
});
