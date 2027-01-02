import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { ChatMessage, Conversation, Poll } from '../src/api/types.ts';
import { replyPreviewText } from '../src/chat/replies.ts';
import { canClosePoll, checkPollDraft, countFor, myVoteIds, toggleVote, voterCount } from '../src/chat/polls.ts';

const poll: Poll = {
  id: 5,
  question: 'Lunch?',
  closed: false,
  allow_multiple: false,
  anonymous: false,
  voter_count: 3,
  options: [
    { id: 11, text: 'Pizza' },
    { id: 12, text: 'Sushi' },
  ],
  votes: [
    { user_id: 1, option_id: 11 },
    { user_id: 2, option_id: 12 },
    { user_id: 3, option_id: 12 },
  ],
};

test('a poll draft is trimmed, drops blank options and keeps order', () => {
  const check = checkPollDraft('  Lunch?  ', [' Pizza ', '', 'Sushi ']);
  assert.deepEqual(check, { ok: true, question: 'Lunch?', options: ['Pizza', 'Sushi'] });
});

test('a poll draft needs a question and at least two different options', () => {
  assert.equal(checkPollDraft('  ', ['A', 'B']).ok, false);
  assert.equal(checkPollDraft('Q?', ['Only']).ok, false);
  assert.equal(checkPollDraft('Q?', ['Tea', ' tea ']).ok, false);
  assert.equal(checkPollDraft('Q?', ['A', 'B', ...Array.from({ length: 11 }, (_, n) => `Option ${n}`)]).ok, false);
  assert.equal(checkPollDraft('Q?', ['A'.repeat(101), 'B']).ok, false);
  assert.equal(checkPollDraft('Q'.repeat(256), ['A', 'B']).ok, false);
});

test('a single-choice poll keeps one selection and a tap on it retracts the vote', () => {
  assert.deepEqual(toggleVote([], 11, false), [11]);
  assert.deepEqual(toggleVote([11], 12, false), [12]);
  assert.deepEqual(toggleVote([12], 12, false), []);
});

test('a multiple-choice poll adds and removes individual options', () => {
  assert.deepEqual(toggleVote([11], 12, true), [11, 12]);
  assert.deepEqual(toggleVote([11, 12], 11, true), [12]);
});

test('vote counts and the viewer selection come from the poll votes', () => {
  assert.deepEqual(myVoteIds(poll, 2), [12]);
  assert.deepEqual(myVoteIds(poll, 9), []);
  assert.equal(countFor(poll, 12), 2);
  assert.equal(countFor(poll, 11), 1);
  assert.equal(voterCount(poll), 3);
});

test('an anonymous poll counts its voters from the server, not the hidden ids', () => {
  const anonymous: Poll = {
    ...poll,
    anonymous: true,
    voter_count: 2,
    votes: [
      { user_id: null, option_id: 11 },
      { user_id: null, option_id: 12 },
    ],
  };
  assert.equal(voterCount(anonymous), 2);
  assert.equal(countFor(anonymous, 12), 1);
});

test('a poll reply preview names the poll and shows its question', () => {
  assert.equal(replyPreviewText({ kind: 'poll', body: 'Lunch?' }), 'Poll: Lunch?');
});

test('the poll author, or a group admin in a group, can close an open poll', () => {
  const poll = { id: 1, question: 'Lunch?', allow_multiple: false, anonymous: false, closed: false, options: [], votes: [], voter_count: 0 };
  const message = (sender_id: number, pollData: Poll | null = poll) => ({ id: 1, sender_id, poll: pollData }) as unknown as ChatMessage;
  const member = (id: number, is_admin: boolean) => ({ id, display_name: `m${id}`, is_admin }) as never;
  const direct = { kind: 'direct', members: [member(1, false), member(2, false)] } as unknown as Conversation;
  const group = { kind: 'group', members: [member(1, false), member(2, true), member(3, false)] } as unknown as Conversation;

  assert.equal(canClosePoll(direct, message(1), 1), true);
  assert.equal(canClosePoll(direct, message(1), 2), false);
  assert.equal(canClosePoll(group, message(3), 2), true);
  assert.equal(canClosePoll(group, message(2), 3), false);
  assert.equal(canClosePoll(group, message(3), 3), true);
  assert.equal(canClosePoll(group, message(3, { ...poll, closed: true }), 3), false);
  assert.equal(canClosePoll(group, message(3, null), 3), false);
});
