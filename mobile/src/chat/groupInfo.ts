import type { Conversation } from '../api/types';

export const GROUP_TITLE_MAX = 100;
export const GROUP_DESCRIPTION_MAX = 2048;

export type GroupDraft = { title: string; description: string };

export function groupDraftProblem(draft: GroupDraft): string | null {
  if (!draft.title.trim()) return 'Give the group a name.';
  if (draft.title.trim().length > GROUP_TITLE_MAX) return `The name must be ${GROUP_TITLE_MAX} characters or fewer.`;
  if (draft.description.trim().length > GROUP_DESCRIPTION_MAX) {
    return `The description must be ${GROUP_DESCRIPTION_MAX} characters or fewer.`;
  }
  return null;
}

export function groupPatchFor(conversation: Conversation, draft: GroupDraft): { title?: string; description?: string } {
  const patch: { title?: string; description?: string } = {};
  const title = draft.title.trim();
  if (title !== conversation.title) patch.title = title;
  const description = draft.description.trim();
  if (description !== conversation.description) patch.description = description;
  return patch;
}

const INVITE_CODE_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function inviteCodeFrom(input: string): string | null {
  const code = input.trim();
  return INVITE_CODE_PATTERN.test(code) ? code : null;
}
