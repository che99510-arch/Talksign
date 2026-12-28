import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { Conversation, GroupMember, ProfileSummary } from '../src/api/types.ts';
import {
  addableContacts,
  canAddMembers,
  canRemoveMember,
  GROUP_MAX_MEMBERS,
  isGroupAdmin,
} from '../src/chat/groupMembers.ts';

function member(id: number, isAdmin = false): GroupMember {
  return {
    id,
    display_name: `User ${id}`,
    username: null,
    comm_mode: null,
    profile_picture_url: null,
    online: false,
    is_admin: isAdmin,
  };
}

function group(members: GroupMember[]): Conversation {
  return {
    id: 1,
    kind: 'group',
    title: 'Team',
    participants: [],
    members,
    unread_count: 0,
    last_message: null,
    updated_at: '',
    created_at: '',
  };
}

function profile(id: number): ProfileSummary {
  return { id, display_name: `User ${id}`, username: null, comm_mode: null, profile_picture_url: null, online: false };
}

test('only the admin can remove other members', () => {
  const conversation = group([member(1, true), member(2), member(3)]);
  assert.equal(isGroupAdmin(conversation, 1), true);
  assert.equal(isGroupAdmin(conversation, 2), false);
  assert.equal(canRemoveMember(conversation, 1, member(2)), true);
  assert.equal(canRemoveMember(conversation, 2, member(3)), false);
  assert.equal(canRemoveMember(conversation, 1, member(1, true)), false);
});

test('direct conversations never have an admin', () => {
  const direct = { ...group([member(1, true), member(2)]), kind: 'direct' } as Conversation;
  assert.equal(isGroupAdmin(direct, 1), false);
});

test('people already in the group are not offered again', () => {
  const conversation = group([member(1, true), member(2)]);
  const results = [profile(2), profile(3)];
  assert.deepEqual(addableContacts(results, conversation).map((p) => p.id), [3]);
});

test('adding is allowed up to the group size limit', () => {
  const members = Array.from({ length: GROUP_MAX_MEMBERS - 1 }, (_, index) => member(index + 1));
  const conversation = group(members);
  assert.equal(canAddMembers(conversation, 1), true);
  assert.equal(canAddMembers(conversation, 2), false);
  assert.equal(canAddMembers(conversation, 0), false);
});

test('adding to a direct conversation is never offered', () => {
  const direct = { ...group([member(1), member(2)]), kind: 'direct' } as Conversation;
  assert.equal(canAddMembers(direct, 1), false);
});
