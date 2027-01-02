import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { Conversation, GroupMember, ProfileSummary } from '../src/api/types.ts';
import {
  addableContacts,
  canAddMembers,
  canEditInfo,
  canRemoveMember,
  canSendMessages,
  canShareInvite,
  canToggleAdmin,
  fitsGroup,
  GROUP_MAX_MEMBERS,
  isGroupAdmin,
  muteLabel,
} from '../src/chat/groupMembers.ts';
import { groupDraftProblem, groupPatchFor, inviteCodeFrom } from '../src/chat/groupInfo.ts';

const NO_RESTRICTIONS = {
  edit_info_admins_only: false,
  send_admins_only: false,
  add_admins_only: false,
  invite_admins_only: false,
  approve_new_members: false,
};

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

function group(members: GroupMember[], overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: 1,
    kind: 'group',
    title: 'Team',
    description: '',
    icon_url: null,
    created_by_id: members[0]?.id ?? null,
    settings: NO_RESTRICTIONS,
    is_admin: false,
    muted_until: null,
    disappearing_seconds: null,
    participants: [],
    members,
    unread_count: 0,
    last_message: null,
    updated_at: '2026-01-01T00:00:00Z',
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

test('only admins are admins', () => {
  const conversation = group([member(1, true), member(2)]);
  assert.equal(isGroupAdmin(conversation, 1), true);
  assert.equal(isGroupAdmin(conversation, 2), false);
});

test('admins can remove plain members but not themselves, other admins, or the creator', () => {
  const conversation = group([member(1, true), member(2), member(3, true)]);
  assert.equal(canRemoveMember(conversation, 1, member(2)), true);
  assert.equal(canRemoveMember(conversation, 1, member(1, true)), false);
  assert.equal(canRemoveMember(conversation, 1, member(3, true)), false);
  assert.equal(canRemoveMember(conversation, 2, member(1, true)), false);
});

test('creator stays admin: only other admins can be dismissed', () => {
  const conversation = group([member(1, true), member(2, true), member(3)]);
  assert.equal(canToggleAdmin(conversation, 2, member(1, true)), false);
  assert.equal(canToggleAdmin(conversation, 2, member(2, true)), false);
  assert.equal(canToggleAdmin(conversation, 2, member(3)), true);
  assert.equal(canToggleAdmin(conversation, 1, member(3)), true);
  assert.equal(canToggleAdmin(conversation, 3, member(1, true)), false);
});

test('member restrictions follow the group settings', () => {
  const open = group([member(1, true), member(2)]);
  assert.equal(canEditInfo(open, 2), true);
  assert.equal(canSendMessages(open, 2), true);
  assert.equal(canAddMembers(open, 2), true);
  assert.equal(canShareInvite(open, 2), true);

  const locked = group([member(1, true), member(2)], {
    settings: { ...NO_RESTRICTIONS, edit_info_admins_only: true, send_admins_only: true, add_admins_only: true, invite_admins_only: true },
  });
  assert.equal(canEditInfo(locked, 2), false);
  assert.equal(canSendMessages(locked, 2), false);
  assert.equal(canAddMembers(locked, 2), false);
  assert.equal(canShareInvite(locked, 2), false);
  assert.equal(canEditInfo(locked, 1), true);
  assert.equal(canSendMessages(locked, 1), true);
});

test('addable contacts skip current members', () => {
  const conversation = group([member(1, true), member(2)]);
  const profiles: ProfileSummary[] = [member(2), member(3)];
  assert.deepEqual(addableContacts(profiles, conversation).map((p) => p.id), [3]);
});

test('the group size cap is the documented 1,024 members', () => {
  assert.equal(GROUP_MAX_MEMBERS, 1024);
  const full = group(Array.from({ length: GROUP_MAX_MEMBERS }, (_, i) => member(i + 1, i === 0)));
  assert.equal(fitsGroup(full, 1), false);
  assert.equal(fitsGroup(group([member(1, true)]), GROUP_MAX_MEMBERS - 1), true);
  assert.equal(fitsGroup(group([member(1, true)]), 0), false);
});

test('mute labels describe the current state', () => {
  const now = new Date('2026-06-01T12:00:00Z');
  assert.equal(muteLabel(null, now), 'Notifications on');
  assert.equal(muteLabel('2026-06-01T10:00:00Z', now), 'Notifications on');
  assert.equal(muteLabel('9999-12-31T23:59:59Z', now), 'Muted always');
  assert.match(muteLabel('2026-06-02T12:00:00Z', now), /^Muted until /);
});

test('group name and description are validated and only changed fields are sent', () => {
  const conversation = group([member(1, true)], { title: 'Team', description: 'Weekly' });
  assert.equal(groupDraftProblem({ title: '   ', description: '' }), 'Give the group a name.');
  assert.match(groupDraftProblem({ title: 'x'.repeat(101), description: '' }) ?? '', /100 characters/);
  assert.match(groupDraftProblem({ title: 'Team', description: 'x'.repeat(2049) }) ?? '', /2048 characters/);
  assert.equal(groupDraftProblem({ title: 'Team', description: '' }), null);
  assert.deepEqual(groupPatchFor(conversation, { title: 'Team', description: 'Weekly' }), {});
  assert.deepEqual(groupPatchFor(conversation, { title: ' Crew ', description: 'Weekly' }), { title: 'Crew' });
});

test('invite codes are checked before lookup', () => {
  assert.equal(inviteCodeFrom('  abcDEF_123-xyz  '), 'abcDEF_123-xyz');
  assert.equal(inviteCodeFrom('short'), null);
  assert.equal(inviteCodeFrom('has spaces in it'), null);
  assert.equal(inviteCodeFrom('https://example.com/join/abcdefgh'), null);
});

test('canAddMembers requires a group', () => {
  const direct: Conversation = { ...group([member(1, true), member(2)]), kind: 'direct' };
  assert.equal(canAddMembers(direct, 1), false);
});
