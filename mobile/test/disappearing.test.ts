import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { Conversation } from '../src/api/types.ts';
import { DISAPPEARING_OPTIONS, canChangeDisappearingIn, disappearingLabel } from '../src/chat/disappearing.ts';

const group = {
  kind: 'group',
  members: [
    { id: 1, display_name: 'Alice', is_admin: true },
    { id: 2, display_name: 'Bob', is_admin: false },
  ],
} as unknown as Conversation;

const direct = { kind: 'direct', members: [] } as unknown as Conversation;

test('the sheet offers off and the three timers the server accepts', () => {
  assert.deepEqual(
    DISAPPEARING_OPTIONS.map((option) => option.seconds),
    [null, 86400, 604800, 7776000],
  );
});

test('labels match the chosen timer and fall back to off', () => {
  assert.equal(disappearingLabel(null), 'Off');
  assert.equal(disappearingLabel(604800), '7 days');
  assert.equal(disappearingLabel(3600), 'Off');
});

test('only group admins can change the timer in a group', () => {
  assert.equal(canChangeDisappearingIn(group, 1), true);
  assert.equal(canChangeDisappearingIn(group, 2), false);
});

test('either person in a direct chat can change the timer', () => {
  assert.equal(canChangeDisappearingIn(direct, 1), true);
  assert.equal(canChangeDisappearingIn(direct, 2), true);
});
