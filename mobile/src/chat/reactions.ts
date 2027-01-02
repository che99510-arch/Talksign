import type { MessageReaction } from '../api/types';

export const REACTION_OPTIONS = [
  { emoji: '👍', label: 'Thumbs up' },
  { emoji: '❤️', label: 'Heart' },
  { emoji: '😂', label: 'Laughing' },
  { emoji: '😮', label: 'Surprised' },
  { emoji: '😢', label: 'Crying' },
  { emoji: '🙏', label: 'Thanks' },
] as const;

export type ReactionChip = { emoji: string; label: string; count: number; mine: boolean };

export function isReactionEmoji(value: string): boolean {
  return REACTION_OPTIONS.some((option) => option.emoji === value);
}

export function myReaction(reactions: MessageReaction[], myId: number): string | null {
  return reactions.find((reaction) => reaction.user_id === myId)?.emoji ?? null;
}

export function summarizeReactions(reactions: MessageReaction[], myId: number): ReactionChip[] {
  return REACTION_OPTIONS.flatMap(({ emoji, label }) => {
    const matching = reactions.filter((reaction) => reaction.emoji === emoji);
    if (matching.length === 0) return [];
    return [{ emoji, label, count: matching.length, mine: matching.some((reaction) => reaction.user_id === myId) }];
  });
}
