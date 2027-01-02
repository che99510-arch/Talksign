export type NotificationTarget = { kind: 'conversation'; conversationId: number } | { kind: 'call' };

export function notificationTarget(data: unknown): NotificationTarget | null {
  if (typeof data !== 'object' || data === null) return null;
  const { type, conversation_id } = data as Record<string, unknown>;
  if ((type === 'message' || type === 'group_call') && typeof conversation_id === 'number') {
    return { kind: 'conversation', conversationId: conversation_id };
  }
  if (type === 'call') return { kind: 'call' };
  return null;
}
