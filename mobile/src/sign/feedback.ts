import type { SignFeedbackInput } from '../api/ai';

export const SIGN_TEXT_MODEL_VERSION = 'text-to-sign-dictionary-v1';
const FIELD_MAX = 500;

export function buildSignFeedback(input: {
  phrase: string;
  predicted: string;
  kind: 'was_right' | 'was_wrong';
  consent?: boolean;
}): SignFeedbackInput {
  return {
    referenceText: input.phrase.slice(0, FIELD_MAX),
    predictedText: input.predicted.slice(0, FIELD_MAX),
    kind: input.kind,
    modelVersion: SIGN_TEXT_MODEL_VERSION,
    includeLandmarks: false,
    consentToContribute: input.consent === true,
  };
}

export function needsContributionConsent(flag: boolean | null | undefined): boolean {
  return flag !== true && flag !== false;
}
