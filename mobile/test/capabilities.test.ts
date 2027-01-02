import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { ApiClient } from '../src/api/client.ts';
import { createAiApi } from '../src/api/ai.ts';
import { tierLabel } from '../src/components/capabilityTiers.ts';

test('each tier has a plain label', () => {
  assert.equal(tierLabel({ tier: 'verified', available: true }), 'Reviewed by Deaf reviewers');
  assert.equal(tierLabel({ tier: 'human', available: true }), 'Human interpreter');
  assert.equal(tierLabel({ tier: 'automatic', available: true }), 'Automatic');
  assert.equal(tierLabel({ tier: 'unavailable', available: true }), 'Not available');
});

test('an unavailable feature is labelled as such whatever its tier', () => {
  assert.equal(tierLabel({ tier: 'verified', available: false }), 'Not available now');
  assert.equal(tierLabel({ tier: 'automatic', available: false }), 'Not available now');
});

test('capabilities are read from the AI endpoint', async () => {
  const paths: string[] = [];
  const client = {
    request: async (path: string) => {
      paths.push(path);
      return { capabilities: [{ id: 'interpreter', label: 'Interpreter', tier: 'human', available: true, summary: '' }] };
    },
  };
  const list = await createAiApi(client as unknown as ApiClient).capabilities();
  assert.deepEqual(paths, ['/api/ai/capabilities/']);
  assert.equal(list[0].id, 'interpreter');
});
