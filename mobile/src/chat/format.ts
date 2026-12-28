import type { ChatMessage, CommMode, Conversation, ProfileSummary } from '../api/types';

export type ListFilter = 'all' | 'unread' | 'groups';

export type ThreadRow =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'message'; key: string; message: ChatMessage };

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function peerOf(conversation: Conversation): ProfileSummary | undefined {
  return conversation.participants[0];
}

export function conversationTitle(conversation: Conversation): string {
  if (conversation.kind === 'group') return conversation.title;
  return peerOf(conversation)?.display_name || 'Conversation';
}

export function modeTag(mode: CommMode | null): string | null {
  if (mode === 'deaf') return 'Sign';
  if (mode === 'non_speaking') return 'AAC';
  if (mode === 'hearing') return 'Hearing';
  return null;
}

export function modeLabel(mode: CommMode | null): string {
  if (mode === 'deaf') return 'Deaf / Sign Language';
  if (mode === 'non_speaking') return 'Non-Speaking (AAC)';
  if (mode === 'hearing') return 'Hearing & Speaking';
  return '';
}

export function formatDuration(ms: number | null): string {
  const totalSeconds = Math.round((ms ?? 0) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  return `${minutes}:${(totalSeconds % 60).toString().padStart(2, '0')}`;
}

export function messagePreview(message: ChatMessage | null): string {
  if (!message) return 'No messages yet';
  if (message.kind === 'aac_speech') return `Quick phrase: ${message.body}`;
  if (message.kind === 'sign_video') return `Video clip • ${formatDuration(message.duration_ms)}`;
  if (message.kind === 'voice_note') return `Voice note • ${formatDuration(message.duration_ms)}`;
  return message.body;
}

export function formatClock(iso: string): string {
  const date = new Date(iso);
  const hours = date.getHours();
  const period = hours < 12 ? 'AM' : 'PM';
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${displayHour}:${date.getMinutes().toString().padStart(2, '0')} ${period}`;
}

export function listTime(iso: string, now: Date): string {
  const date = new Date(iso);
  if (sameDay(date, now)) return formatClock(iso);
  if (sameDay(date, yesterdayOf(now))) return 'Yesterday';
  const daysAgo = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
  if (daysAgo < 7) return DAYS[date.getDay()];
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function dayLabel(iso: string, now: Date): string {
  const date = new Date(iso);
  if (sameDay(date, now)) return 'Today';
  if (sameDay(date, yesterdayOf(now))) return 'Yesterday';
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function filterConversations(conversations: Conversation[], filter: ListFilter, query: string): Conversation[] {
  const needle = query.trim().toLowerCase();
  return conversations.filter((conversation) => {
    if (filter === 'unread' && conversation.unread_count === 0) return false;
    if (filter === 'groups' && conversation.kind !== 'group') return false;
    return !needle || conversationTitle(conversation).toLowerCase().includes(needle);
  });
}

export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map<number, ChatMessage>();
  for (const message of current) byId.set(message.id, message);
  for (const message of incoming) byId.set(message.id, { ...byId.get(message.id), ...message });
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

export function receiptFor(message: ChatMessage, peerLastReadId: number): 'sent' | 'read' {
  return message.id <= peerLastReadId ? 'read' : 'sent';
}

export function threadRows(messages: ChatMessage[], now: Date): ThreadRow[] {
  const rows: ThreadRow[] = [];
  let previousDay = '';
  for (const message of messages) {
    const date = new Date(message.created_at);
    const day = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    if (day !== previousDay) {
      rows.push({ kind: 'day', key: `day-${day}`, label: dayLabel(message.created_at, now) });
      previousDay = day;
    }
    rows.push({ kind: 'message', key: `message-${message.id}`, message });
  }
  return rows.reverse();
}

export function frequentPeers(conversations: Conversation[], limit: number): ProfileSummary[] {
  const byRecency = [...conversations].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const seen = new Set<number>();
  const peers: ProfileSummary[] = [];
  for (const conversation of byRecency) {
    const peer = conversation.kind === 'direct' ? peerOf(conversation) : undefined;
    if (!peer || seen.has(peer.id)) continue;
    seen.add(peer.id);
    peers.push(peer);
    if (peers.length === limit) break;
  }
  return peers;
}

export function withPresence(conversations: Conversation[], userId: number, online: boolean): Conversation[] {
  return conversations.map((conversation) => ({
    ...conversation,
    participants: conversation.participants.map((participant) =>
      participant.id === userId ? { ...participant, online } : participant,
    ),
  }));
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function yesterdayOf(now: Date): Date {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  return yesterday;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}
