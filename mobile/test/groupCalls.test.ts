import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { GroupCall } from '../src/api/types.ts';
import type { RemoteTile } from '../src/calls/mediaTypes.ts';
import {
  captionNotice,
  chooseSpotlight,
  encodeSigning,
  liveGroupCallFor,
  nextActiveSpeaker,
  parseSigning,
  pruneStale,
  SPEAKER_HOLD_MS,
  withMember,
} from '../src/calls/groupCalls.ts';

const tile = (identity: string, speaking = false): RemoteTile => ({
  identity,
  name: identity,
  video: null,
  speaking,
});

test('the spotlight prefers a pinned tile who is still on the call', () => {
  const spotlight = chooseSpotlight({
    selfIdentity: 'user-1',
    pinnedIdentity: 'user-3',
    signers: [],
    selfSigning: false,
    activeSpeaker: { identity: 'user-2', at: 10 },
    remotes: [tile('user-2'), tile('user-3')],
  });
  assert.equal(spotlight, 'user-3');
});

test('a pin on someone who left falls back to the active speaker', () => {
  const spotlight = chooseSpotlight({
    selfIdentity: 'user-1',
    pinnedIdentity: 'user-9',
    signers: [],
    selfSigning: false,
    activeSpeaker: { identity: 'user-2', at: 10 },
    remotes: [tile('user-2')],
  });
  assert.equal(spotlight, 'user-2');
});

test('without a pin or speaker the first remote is spotlit, then self when alone', () => {
  assert.equal(
    chooseSpotlight({
      selfIdentity: 'user-1',
      pinnedIdentity: null,
      signers: [],
      selfSigning: false,
      activeSpeaker: null,
      remotes: [tile('user-4'), tile('user-5')],
    }),
    'user-4',
  );
  assert.equal(
    chooseSpotlight({
      selfIdentity: 'user-1',
      pinnedIdentity: null,
      signers: [],
      selfSigning: false,
      activeSpeaker: null,
      remotes: [],
    }),
    'user-1',
  );
});

test('a remote signer takes the spotlight ahead of the active speaker', () => {
  const spotlight = chooseSpotlight({
    selfIdentity: 'user-1',
    pinnedIdentity: null,
    signers: ['user-4'],
    selfSigning: false,
    activeSpeaker: { identity: 'user-2', at: 10 },
    remotes: [tile('user-2', true), tile('user-4')],
  });
  assert.equal(spotlight, 'user-4');
});

test('a signer who has left no longer holds the spotlight', () => {
  const spotlight = chooseSpotlight({
    selfIdentity: 'user-1',
    pinnedIdentity: null,
    signers: ['user-9'],
    selfSigning: false,
    activeSpeaker: null,
    remotes: [tile('user-2')],
  });
  assert.equal(spotlight, 'user-2');
});

test('when only I am signing my own tile is spotlit, and a pin still wins', () => {
  const remotes = [tile('user-2', true)];
  assert.equal(
    chooseSpotlight({
      selfIdentity: 'user-1',
      pinnedIdentity: null,
      signers: [],
      selfSigning: true,
      activeSpeaker: { identity: 'user-2', at: 10 },
      remotes,
    }),
    'user-1',
  );
  assert.equal(
    chooseSpotlight({
      selfIdentity: 'user-1',
      pinnedIdentity: 'user-2',
      signers: [],
      selfSigning: true,
      activeSpeaker: null,
      remotes,
    }),
    'user-2',
  );
});

test('signers keep the order they started signing and stop cleanly', () => {
  let signers = withMember([], 'user-3', true);
  signers = withMember(signers, 'user-2', true);
  signers = withMember(signers, 'user-3', true);
  assert.deepEqual(signers, ['user-3', 'user-2']);
  assert.deepEqual(withMember(signers, 'user-3', false), ['user-2']);
});

test('signers who stop sending heartbeats are dropped, others keep their place', () => {
  const signers = ['user-2', 'user-3'];
  const kept = pruneStale(signers, { 'user-2': 9_000, 'user-3': 1_000 }, 10_000, 5_000);
  assert.deepEqual(kept, ['user-2']);
  assert.equal(pruneStale(signers, { 'user-2': 9_000, 'user-3': 9_500 }, 10_000, 5_000), signers);
});

test('signing messages round trip and malformed ones are ignored', () => {
  assert.equal(parseSigning(encodeSigning(true)), true);
  assert.equal(parseSigning(encodeSigning(false)), false);
  assert.equal(parseSigning(new TextEncoder().encode('{"active":"yes"}')), null);
  assert.equal(parseSigning(new TextEncoder().encode('not json')), null);
});

test('a new speaker takes over only after the hold expires', () => {
  const first = nextActiveSpeaker(null, ['user-2'], 1000);
  assert.deepEqual(first, { identity: 'user-2', at: 1000 });

  const quietPause = nextActiveSpeaker(first, ['user-3'], 1000 + SPEAKER_HOLD_MS - 1);
  assert.equal(quietPause?.identity, 'user-2');

  const takeover = nextActiveSpeaker(first, ['user-3'], 1000 + SPEAKER_HOLD_MS);
  assert.deepEqual(takeover, { identity: 'user-3', at: 1000 + SPEAKER_HOLD_MS });
});

test('the current speaker keeps the spotlight while still speaking', () => {
  const first = nextActiveSpeaker(null, ['user-2'], 0);
  const later = nextActiveSpeaker(first, ['user-2', 'user-3'], SPEAKER_HOLD_MS * 4);
  assert.deepEqual(later, { identity: 'user-2', at: SPEAKER_HOLD_MS * 4 });
});

test('silence keeps the last speaker', () => {
  const first = nextActiveSpeaker(null, ['user-2'], 0);
  assert.equal(nextActiveSpeaker(first, [], 100000), first);
});

const call = (overrides: Partial<GroupCall>): GroupCall => ({
  id: 1,
  conversation_id: 7,
  media: 'audio',
  status: 'active',
  started_by_id: 1,
  created_at: '2026-12-29T10:00:00Z',
  ended_at: null,
  max_participants: 8,
  participants: [],
  ...overrides,
});

test('a conversation shows only its own active group call', () => {
  const calls = [
    call({ id: 1, conversation_id: 8 }),
    call({ id: 2, conversation_id: 7, status: 'ended' }),
    call({ id: 3, conversation_id: 7 }),
  ];
  assert.equal(liveGroupCallFor(7, calls)?.id, 3);
  assert.equal(liveGroupCallFor(9, calls), null);
});

test('everyone in a group call sees when captions are running and who is viewing them', () => {
  assert.equal(captionNotice(false, 0), null);
  assert.equal(captionNotice(true, 0), 'Captions are on for you. Speech from people who share it is transcribed. Nothing is saved.');
  assert.equal(captionNotice(false, 1), 'Captions are on for 1 person in this call. Speech from people who share it is transcribed. Nothing is saved.');
  assert.equal(captionNotice(true, 2), 'Captions are on for 3 people in this call. Speech from people who share it is transcribed. Nothing is saved.');
});
