import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { MessageReaction } from '../src/api/types.ts';
import {
  REACTION_OPTIONS,
  isReactionEmoji,
  myReaction,
  summarizeReactions,
} from '../src/chat/reactions.ts';

const ME = 1;
const reactions: MessageReaction[] = [
  { user_id: 2, emoji: '👍' },
  { user_id: 3, emoji: '👍' },
  { user_id: ME, emoji: '😂' },
  { user_id: 4, emoji: '🙏' },
];

test('only the offered emoji are accepted as reactions', () => {
  assert.equal(REACTION_OPTIONS.length, 6);
  assert.equal(isReactionEmoji('👍'), true);
  assert.equal(isReactionEmoji('x'), false);
  assert.equal(isReactionEmoji(''), false);
});

test('my reaction is the one I sent, or null', () => {
  assert.equal(myReaction(reactions, ME), '😂');
  assert.equal(myReaction(reactions, 99), null);
});

test('chips count each emoji in the offered order and flag mine', () => {
  assert.deepEqual(summarizeReactions(reactions, ME), [
    { emoji: '👍', label: 'Thumbs up', count: 2, mine: false },
    { emoji: '😂', label: 'Laughing', count: 1, mine: true },
    { emoji: '🙏', label: 'Thanks', count: 1, mine: false },
  ]);
});

test('no reactions gives no chips', () => {
  assert.deepEqual(summarizeReactions([], ME), []);
});
