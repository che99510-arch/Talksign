import { test } from 'node:test';
import assert from 'node:assert/strict';

import { legalPageUrl } from '../src/settings/legal.ts';

test('legal pages are served from the API host without doubled slashes', () => {
  assert.equal(legalPageUrl('https://api.example.com//', 'privacy'), 'https://api.example.com/privacy/');
  assert.equal(legalPageUrl('https://api.example.com', 'delete-account'), 'https://api.example.com/delete-account/');
});
