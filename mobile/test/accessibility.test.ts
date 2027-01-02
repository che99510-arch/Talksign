import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  accessibilityPatch,
  clampCaptionSize,
  DEFAULT_AAC_PHRASES,
  DEFAULT_CAPTION_SIZE,
  MAX_AAC_PHRASES,
  MAX_CAPTION_SIZE,
  MAX_PHRASE_LENGTH,
  MIN_CAPTION_SIZE,
  normalizePhrases,
  readAccessibility,
} from '../src/settings/accessibility.ts';

test('caption size is clamped to the supported range', () => {
  assert.equal(clampCaptionSize(4), MIN_CAPTION_SIZE);
  assert.equal(clampCaptionSize(99), MAX_CAPTION_SIZE);
  assert.equal(clampCaptionSize(20.4), 20);
});

test('missing settings fall back to defaults', () => {
  assert.deepEqual(readAccessibility(undefined), {
    captionFontSize: DEFAULT_CAPTION_SIZE,
    aacPhrases: DEFAULT_AAC_PHRASES,
    autoSpeakTypedMessages: false,
    autoPlaySignClips: true,
    highContrast: false,
    speechVoice: null,
  });
});

test('saved phrases replace the defaults, including an intentionally empty list', () => {
  assert.deepEqual(readAccessibility({ aac_quick_phrases: ['Hi'] }).aacPhrases, ['Hi']);
  assert.deepEqual(readAccessibility({ aac_quick_phrases: [] }).aacPhrases, []);
});

test('phrases are trimmed, deduplicated case-insensitively, and capped', () => {
  assert.deepEqual(normalizePhrases(['  Yes ', '', 'yes', 'No']), ['Yes', 'No']);
  const long = 'x'.repeat(MAX_PHRASE_LENGTH + 20);
  assert.equal(normalizePhrases([long])[0].length, MAX_PHRASE_LENGTH);
  const many = Array.from({ length: MAX_AAC_PHRASES + 10 }, (_, index) => `phrase ${index}`);
  assert.equal(normalizePhrases(many).length, MAX_AAC_PHRASES);
});

test('the accessibility patch keeps settings it does not change', () => {
  const patch = accessibilityPatch(
    { caption_font_size: 22, high_contrast: true },
    { aac_quick_phrases: ['Hello'] },
  );
  assert.deepEqual(patch, {
    accessibility_settings: { caption_font_size: 22, high_contrast: true, aac_quick_phrases: ['Hello'] },
  });
  assert.deepEqual(accessibilityPatch(undefined, { caption_font_size: 14 }), {
    accessibility_settings: { caption_font_size: 14 },
  });
});

test('incoming sign clips auto-play unless the setting is turned off', () => {
  assert.equal(readAccessibility(undefined).autoPlaySignClips, true);
  assert.equal(readAccessibility({ auto_play_sign_clips: false }).autoPlaySignClips, false);
});

test('high contrast is off by default and follows the saved setting', () => {
  assert.equal(readAccessibility(undefined).highContrast, false);
  assert.equal(readAccessibility({ high_contrast: true }).highContrast, true);
});

test('a saved speech voice is read, and an empty one means the device default', () => {
  assert.equal(readAccessibility({ speech_voice: 'voice-abc' }).speechVoice, 'voice-abc');
  assert.equal(readAccessibility({ speech_voice: '' }).speechVoice, null);
});
