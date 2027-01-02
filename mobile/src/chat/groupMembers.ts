import type { Conversation, GroupMember, ProfileSummary } from '../api/types';

export const GROUP_MAX_MEMBERS = 1024;

export function isGroupAdmin(conversation: Conversation, userId: number): boolean {
  return conversation.kind === 'group' && conversation.members.some((member) => member.id === userId && member.is_admin);
}

export function canEditInfo(conversation: Conversation, viewerId: number): boolean {
  return conversation.kind === 'group' && (!conversation.settings.edit_info_admins_only || isGroupAdmin(conversation, viewerId));
}

export function canSendMessages(conversation: Conversation, viewerId: number): boolean {
  return !conversation.settings.send_admins_only || isGroupAdmin(conversation, viewerId);
}

export function canAddMembers(conversation: Conversation, viewerId: number): boolean {
  return conversation.kind === 'group' && (!conversation.settings.add_admins_only || isGroupAdmin(conversation, viewerId));
}

export function canShareInvite(conversation: Conversation, viewerId: number): boolean {
  return conversation.kind === 'group' && (!conversation.settings.invite_admins_only || isGroupAdmin(conversation, viewerId));
}

export function canRemoveMember(conversation: Conversation, viewerId: number, member: GroupMember): boolean {
  return (
    member.id !== viewerId &&
    !member.is_admin &&
    isGroupAdmin(conversation, viewerId)
  );
}

export function canToggleAdmin(conversation: Conversation, viewerId: number, member: GroupMember): boolean {
  if (member.id === viewerId || !isGroupAdmin(conversation, viewerId)) return false;
  return !member.is_admin || member.id !== conversation.created_by_id;
}

export function fitsGroup(conversation: Conversation, selectedCount: number): boolean {
  return selectedCount > 0 && conversation.members.length + selectedCount <= GROUP_MAX_MEMBERS;
}

export function addableContacts(results: ProfileSummary[], conversation: Conversation): ProfileSummary[] {
  const current = new Set(conversation.members.map((member) => member.id));
  return results.filter((profile) => !current.has(profile.id));
}

export function muteLabel(mutedUntil: string | null, now: Date): string {
  if (!mutedUntil) return 'Notifications on';
  const until = new Date(mutedUntil);
  if (until.getTime() <= now.getTime()) return 'Notifications on';
  if (until.getUTCFullYear() >= 9999) return 'Muted always';
  return `Muted until ${until.toLocaleString()}`;
}
