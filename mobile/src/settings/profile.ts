import type { Profile, ProfilePatch } from '../api/types';

export const FULL_NAME_MAX = 150;
export const DISPLAY_NAME_MAX = 50;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export type ProfileDraft = { full_name: string; display_name: string; username: string };

export function cleanUsername(value: string): string {
  return value.trim().replace(/^@+/, '').toLowerCase();
}

export function profileDraftProblem(draft: ProfileDraft): string | null {
  const fullName = draft.full_name.trim();
  if (!fullName) return 'Enter your full name.';
  if (fullName.length > FULL_NAME_MAX) return `Full name must be ${FULL_NAME_MAX} characters or fewer.`;
  if (draft.display_name.trim().length > DISPLAY_NAME_MAX) {
    return `Display name must be ${DISPLAY_NAME_MAX} characters or fewer.`;
  }
  return null;
}

export function profilePatchFor(profile: Profile, draft: ProfileDraft): ProfilePatch {
  const patch: ProfilePatch = {};
  const fullName = draft.full_name.trim();
  if (fullName !== profile.full_name) patch.full_name = fullName;
  const displayName = draft.display_name.trim();
  if (displayName !== profile.display_name) patch.display_name = displayName;
  const username = cleanUsername(draft.username);
  if (username !== (profile.username ?? '')) patch.username = username || null;
  return patch;
}

export function photoProblem(asset: { mimeType?: string | null; fileSize?: number | null }): string | null {
  if (asset.mimeType && !PHOTO_TYPES.includes(asset.mimeType)) return 'Use a JPEG, PNG or WebP photo.';
  if (asset.fileSize && asset.fileSize > PHOTO_MAX_BYTES) return 'Photo must be 5 MB or smaller.';
  return null;
}
