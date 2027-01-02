import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decodeCaptionEnvelope, encodeCaptionPrefs, parseCaptionPrefs } from '../src/calls/captionTransport.ts';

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
  assert.deepEqual(decoded, { enabled: true, language: 'fr', share_speech: true });
});

test('a member can turn off sharing their speech, and the setting survives the round trip', () => {
  const payload = encodeCaptionPrefs(true, 'en', false);
  assert.deepEqual(parseCaptionPrefs(payload), { enabled: true, language: 'en', shareSpeech: false });
});

test('caption preferences without a sharing flag default to sharing', () => {
  const payload = new TextEncoder().encode(JSON.stringify({ enabled: false, language: 'en' }));
  assert.deepEqual(parseCaptionPrefs(payload), { enabled: false, language: 'en', shareSpeech: true });
  assert.equal(parseCaptionPrefs(new TextEncoder().encode('{"enabled":"yes","language":"en"}')), null);
});
