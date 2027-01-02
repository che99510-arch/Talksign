import { test } from 'node:test';
import assert from 'node:assert/strict';

import { advanceHold, HOLD_FRAMES, nextPracticeLetter, PRACTICE_LETTERS, startHold } from '../src/sign/practice.ts';

test('practice letters skip the motion letters j and z', () => {
  assert.equal(PRACTICE_LETTERS.length, 24);
  assert.ok(!PRACTICE_LETTERS.includes('j'));
  assert.ok(!PRACTICE_LETTERS.includes('z'));
  assert.ok(PRACTICE_LETTERS.includes('a') && PRACTICE_LETTERS.includes('y'));
});

test('nextPracticeLetter never repeats the previous letter', () => {
  const previous = 'a';
  for (const roll of [0, 0.3, 0.5, 0.99]) {
    assert.notEqual(nextPracticeLetter(previous, () => roll), previous);
  }
});

test('nextPracticeLetter stays inside the practice set at the upper bound', () => {
  assert.ok(PRACTICE_LETTERS.includes(nextPracticeLetter(null, () => 0.999999)));
});

test('a letter counts only after a steady run of confident matches', () => {
  let state = startHold('b');
  for (let i = 0; i < HOLD_FRAMES - 1; i += 1) {
    const step = advanceHold(state, { label: 'b', confidence: 0.9 });
    assert.equal(step.done, false);
    state = step.state;
  }
  const finished = advanceHold(state, { label: 'b', confidence: 0.9 });
  assert.equal(finished.done, true);
});

test('a wrong letter, a weak match, or no hand resets the run', () => {
  let state = startHold('b');
  state = advanceHold(state, { label: 'b', confidence: 0.9 }).state;
  state = advanceHold(state, { label: 'b', confidence: 0.9 }).state;
  assert.equal(state.streak, 2);
  assert.equal(advanceHold(state, { label: 'c', confidence: 0.99 }).state.streak, 0);
  assert.equal(advanceHold(state, { label: 'b', confidence: 0.2 }).state.streak, 0);
  assert.equal(advanceHold(state, null).state.streak, 0);
});
