export type Landmark = { x: number; y: number; z: number };

export type LetterModel = {
  version: number;
  labels: string[];
  activation: 'relu';
  layers: { weights: number[][]; bias: number[] }[];
};

export type LetterPrediction = { label: string; confidence: number };

export const HAND_LANDMARK_COUNT = 21;
const MIDDLE_MCP = 9;

export function normalizeLandmarks(points: Landmark[], handedness: 'Left' | 'Right'): number[] | null {
  if (points.length !== HAND_LANDMARK_COUNT) return null;
  const mirror = handedness === 'Left' ? -1 : 1;
  const base = points[0];
  const relative = points.map((p) => ({
    x: mirror * (p.x - base.x),
    y: p.y - base.y,
    z: p.z - base.z,
  }));
  const ref = relative[MIDDLE_MCP];
  const scale = Math.hypot(ref.x, ref.y, ref.z);
  if (scale < 1e-6) return null;
  return relative.flatMap((p) => [p.x / scale, p.y / scale, p.z / scale]);
}

export function classifyLetter(model: LetterModel, features: number[]): LetterPrediction {
  const probabilities = letterProbabilities(model, features);
  let best = 0;
  for (let i = 1; i < probabilities.length; i += 1) {
    if (probabilities[i] > probabilities[best]) best = i;
  }
  return { label: model.labels[best], confidence: probabilities[best] };
}

export function letterProbabilities(model: LetterModel, features: number[]): number[] {
  let activations = features;
  model.layers.forEach((layer, index) => {
    const last = index === model.layers.length - 1;
    activations = layer.bias.map((bias, j) => {
      let sum = bias;
      for (let k = 0; k < activations.length; k += 1) sum += activations[k] * layer.weights[k][j];
      return last ? sum : Math.max(0, sum);
    });
  });
  return softmax(activations);
}

function softmax(values: number[]): number[] {
  const max = Math.max(...values);
  const exps = values.map((v) => Math.exp(v - max));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map((v) => v / total);
}
