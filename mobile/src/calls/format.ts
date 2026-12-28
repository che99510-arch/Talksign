import type { CallRecord } from '../api/types';

export type HistoryFilter = 'all' | 'missed';

export function isMissed(call: CallRecord): boolean {
  return call.direction === 'incoming' && (call.status === 'cancelled' || call.status === 'missed');
}

export function isIncomingRinging(call: CallRecord): boolean {
  return call.direction === 'incoming' && call.status === 'ringing';
}

export function historyLabel(call: CallRecord): string {
  if (call.direction === 'incoming') {
    if (call.status === 'ringing') return 'Ringing';
    if (call.status === 'declined') return 'Declined';
    if (isMissed(call)) return 'Missed';
    return 'Incoming';
  }
  if (call.status === 'ringing') return 'Calling';
  if (call.status === 'declined') return 'Declined';
  if (call.status === 'missed') return 'No answer';
  if (call.status === 'cancelled') return 'Cancelled';
  return 'Outgoing';
}

export function visibleHistory(calls: CallRecord[], filter: HistoryFilter): CallRecord[] {
  return filter === 'missed' ? calls.filter(isMissed) : calls;
}

export function incomingCall(calls: CallRecord[]): CallRecord | null {
  return calls.find(isIncomingRinging) ?? null;
}

export function upsertCall(calls: CallRecord[], call: CallRecord): CallRecord[] {
  const others = calls.filter((existing) => existing.id !== call.id);
  return [call, ...others].sort((a, b) => b.id - a.id);
}

export function elapsedSeconds(call: CallRecord, now: Date): number {
  if (call.status === 'active' && call.answered_at) {
    return Math.max(0, Math.floor((now.getTime() - new Date(call.answered_at).getTime()) / 1000));
  }
  return call.duration_seconds ?? 0;
}

export function formatTimer(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  if (hours > 0) return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds}`;
  return `${minutes}:${seconds}`;
}

export function callStatusLine(call: CallRecord, now: Date): string {
  if (call.status === 'ringing') return call.direction === 'outgoing' ? 'Calling…' : 'Ringing…';
  if (call.status === 'active') {
    return call.answered_at ? `Connected • ${formatTimer(elapsedSeconds(call, now))}` : 'Connecting…';
  }
  if (call.status === 'declined') return 'Call declined';
  if (call.status === 'cancelled') return isMissed(call) ? 'Missed call' : 'Call cancelled';
  if (call.status === 'missed') return call.direction === 'incoming' ? 'Missed call' : 'No answer';
  return `Call ended • ${formatTimer(elapsedSeconds(call, now))}`;
}
