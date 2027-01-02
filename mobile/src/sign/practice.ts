import type { Landmark, LetterPrediction } from './letterModel';

export type HandFrame = { points: Landmark[]; handedness: 'Left' | 'Right' };

export type CameraStatus = { kind: 'loading' | 'ready' } | { kind: 'error'; message: string };

// j and z are motion letters; a single still frame cannot tell them apart.
export const PRACTICE_LETTERS = 'abcdefghiklmnopqrstuvwxy'.split('');

export const HOLD_FRAMES = 8;
export const MIN_CONFIDENCE = 0.6;

export type HoldState = { target: string; streak: number };

export function nextPracticeLetter(previous: string | null, random: () => number = Math.random): string {
  const pool = previous ? PRACTICE_LETTERS.filter((letter) => letter !== previous) : PRACTICE_LETTERS;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

export function startHold(target: string): HoldState {
  return { target, streak: 0 };
}

export function advanceHold(
  state: HoldState,
  prediction: LetterPrediction | null,
): { state: HoldState; done: boolean } {
  const matches = prediction !== null && prediction.label === state.target && prediction.confidence >= MIN_CONFIDENCE;
  const streak = matches ? state.streak + 1 : 0;
  return { state: { target: state.target, streak }, done: streak >= HOLD_FRAMES };
}
