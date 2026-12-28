export const SIGN_VIDEO_MAX_MS = 60_000;
export const SIGN_VIDEO_MIN_MS = 1_000;
export const SIGN_CAPTION_MAX = 500;

export type SignVideoDraft = { uri: string; durationMs: number; caption: string };
