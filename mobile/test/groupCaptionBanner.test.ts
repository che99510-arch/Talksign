import assert from 'node:assert/strict';
import { test } from 'node:test';

import { groupCaptionBanner } from '../src/speech/captions.ts';

test('group caption banner names the member whose captions are unavailable', () => {
  const base = {
    connectionOk: true,
    enabled: true,
    hasRoom: true,
    captionError: null,
    workerSilent: false,
    selfId: 1,
    nameOf: (id: number) => `Member ${id}`,
  };
  assert.equal(
    groupCaptionBanner({
      ...base,
      statuses: { 1: { callId: 7, speakerId: 1, state: 'live', reason: null }, 4: { callId: 7, speakerId: 4, state: 'unavailable', reason: 'model_load_failed' } },
    }),
    'Captions from Member 4 are unavailable: the speech model failed to load on the server.',
  );
  assert.equal(groupCaptionBanner({ ...base, hasRoom: false, statuses: {} }), 'Captions start once the call media connects.');
  assert.equal(
    groupCaptionBanner({ ...base, enabled: false, statuses: {} }),
    null,
  );
});
