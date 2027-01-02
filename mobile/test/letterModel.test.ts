import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  classifyLetter,
  letterProbabilities,
  normalizeLandmarks,
  type Landmark,
  type LetterModel,
} from '../src/sign/letterModel.ts';

const model = JSON.parse(
  readFileSync(new URL('../assets/sign/letters.json', import.meta.url), 'utf8'),
) as LetterModel;
const reference = JSON.parse(
  readFileSync(new URL('./fixtures/letter_reference.json', import.meta.url), 'utf8'),
) as { inputs: number[][]; probs: number[][]; labels: string[] };

function handAt(base: Landmark, overrides: Record<number, Landmark> = {}): Landmark[] {
  return Array.from({ length: 21 }, (_, i) => overrides[i] ?? { ...base });
}

test('normalizeLandmarks centres on the wrist and scales by wrist-to-middle-knuckle distance', () => {
  const points = handAt({ x: 0.5, y: 0.5, z: 0 }, { 9: { x: 0.5, y: 0.4, z: 0 } });
  const features = normalizeLandmarks(points, 'Right');
  assert.ok(features);
  assert.equal(features.length, 63);
  assert.deepEqual(features.slice(0, 3), [0, 0, 0]);
  assert.ok(Math.abs(features[27] - 0) < 1e-9);
  assert.ok(Math.abs(features[28] + 1) < 1e-9);
});

test('normalizeLandmarks mirrors left hands onto the right-hand layout', () => {
  const points = handAt({ x: 0.5, y: 0.5, z: 0 }, { 9: { x: 0.6, y: 0.5, z: 0 } });
  const left = normalizeLandmarks(points, 'Left');
  const right = normalizeLandmarks(handAt({ x: 0.5, y: 0.5, z: 0 }, { 9: { x: 0.4, y: 0.5, z: 0 } }), 'Right');
  assert.ok(left && right);
  left.forEach((value, i) => assert.ok(Math.abs(value - right[i]) < 1e-9, `index ${i}`));
});

test('normalizeLandmarks rejects malformed or degenerate hands', () => {
  assert.equal(normalizeLandmarks(handAt({ x: 0, y: 0, z: 0 }).slice(0, 20), 'Right'), null);
  assert.equal(normalizeLandmarks(handAt({ x: 0.5, y: 0.5, z: 0 }), 'Right'), null);
});

test('bundled letter model reproduces the training-time probabilities', () => {
  reference.inputs.forEach((input, row) => {
    const probs = letterProbabilities(model, input);
    assert.equal(probs.length, reference.labels.length);
    probs.forEach((p, i) => assert.ok(Math.abs(p - reference.probs[row][i]) < 1e-3, `row ${row} class ${i}`));
    const sum = probs.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-6);
  });
});

test('classifyLetter returns the most likely label with its confidence', () => {
  const input = reference.inputs[0];
  const result = classifyLetter(model, input);
  const best = reference.probs[0].indexOf(Math.max(...reference.probs[0]));
  assert.equal(result.label, reference.labels[best]);
  assert.ok(Math.abs(result.confidence - reference.probs[0][best]) < 1e-3);
});

test('bundled model covers the digits and letters of the training set', () => {
  assert.equal(model.labels.length, 36);
  assert.ok(model.labels.includes('a') && model.labels.includes('z') && model.labels.includes('0'));
});
