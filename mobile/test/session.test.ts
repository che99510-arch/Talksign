import { test } from 'node:test';
import assert from 'node:assert/strict';

import { restoreFailureStatus, sessionStatusFor } from '../src/session/status.ts';

test('a user who has not finished onboarding goes to the communication profile step', () => {
  assert.equal(sessionStatusFor({ onboarding_completed: false }), 'onboarding');
});

test('a user who finished onboarding goes straight into the app', () => {
  assert.equal(sessionStatusFor({ onboarding_completed: true }), 'signedIn');
});

test('an expired or rejected session on startup is signed out', () => {
  assert.equal(restoreFailureStatus({ status: 401 }), 'signedOut');
  assert.equal(restoreFailureStatus({ status: 403 }), 'signedOut');
});

test('a server error or dropped connection on startup is offline, not signed out', () => {
  assert.equal(restoreFailureStatus({ status: 500 }), 'offline');
  assert.equal(restoreFailureStatus(new TypeError('Network request failed')), 'offline');
});
