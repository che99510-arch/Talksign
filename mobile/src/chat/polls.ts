import type { ChatMessage, Conversation, Poll } from '../api/types';

export const POLL_QUESTION_MAX = 255;
export const POLL_OPTION_MAX = 100;
export const POLL_OPTIONS_MAX = 12;
export const POLL_OPTIONS_MIN = 2;

export type PollDraft = { question: string; options: string[]; allowMultiple: boolean; anonymous: boolean };

export type PollCheck = { ok: true; question: string; options: string[] } | { ok: false; error: string };

export function checkPollDraft(question: string, options: string[]): PollCheck {
  const trimmedQuestion = question.trim();
  if (!trimmedQuestion) return { ok: false, error: 'Enter a question for the poll.' };
  if (Array.from(trimmedQuestion).length > POLL_QUESTION_MAX) {
    return { ok: false, error: `The question can be ${POLL_QUESTION_MAX} characters or fewer.` };
  }
  const cleaned = options.map((option) => option.trim()).filter((option) => option.length > 0);
  if (cleaned.length < POLL_OPTIONS_MIN) return { ok: false, error: 'Add at least two options.' };
  if (cleaned.length > POLL_OPTIONS_MAX) return { ok: false, error: `Use ${POLL_OPTIONS_MAX} options or fewer.` };
  if (cleaned.some((option) => Array.from(option).length > POLL_OPTION_MAX)) {
    return { ok: false, error: `Each option can be ${POLL_OPTION_MAX} characters or fewer.` };
  }
  if (new Set(cleaned.map((option) => option.toLocaleLowerCase())).size !== cleaned.length) {
    return { ok: false, error: 'Each option must be different.' };
  }
  return { ok: true, question: trimmedQuestion, options: cleaned };
}

export function toggleVote(selected: number[], optionId: number, allowMultiple: boolean): number[] {
  if (selected.includes(optionId)) return selected.filter((id) => id !== optionId);
  return allowMultiple ? [...selected, optionId] : [optionId];
}

export function myVoteIds(poll: Poll, userId: number): number[] {
  return poll.votes.filter((vote) => vote.user_id === userId).map((vote) => vote.option_id);
}

export function countFor(poll: Poll, optionId: number): number {
  return poll.votes.filter((vote) => vote.option_id === optionId).length;
}

export function canClosePoll(conversation: Conversation, message: ChatMessage, viewerId: number): boolean {
  if (!message.poll || message.poll.closed) return false;
  if (message.sender_id === viewerId) return true;
  return (
    conversation.kind === 'group' &&
    conversation.members.some((member) => member.id === viewerId && member.is_admin)
  );
}

export function voterCount(poll: Poll): number {
  return poll.voter_count;
}
