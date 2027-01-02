import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:8000';
const stamp = Date.now();
const password = 'Correct-horse-battery-9';

type Json = Record<string, any>;

async function call(
  method: string,
  path: string,
  { token, json }: { token?: string; json?: unknown } = {},
): Promise<{ status: number; data: Json }> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: json === undefined ? undefined : JSON.stringify(json),
  });
  const text = await response.text();
  let data: Json = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { status: response.status, data };
}

type Account = { id: number; token: string };

async function account(label: string): Promise<Account> {
  const res = await call('POST', '/api/auth/register/', {
    json: { email: `e2e-poll-${stamp}-${label}@example.com`, password, full_name: `Poll ${label}` },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const token = res.data.access as string;
  const patched = await call('PATCH', '/api/auth/me/', { token, json: { discoverable: true } });
  assert.equal(patched.status, 200, JSON.stringify(patched.data));
  return { id: res.data.user.id as number, token };
}

const alice: Account = { id: 0, token: '' };
const bob: Account = { id: 0, token: '' };
const carol: Account = { id: 0, token: '' };
const dave: Account = { id: 0, token: '' };
const erin: Account = { id: 0, token: '' };
let groupId = 0;
let note = 0;
let lunch: Json = {};
let pizzaId = 0;
let sushiId = 0;
let saladId = 0;

const createPoll = (who: Account, body: Json) =>
  call('POST', `/api/chat/conversations/${groupId}/polls/`, { token: who.token, json: body });
const vote = (who: Account, messageId: number, optionIds: number[]) =>
  call('PUT', `/api/chat/messages/${messageId}/poll/vote/`, { token: who.token, json: { option_ids: optionIds } });
const listed = async (who: Account, messageId: number) => {
  const page = await call('GET', `/api/chat/conversations/${groupId}/messages/`, { token: who.token });
  return page.data.results.find((m: Json) => m.id === messageId) ?? null;
};

test('setup: a group with alice as admin and a note to reply to', async () => {
  Object.assign(alice, await account('alice'));
  Object.assign(bob, await account('bob'));
  Object.assign(carol, await account('carol'));
  Object.assign(dave, await account('dave'));
  Object.assign(erin, await account('erin'));

  const group = await call('POST', '/api/chat/conversations/', {
    token: alice.token,
    json: { kind: 'group', title: 'Lunch crew', user_ids: [bob.id, dave.id] },
  });
  assert.equal(group.status, 201, JSON.stringify(group.data));
  groupId = group.data.id;

  const sent = await call('POST', `/api/chat/conversations/${groupId}/messages/`, {
    token: alice.token,
    json: { kind: 'text', body: 'Where should we eat?' },
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.data));
  note = sent.data.id;
});

test('a member can start a poll and it arrives as a poll message with its options', async () => {
  const res = await createPoll(bob, {
    question: 'Lunch?',
    options: ['Pizza', 'Sushi', 'Salad'],
    reply_to_id: note,
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.equal(res.data.kind, 'poll');
  assert.equal(res.data.reply_to_id, note);
  assert.equal(res.data.reply_to.body, 'Where should we eat?');
  assert.deepEqual(res.data.poll.options.map((o: Json) => o.text), ['Pizza', 'Sushi', 'Salad']);
  lunch = res.data;
  [pizzaId, sushiId, saladId] = res.data.poll.options.map((o: Json) => o.id);
});

test('a poll needs two different options and cannot be posted as a raw message', async () => {
  const single = await createPoll(alice, { question: 'Too few?', options: ['Only'] });
  assert.equal(single.status, 400, JSON.stringify(single.data));

  const twins = await createPoll(alice, { question: 'Twins?', options: ['Tea', 'tea'] });
  assert.equal(twins.status, 400, JSON.stringify(twins.data));

  const raw = await call('POST', `/api/chat/conversations/${groupId}/messages/`, {
    token: alice.token,
    json: { kind: 'poll', body: 'Fake' },
  });
  assert.equal(raw.status, 400, JSON.stringify(raw.data));
});

test('a single-choice vote replaces the earlier choice and everyone sees the counts', async () => {
  assert.equal((await vote(alice, lunch.id, [pizzaId])).status, 200);
  const switched = await vote(alice, lunch.id, [sushiId]);
  assert.equal(switched.status, 200, JSON.stringify(switched.data));
  assert.deepEqual(switched.data.poll.votes, [{ user_id: alice.id, option_id: sushiId }]);

  assert.equal((await vote(bob, lunch.id, [sushiId])).status, 200);
  const seenByDave = await listed(dave, lunch.id);
  assert.equal(seenByDave.poll.votes.length, 2);
  assert.equal(seenByDave.poll.votes.filter((v: Json) => v.option_id === sushiId).length, 2);
});

test('a single-choice poll rejects a second option and an empty vote retracts', async () => {
  const two = await vote(alice, lunch.id, [pizzaId, saladId]);
  assert.equal(two.status, 400, JSON.stringify(two.data));

  const retracted = await vote(bob, lunch.id, []);
  assert.equal(retracted.status, 200, JSON.stringify(retracted.data));
  assert.deepEqual(retracted.data.poll.votes, [{ user_id: alice.id, option_id: sushiId }]);
});

test('votes must be options of the same poll', async () => {
  const other = await createPoll(alice, { question: 'Other?', options: ['Yes', 'No'] });
  const foreign = other.data.poll.options[0].id;
  const res = await vote(bob, lunch.id, [foreign]);
  assert.equal(res.status, 400, JSON.stringify(res.data));
});

test('a multiple-choice poll keeps several selections', async () => {
  const res = await createPoll(alice, {
    question: 'Which days?',
    options: ['Mon', 'Tue', 'Wed'],
    allow_multiple: true,
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const [mon, , wed] = res.data.poll.options.map((o: Json) => o.id);
  const voted = await vote(bob, res.data.id, [mon, wed]);
  assert.equal(voted.status, 200, JSON.stringify(voted.data));
  assert.equal(voted.data.poll.votes.length, 2);
});

test('a person added later neither sees nor votes on an earlier poll', async () => {
  const add = await call('POST', `/api/chat/conversations/${groupId}/members/`, {
    token: alice.token,
    json: { user_ids: [erin.id] },
  });
  assert.equal(add.status, 200, JSON.stringify(add.data));

  assert.equal(await listed(erin, lunch.id), null);
  const res = await vote(erin, lunch.id, [pizzaId]);
  assert.equal(res.status, 404, JSON.stringify(res.data));
});

test('people outside the group cannot create polls or vote', async () => {
  const create = await createPoll(carol, { question: 'Hi?', options: ['A', 'B'] });
  assert.equal(create.status, 404, JSON.stringify(create.data));

  const res = await vote(carol, lunch.id, [pizzaId]);
  assert.equal(res.status, 404, JSON.stringify(res.data));
});

test('an admin pins a poll and members see it in the pins with live votes', async () => {
  const pinned = await call('PUT', `/api/chat/messages/${lunch.id}/pin/`, { token: alice.token });
  assert.equal(pinned.status, 200, JSON.stringify(pinned.data));

  const forBob = await call('GET', `/api/chat/conversations/${groupId}/pinned/`, { token: bob.token });
  assert.equal(forBob.data.results[0].id, lunch.id);
  assert.equal(forBob.data.results[0].poll.question, 'Lunch?');
});

test('an anonymous poll hides who chose what from other members but counts voters', async () => {
  const created = await createPoll(bob, { question: 'Secret lunch?', options: ['Pizza', 'Sushi'], anonymous: true });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.poll.anonymous, true);
  const pollId = created.data.id;
  const optionId = created.data.poll.options[0].id;

  const voted = await vote(bob, pollId, [optionId]);
  assert.equal(voted.status, 200, JSON.stringify(voted.data));
  assert.deepEqual(voted.data.poll.votes, [{ user_id: bob.id, option_id: optionId }]);

  const seenByAlice = await listed(alice, pollId);
  assert.deepEqual(seenByAlice.poll.votes, [{ user_id: null, option_id: optionId }]);
  assert.equal(seenByAlice.poll.voter_count, 1);
  const seenByBob = await listed(bob, pollId);
  assert.deepEqual(seenByBob.poll.votes, [{ user_id: bob.id, option_id: optionId }]);
});

test('only the poll author or a group admin can close a poll, and a closed poll takes no votes', async () => {
  const created = await createPoll(bob, { question: 'Dessert?', options: ['Cake', 'Fruit'] });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const pollId = created.data.id;
  const [cakeId] = created.data.poll.options.map((o: Json) => o.id);

  const byMember = await call('POST', `/api/chat/messages/${pollId}/poll/close/`, { token: dave.token });
  assert.equal(byMember.status, 403, JSON.stringify(byMember.data));

  const outsider = await account('outsider');
  const byOutsider = await call('POST', `/api/chat/messages/${pollId}/poll/close/`, { token: outsider.token });
  assert.equal(byOutsider.status, 404, JSON.stringify(byOutsider.data));

  const byAuthor = await call('POST', `/api/chat/messages/${pollId}/poll/close/`, { token: bob.token });
  assert.equal(byAuthor.status, 200, JSON.stringify(byAuthor.data));
  assert.equal(byAuthor.data.poll.closed, true);

  const late = await vote(dave, pollId, [cakeId]);
  assert.equal(late.status, 409, JSON.stringify(late.data));
  assert.match(JSON.stringify(late.data), /closed/);

  const seen = await listed(alice, pollId);
  assert.equal(seen.poll.closed, true);
  assert.equal(seen.poll.voter_count, 0);

  const again = await call('POST', `/api/chat/messages/${pollId}/poll/close/`, { token: alice.token });
  assert.equal(again.status, 200, JSON.stringify(again.data));
  assert.equal(again.data.poll.closed, true);
});

test('a group admin can close a poll that a member started', async () => {
  const created = await createPoll(dave, { question: 'Drinks?', options: ['Tea', 'Coffee'] });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const pollId = created.data.id;
  const [teaId] = created.data.poll.options.map((o: Json) => o.id);

  const closed = await call('POST', `/api/chat/messages/${pollId}/poll/close/`, { token: alice.token });
  assert.equal(closed.status, 200, JSON.stringify(closed.data));
  assert.equal(closed.data.poll.closed, true);

  const blocked = await vote(bob, pollId, [teaId]);
  assert.equal(blocked.status, 409, JSON.stringify(blocked.data));
});
