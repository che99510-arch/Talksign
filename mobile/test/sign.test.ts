import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { ApiClient } from '../src/api/client.ts';
import { createAiApi } from '../src/api/ai.ts';
import { buildSignFeedback, needsContributionConsent, SIGN_TEXT_MODEL_VERSION } from '../src/sign/feedback.ts';

type Call = { path: string; method?: string; body?: unknown };

function fakeClient(response: unknown = {}) {
  const calls: Call[] = [];
  const client = {
    storage: { read: async () => null, write: async () => {}, clear: async () => {} },
    request: async (path: string, options?: { method?: string; body?: unknown }) => {
      calls.push({ path, method: options?.method, body: options?.body });
      return response;
    },
  };
  return { client: client as unknown as ApiClient, calls };
}

test('feedback never includes landmarks or consent, since no camera recognition ships', () => {
  const payload = buildSignFeedback({ phrase: 'hello', predicted: 'HELLO', kind: 'was_right' });
  assert.deepEqual(payload, {
    referenceText: 'hello',
    predictedText: 'HELLO',
    kind: 'was_right',
    modelVersion: SIGN_TEXT_MODEL_VERSION,
    includeLandmarks: false,
    consentToContribute: false,
  });
});

test('feedback text is capped to the backend field length', () => {
  const long = 'x'.repeat(900);
  const payload = buildSignFeedback({ phrase: long, predicted: long, kind: 'was_wrong' });
  assert.equal(payload.referenceText.length, 500);
  assert.equal(payload.predictedText.length, 500);
});

test('feedback posts snake_case fields to the feedback endpoint', async () => {
  const { client, calls } = fakeClient({ id: 4, saved: true });
  const api = createAiApi(client);
  const saved = await api.feedback(buildSignFeedback({ phrase: 'thank you', predicted: 'THANK-YOU', kind: 'was_right' }));
  assert.deepEqual(saved, { id: 4, saved: true });
  assert.deepEqual(calls[0], {
    path: '/api/ai/feedback/',
    method: 'POST',
    body: {
      reference_text: 'thank you',
      predicted_text: 'THANK-YOU',
      kind: 'was_right',
      model_version: SIGN_TEXT_MODEL_VERSION,
      include_landmarks: false,
      consent_to_contribute: false,
    },
  });
});

test('text to sign posts the phrase and returns clips and unknown words', async () => {
  const { client, calls } = fakeClient({ clips: [], unknown: ['zebra'] });
  const result = await createAiApi(client).textToSign('zebra');
  assert.deepEqual(result, { clips: [], unknown: ['zebra'] });
  assert.deepEqual(calls[0], { path: '/api/ai/text-to-sign/', method: 'POST', body: { text: 'zebra' } });
});

test('feedback contributes only when the user has consented', () => {
  const declined = buildSignFeedback({ phrase: 'hello', predicted: 'HELLO', kind: 'was_right', consent: false });
  const agreed = buildSignFeedback({ phrase: 'hello', predicted: 'HELLO', kind: 'was_right', consent: true });
  assert.equal(declined.consentToContribute, false);
  assert.equal(agreed.consentToContribute, true);
  assert.equal(agreed.includeLandmarks, false);
});

test('consent is asked only until the user has answered once', () => {
  assert.equal(needsContributionConsent(null), true);
  assert.equal(needsContributionConsent(undefined), true);
  assert.equal(needsContributionConsent(true), false);
  assert.equal(needsContributionConsent(false), false);
});
