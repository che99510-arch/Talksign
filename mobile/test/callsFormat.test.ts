import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { CallRecord } from '../src/api/types.ts';
import {
  callStatusLine,
  formatTimer,
  historyLabel,
  incomingCall,
  isMissed,
  upsertCall,
  visibleHistory,
} from '../src/calls/format.ts';

function call(overrides: Partial<CallRecord>): CallRecord {
  return {
    id: 1,
    caller_id: 10,
    callee_id: 20,
    direction: 'incoming',
    media: 'audio',
    status: 'ended',
    created_at: '2026-12-20T10:00:00Z',
    answered_at: '2026-12-20T10:00:05Z',
    ended_at: '2026-12-20T10:01:05Z',
    duration_seconds: 60,
    peer: { id: 10, display_name: 'Peer Signer', comm_mode: 'deaf', online: false },
    ...overrides,
  };
}

test('history labels reflect direction and outcome', () => {
  assert.equal(historyLabel(call({})), 'Incoming');
  assert.equal(historyLabel(call({ status: 'cancelled', answered_at: null, duration_seconds: null })), 'Missed');
  assert.equal(historyLabel(call({ status: 'declined', answered_at: null, duration_seconds: null })), 'Declined');
  assert.equal(historyLabel(call({ direction: 'outgoing' })), 'Outgoing');
  assert.equal(historyLabel(call({ direction: 'outgoing', status: 'ringing' })), 'Calling');
  assert.equal(historyLabel(call({ direction: 'outgoing', status: 'cancelled', answered_at: null })), 'Cancelled');
});

test('calls that were never answered read as no answer or missed', () => {
  assert.equal(historyLabel(call({ status: 'missed', answered_at: null, duration_seconds: null })), 'Missed');
  assert.equal(historyLabel(call({ direction: 'outgoing', status: 'missed', answered_at: null })), 'No answer');
  assert.equal(isMissed(call({ status: 'missed', answered_at: null })), true);
  assert.equal(callStatusLine(call({ direction: 'outgoing', status: 'missed', answered_at: null }), new Date()), 'No answer');
});

test('only incoming cancelled calls count as missed', () => {
  assert.equal(isMissed(call({ status: 'cancelled' })), true);
  assert.equal(isMissed(call({ direction: 'outgoing', status: 'cancelled' })), false);
  assert.equal(isMissed(call({ status: 'declined' })), false);
});

test('the missed filter keeps only missed calls', () => {
  const calls = [call({ id: 3, status: 'cancelled' }), call({ id: 2 }), call({ id: 1, status: 'declined' })];
  assert.deepEqual(
    visibleHistory(calls, 'missed').map((item) => item.id),
    [3],
  );
  assert.equal(visibleHistory(calls, 'all').length, 3);
});

test('upserting a call replaces it by id and keeps newest first', () => {
  const calls = [call({ id: 2, status: 'ringing' }), call({ id: 1 })];
  const next = upsertCall(calls, call({ id: 2, status: 'ended' }));
  assert.deepEqual(
    next.map((item) => [item.id, item.status]),
    [
      [2, 'ended'],
      [1, 'ended'],
    ],
  );
  assert.equal(upsertCall([], call({ id: 9 }))[0].id, 9);
});

test('the incoming call is the first ringing call that was not placed by me', () => {
  assert.equal(incomingCall([call({ id: 5, direction: 'outgoing', status: 'ringing' })]), null);
  assert.equal(incomingCall([call({ id: 6, status: 'ringing' })])?.id, 6);
});

test('timers show minutes and seconds, adding hours when needed', () => {
  assert.equal(formatTimer(0), '0:00');
  assert.equal(formatTimer(65), '1:05');
  assert.equal(formatTimer(3725), '1:02:05');
});

test('status lines cover each call state', () => {
  const now = new Date('2026-12-20T10:00:17Z');
  assert.equal(callStatusLine(call({ direction: 'outgoing', status: 'ringing', answered_at: null }), now), 'Calling…');
  assert.equal(callStatusLine(call({ status: 'ringing', answered_at: null }), now), 'Ringing…');
  assert.equal(
    callStatusLine(call({ status: 'active', answered_at: '2026-12-20T10:00:05Z', ended_at: null }), now),
    'Connected • 0:12',
  );
  assert.equal(callStatusLine(call({ status: 'active', answered_at: null, ended_at: null }), now), 'Connecting…');
  assert.equal(callStatusLine(call({ status: 'ended', duration_seconds: 90 }), now), 'Call ended • 1:30');
  assert.equal(callStatusLine(call({ status: 'declined', answered_at: null }), now), 'Call declined');
  assert.equal(callStatusLine(call({ status: 'cancelled', answered_at: null }), now), 'Missed call');
});
