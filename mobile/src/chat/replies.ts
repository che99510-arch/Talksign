import type { Conversation, MessageKind } from '../api/types';

export const REPLY_PREVIEW_MAX = 120;

const CAPTIONED_KIND_LABELS: Partial<Record<MessageKind, string>> = {
  sign_video: 'Sign clip',
  voice_note: 'Voice note',
  poll: 'Poll',
};

export function replyPreviewText(message: { kind: MessageKind; body: string }): string {
  const label = CAPTIONED_KIND_LABELS[message.kind];
  const text = label ? (message.body ? `${label}: ${message.body}` : label) : message.body;
  return truncatePreview(text);
}

export function truncatePreview(text: string, max = REPLY_PREVIEW_MAX): string {
  const characters = Array.from(text.replace(/\s+/g, ' ').trim());
  if (characters.length <= max) return characters.join('');
  return `${characters.slice(0, max - 1).join('')}…`;
}

export function replySenderName(conversation: Conversation, senderId: number, currentUserId: number): string {
  if (senderId === currentUserId) return 'You';
  return conversation.members.find((member) => member.id === senderId)?.display_name || 'Member';
}
