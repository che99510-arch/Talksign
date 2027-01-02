import { test } from 'node:test';
import assert from 'node:assert/strict';

import { chooseVoice, voicesForLocale, VOICE_SAMPLES } from '../src/speech/voices.ts';

const voices = [
  { identifier: 'en-us-x-1', name: 'US One', language: 'en-US', quality: 'Enhanced' },
  { identifier: 'en_gb_2', name: 'UK Two', language: 'en_GB' },
  { identifier: 'fr-fr-1', name: 'Paris', language: 'fr-FR' },
];

test('voices are filtered to the language of the locale', () => {
  assert.deepEqual(
    voicesForLocale(voices, 'en-US').map((voice) => voice.identifier),
    ['en-us-x-1', 'en_gb_2'],
  );
  assert.deepEqual(
    voicesForLocale(voices, 'fr-FR').map((voice) => voice.identifier),
    ['fr-fr-1'],
  );
});

test('a saved voice is chosen only while the device still lists it', () => {
  assert.equal(chooseVoice(voices, 'fr-fr-1')?.name, 'Paris');
  assert.equal(chooseVoice(voices, 'removed-voice'), undefined);
  assert.equal(chooseVoice(voices, ''), undefined);
  assert.equal(chooseVoice(voices, null), undefined);
});

test('voice samples exist for each supported language', () => {
  assert.ok(VOICE_SAMPLES.en.length > 0);
  assert.ok(VOICE_SAMPLES.fr.length > 0);
});
