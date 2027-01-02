import type { ApiClient } from './client';
import type { Capability } from './types';

export type TextToSignClip = {
  term: string;
  gloss: string;
  clip_id: number;
  duration_ms: number | null;
  url: string;
};

export type TextToSignResult = {
  clips: TextToSignClip[];
  unknown: string[];
};

export type SignFeedbackInput = {
  referenceText: string;
  predictedText: string;
  kind: 'was_right' | 'was_wrong';
  modelVersion: string;
  includeLandmarks: boolean;
  consentToContribute: boolean;
};

export type AiApi = ReturnType<typeof createAiApi>;

export function createAiApi(client: ApiClient) {
  return {
    capabilities: () =>
      client
        .request<{ capabilities: Capability[] }>('/api/ai/capabilities/')
        .then((page) => page.capabilities),
    textToSign: (text: string) =>
      client.request<TextToSignResult>('/api/ai/text-to-sign/', { method: 'POST', body: { text } }),
    feedback: (input: SignFeedbackInput) =>
      client.request<{ id: number; saved: boolean }>('/api/ai/feedback/', {
        method: 'POST',
        body: {
          reference_text: input.referenceText,
          predicted_text: input.predictedText,
          kind: input.kind,
          model_version: input.modelVersion,
          include_landmarks: input.includeLandmarks,
          consent_to_contribute: input.consentToContribute,
        },
      }),
  };
}
