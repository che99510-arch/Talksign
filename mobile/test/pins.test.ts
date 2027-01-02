import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { Conversation } from '../src/api/types.ts';
import { canPinIn, clampPinIndex, nextPinIndex } from '../src/chat/pins.ts';

const ADMIN = 1;
const MEMBER = 2;
const group = {
  kind: 'group',
  members: [
    { id: ADMIN, display_name: 'Ada', is_admin: true },
    { id: MEMBER, display_name: 'Ben', is_admin: false },
  ],
} as unknown as Conversation;
const direct = { kind: 'direct', members: [] } as unknown as Conversation;

test('anyone in a direct chat can pin, but only admins pin in groups', () => {
  assert.equal(canPinIn(direct, MEMBER), true);
  assert.equal(canPinIn(group, ADMIN), true);
  assert.equal(canPinIn(group, MEMBER), false);
});

test('the pin banner cycles through pins and stays in range', () => {
  assert.equal(nextPinIndex(0, 3), 1);
  assert.equal(nextPinIndex(2, 3), 0);
  assert.equal(nextPinIndex(0, 1), 0);
  assert.equal(nextPinIndex(4, 0), 0);
  assert.equal(clampPinIndex(5, 3), 2);
  assert.equal(clampPinIndex(1, 0), 0);
});
