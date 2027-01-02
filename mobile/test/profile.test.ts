import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { Profile } from '../src/api/types.ts';
import {
  cleanUsername,
  DISPLAY_NAME_MAX,
  FULL_NAME_MAX,
  photoProblem,
  PHOTO_MAX_BYTES,
  profileDraftProblem,
  profilePatchFor,
} from '../src/settings/profile.ts';

const profile = {
  full_name: 'Ada Lovelace',
  display_name: 'Ada',
  username: 'ada',
} as Profile;

test('usernames are trimmed, lowercased, and stripped of leading @', () => {
  assert.equal(cleanUsername('  @Ada_L '), 'ada_l');
  assert.equal(cleanUsername('@@ada'), 'ada');
  assert.equal(cleanUsername('   '), '');
});

test('the draft needs a full name and respects the length limits', () => {
  const base = { full_name: 'Ada', display_name: '', username: '' };
  assert.equal(profileDraftProblem(base), null);
  assert.equal(profileDraftProblem({ ...base, full_name: '   ' }), 'Enter your full name.');
  assert.equal(
    profileDraftProblem({ ...base, full_name: 'x'.repeat(FULL_NAME_MAX + 1) }),
    `Full name must be ${FULL_NAME_MAX} characters or fewer.`,
  );
  assert.equal(
    profileDraftProblem({ ...base, display_name: 'x'.repeat(DISPLAY_NAME_MAX + 1) }),
    `Display name must be ${DISPLAY_NAME_MAX} characters or fewer.`,
  );
});

test('the patch contains only the fields that changed', () => {
  assert.deepEqual(profilePatchFor(profile, { full_name: 'Ada Lovelace', display_name: 'Ada', username: 'ada' }), {});
  assert.deepEqual(
    profilePatchFor(profile, { full_name: ' Ada King ', display_name: 'Ada', username: 'ada' }),
    { full_name: 'Ada King' },
  );
  assert.deepEqual(
    profilePatchFor(profile, { full_name: 'Ada Lovelace', display_name: 'A', username: '@Ada_L' }),
    { display_name: 'A', username: 'ada_l' },
  );
});

test('clearing the username sends null so the server removes it', () => {
  assert.deepEqual(profilePatchFor(profile, { full_name: 'Ada Lovelace', display_name: 'Ada', username: '' }), {
    username: null,
  });
  const noUsername = { ...profile, username: null } as Profile;
  assert.deepEqual(profilePatchFor(noUsername, { full_name: 'Ada Lovelace', display_name: 'Ada', username: '' }), {});
});

test('photos must be JPEG, PNG, or WebP and at most 5 MB', () => {
  assert.equal(photoProblem({ mimeType: 'image/jpeg', fileSize: 1000 }), null);
  assert.equal(photoProblem({ mimeType: null, fileSize: null }), null);
  assert.equal(photoProblem({ mimeType: 'image/gif' }), 'Use a JPEG, PNG or WebP photo.');
  assert.equal(photoProblem({ mimeType: 'image/png', fileSize: PHOTO_MAX_BYTES + 1 }), 'Photo must be 5 MB or smaller.');
});
