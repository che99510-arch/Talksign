import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decodeCaptionEnvelope, encodeCaptionPrefs } from '../src/calls/captionTransport.ts';

test('caption envelopes decode from the worker payload', () => {
  const payload = new TextEncoder().encode(JSON.stringify({ event: 'call.caption', data: { text: 'hello' } }));
  assert.deepEqual(decodeCaptionEnvelope(payload), { event: 'call.caption', data: { text: 'hello' } });
});

test('malformed caption payloads are ignored', () => {
  const encode = (text: string) => new TextEncoder().encode(text);
  assert.equal(decodeCaptionEnvelope(encode('not json')), null);
  assert.equal(decodeCaptionEnvelope(encode('[1,2]')), null);
  assert.equal(decodeCaptionEnvelope(encode('{"data":{}}')), null);
});

test('caption preferences encode the toggle and language the worker expects', () => {
  const decoded = JSON.parse(new TextDecoder().decode(encodeCaptionPrefs(true, 'fr')));
  assert.deepEqual(decoded, { enabled: true, language: 'fr' });
});
