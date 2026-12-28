import type { Conversation, GroupMember, ProfileSummary } from '../api/types';

export const GROUP_MAX_MEMBERS = 21;

export function isGroupAdmin(conversation: Conversation, userId: number): boolean {
  return conversation.kind === 'group' && conversation.members.some((member) => member.id === userId && member.is_admin);
}

export function canRemoveMember(conversation: Conversation, viewerId: number, member: GroupMember): boolean {
  return member.id !== viewerId && isGroupAdmin(conversation, viewerId);
}

export function addableContacts(results: ProfileSummary[], conversation: Conversation): ProfileSummary[] {
  const current = new Set(conversation.members.map((member) => member.id));
  return results.filter((profile) => !current.has(profile.id));
}

export function canAddMembers(conversation: Conversation, selectedCount: number): boolean {
  return conversation.kind === 'group' && selectedCount > 0 && conversation.members.length + selectedCount <= GROUP_MAX_MEMBERS;
}
