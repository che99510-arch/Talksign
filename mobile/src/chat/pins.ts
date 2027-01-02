import type { Conversation } from '../api/types';

export function canPinIn(conversation: Conversation, viewerId: number): boolean {
  return (
    conversation.kind === 'direct' ||
    conversation.members.some((member) => member.id === viewerId && member.is_admin)
  );
}

export function clampPinIndex(index: number, count: number): number {
  return count === 0 ? 0 : Math.min(index, count - 1);
}

export function nextPinIndex(index: number, count: number): number {
  return count === 0 ? 0 : (clampPinIndex(index, count) + 1) % count;
}
