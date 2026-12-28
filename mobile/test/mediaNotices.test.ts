import { test } from 'node:test';
import assert from 'node:assert/strict';

import { failureNotice } from '../src/calls/mediaNotices.ts';

test('a failed optional feature names it and says the call continues', () => {
  assert.equal(
    failureNotice('Camera', new Error('Permission denied')),
    'Camera could not start: Permission denied. The call continues without it.',
  );
});

test('a non-Error failure still produces a notice', () => {
  assert.equal(failureNotice('Speaker', 'boom'), 'Speaker could not start: unknown error. The call continues without it.');
});
