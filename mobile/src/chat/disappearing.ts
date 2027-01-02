import type { Conversation } from '../api/types';

export const DISAPPEARING_OPTIONS: ReadonlyArray<{ seconds: number | null; label: string }> = [
  { seconds: null, label: 'Off' },
  { seconds: 86400, label: '24 hours' },
  { seconds: 604800, label: '7 days' },
  { seconds: 7776000, label: '90 days' },
];

export function disappearingLabel(seconds: number | null): string {
  return DISAPPEARING_OPTIONS.find((option) => option.seconds === seconds)?.label ?? 'Off';
}

export function canChangeDisappearingIn(conversation: Conversation, viewerId: number): boolean {
  return (
    conversation.kind === 'direct' ||
    conversation.members.some((member) => member.id === viewerId && member.is_admin)
  );
}
