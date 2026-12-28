import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  appendCaptionLine,
  captionBanner,
  captionReasonText,
  confidencePercent,
  MAX_CAPTION_LINES,
  parseCaptionLine,
  parseCaptionStatus,
  type CaptionLine,
} from '../src/speech/captions.ts';
import { captionTagFor, hasVoiceFor, speechLocaleFor } from '../src/speech/language.ts';
import { base64ToBytes, pcmBytes } from '../src/calls/pcm.ts';
import { readAccessibility } from '../src/settings/accessibility.ts';

const captionPayload = {
  call_id: 7,
  speaker_id: 3,
  text: '  And so my fellow Americans  ',
  language: 'EN',
  confidence: 0.6234,
  start_ms: 2000,
  end_ms: 4000,
  sent_at: '2026-12-23T10:00:00+00:00',
};

test('speech locales follow the profile language', () => {
  assert.equal(speechLocaleFor('en'), 'en-US');
  assert.equal(speechLocaleFor('fr'), 'fr-FR');
});

test('caption tags render as EN and FR', () => {
  assert.equal(captionTagFor('en'), 'EN');
  assert.equal(captionTagFor('fr'), 'FR');
});

test('caption lines keep speaker, language, confidence and timestamps', () => {
  const line = parseCaptionLine(captionPayload);
  assert.ok(line);
  assert.equal(line.callId, 7);
  assert.equal(line.speakerId, 3);
  assert.equal(line.text, 'And so my fellow Americans');
  assert.equal(line.language, 'EN');
  assert.equal(line.confidence, 0.6234);
  assert.equal(line.startMs, 2000);
  assert.equal(line.endMs, 4000);
  assert.equal(line.sentAt, '2026-12-23T10:00:00+00:00');
});

test('malformed or blank caption payloads are rejected rather than shown', () => {
  assert.equal(parseCaptionLine(null), null);
  assert.equal(parseCaptionLine([]), null);
  assert.equal(parseCaptionLine({ ...captionPayload, text: '   ' }), null);
  assert.equal(parseCaptionLine({ ...captionPayload, confidence: '0.5' }), null);
  assert.equal(parseCaptionLine({ ...captionPayload, call_id: undefined }), null);
  assert.equal(parseCaptionLine({ ...captionPayload, sent_at: 12 }), null);
});

test('caption status parsing accepts only known states', () => {
  assert.deepEqual(parseCaptionStatus({ call_id: 7, speaker_id: 3, state: 'live', reason: null }), {
    callId: 7,
    speakerId: 3,
    state: 'live',
    reason: null,
  });
  assert.equal(parseCaptionStatus({ call_id: 7, speaker_id: 3, state: 'frozen' }), null);
  assert.equal(parseCaptionStatus({ call_id: '7', speaker_id: 3, state: 'live' }), null);
});

test('caption lines are de-duplicated and capped to the most recent lines', () => {
  let lines: CaptionLine[] = [];
  for (let index = 0; index < MAX_CAPTION_LINES + 3; index += 1) {
    const line = parseCaptionLine({ ...captionPayload, start_ms: index * 1000 });
    assert.ok(line);
    lines = appendCaptionLine(lines, line);
    lines = appendCaptionLine(lines, line);
  }
  assert.equal(lines.length, MAX_CAPTION_LINES);
  assert.equal(lines[0].startMs, 3000);
  assert.equal(lines[lines.length - 1].startMs, (MAX_CAPTION_LINES + 2) * 1000);
});

test('confidence is shown as a clamped percentage', () => {
  assert.equal(confidencePercent(0.6234), '62%');
  assert.equal(confidencePercent(1.4), '100%');
  assert.equal(confidencePercent(-0.2), '0%');
});

test('unknown server reasons get a generic explanation instead of a blank', () => {
  assert.equal(captionReasonText(null), 'the connection to the caption service was lost');
  assert.equal(captionReasonText('mystery'), 'the caption service reported an error');
  assert.match(captionReasonText('not_configured'), /not set up/);
});

test('banner explains each unavailable state explicitly', () => {
  const base = { enabled: true, captionError: null, workerSilent: false, selfStatus: null, peerStatus: null, peerName: 'Peer' };
  assert.match(
    captionBanner({ ...base, connectionOk: false }) ?? '',
    /Reconnecting/,
  );
  assert.equal(captionBanner({ ...base, connectionOk: true, enabled: false }), null);
  assert.equal(captionBanner({ ...base, connectionOk: true }), 'Starting live captions.');
  assert.equal(
    captionBanner({
      ...base,
      connectionOk: true,
      selfStatus: { callId: 1, speakerId: 1, state: 'unavailable', reason: 'not_configured' },
    }),
    'Your captions are unavailable: speech recognition is not set up on the server.',
  );
  assert.equal(
    captionBanner({
      ...base,
      connectionOk: true,
      selfStatus: { callId: 1, speakerId: 1, state: 'live', reason: null },
      peerStatus: { callId: 1, speakerId: 2, state: 'unavailable', reason: 'model_load_failed' },
    }),
    'Captions from Peer are unavailable: the speech model failed to load on the server.',
  );
  assert.equal(
    captionBanner({
      ...base,
      connectionOk: true,
      captionError: 'Permission denied',
      selfStatus: { callId: 1, speakerId: 1, state: 'live', reason: null },
    }),
    'Captions stopped: Permission denied',
  );
  assert.equal(
    captionBanner({
      ...base,
      connectionOk: true,
      selfStatus: { callId: 1, speakerId: 1, state: 'live', reason: null },
    }),
    null,
  );
});

test('base64 and PCM buffers convert to little-endian 16-bit bytes', () => {
  assert.deepEqual(Array.from(base64ToBytes('AQID')), [1, 2, 3]);
  assert.deepEqual(Array.from(base64ToBytes('AQI=')), [1, 2]);
  assert.deepEqual(Array.from(pcmBytes(new Int16Array([1, -1]))), [1, 0, 255, 255]);
  assert.deepEqual(Array.from(pcmBytes(new Float32Array([1, -1, 0]))), [255, 127, 1, 128, 0, 0]);
  assert.deepEqual(Array.from(pcmBytes('AQI=')), [1, 2]);
});

test('auto-speak typed messages defaults to off for existing accounts', () => {
  assert.equal(readAccessibility(undefined).autoSpeakTypedMessages, false);
  assert.equal(readAccessibility({ auto_speak_typed_messages: true }).autoSpeakTypedMessages, true);
});

test('a silent caption service is named explicitly instead of looking like a slow start', () => {
  const base = { enabled: true, captionError: null, selfStatus: null, peerStatus: null, peerName: 'Peer', connectionOk: true };
  assert.match(captionBanner({ ...base, workerSilent: true }) ?? '', /caption service has not responded/);
  assert.equal(captionBanner({ ...base, workerSilent: false }), 'Starting live captions.');
});

test('a device voice is matched by language, ignoring region and separator style', () => {
  const voices = [{ language: 'en_US' }, { language: 'fr-CA' }];
  assert.equal(hasVoiceFor(voices, 'fr-FR'), true);
  assert.equal(hasVoiceFor(voices, 'en-US'), true);
  assert.equal(hasVoiceFor([{ language: 'en-GB' }], 'fr-FR'), false);
  assert.equal(hasVoiceFor([], 'fr-FR'), false);
});
