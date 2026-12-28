import type { SignVideoDraft } from '../chat/signVideo';
import type { VoiceNoteDraft } from '../chat/voiceNote';
import type { ApiClient } from './client';
import type { ChatMessage, Conversation, MessagePage, ProfileSummary } from './types';

export type ChatApi = ReturnType<typeof createChatApi>;

export function createChatApi(client: ApiClient) {
  return {
    listConversations: () =>
      client.request<{ results: Conversation[] }>('/api/chat/conversations/').then((page) => page.results),
    startDirect: (userId: number) =>
      client.request<Conversation>('/api/chat/conversations/', {
        method: 'POST',
        body: { kind: 'direct', user_id: userId },
      }),
    createGroup: (title: string, userIds: number[]) =>
      client.request<Conversation>('/api/chat/conversations/', {
        method: 'POST',
        body: { kind: 'group', title, user_ids: userIds },
      }),
    getConversation: (conversationId: number) =>
      client.request<Conversation>(`/api/chat/conversations/${conversationId}/`),
    addMembers: (conversationId: number, userIds: number[]) =>
      client.request<Conversation>(`/api/chat/conversations/${conversationId}/members/`, {
        method: 'POST',
        body: { user_ids: userIds },
      }),
    removeMember: (conversationId: number, userId: number) =>
      client.request<void>(`/api/chat/conversations/${conversationId}/members/${userId}/`, { method: 'DELETE' }),
    listMessages: (conversationId: number, before?: number) => {
      const query = before ? `?before=${before}` : '';
      return client.request<MessagePage>(`/api/chat/conversations/${conversationId}/messages/${query}`);
    },
    sendText: (conversationId: number, body: string) =>
      client.request<ChatMessage>(`/api/chat/conversations/${conversationId}/messages/`, {
        method: 'POST',
        body: { kind: 'text', body },
      }),
    sendVoiceNote: (conversationId: number, note: VoiceNoteDraft) => {
      const form = new FormData();
      form.append('kind', 'voice_note');
      form.append('duration_ms', String(note.durationMs));
      form.append('file', { uri: note.uri, name: 'voice-note.m4a', type: 'audio/mp4' } as unknown as Blob);
      return client.request<ChatMessage>(`/api/chat/conversations/${conversationId}/messages/`, {
        method: 'POST',
        body: form,
      });
    },
    sendSignVideo: (conversationId: number, clip: SignVideoDraft) => {
      const form = new FormData();
      form.append('kind', 'sign_video');
      form.append('duration_ms', String(clip.durationMs));
      if (clip.caption) form.append('body', clip.caption);
      form.append('file', { uri: clip.uri, name: 'sign-clip.mp4', type: 'video/mp4' } as unknown as Blob);
      return client.request<ChatMessage>(`/api/chat/conversations/${conversationId}/messages/`, {
        method: 'POST',
        body: form,
      });
    },
    sendAacSpeech: (conversationId: number, phrase: string) =>
      client.request<ChatMessage>(`/api/chat/conversations/${conversationId}/messages/`, {
        method: 'POST',
        body: { kind: 'aac_speech', body: phrase },
      }),
    deleteMessage: (messageId: number) =>
      client.request<void>(`/api/chat/messages/${messageId}/`, { method: 'DELETE' }),
    markRead: (conversationId: number) =>
      client.request<{ last_read_id: number }>(`/api/chat/conversations/${conversationId}/read/`, { method: 'POST' }),
    searchContacts: (query: string) =>
      client
        .request<{ results: ProfileSummary[] }>(`/api/auth/contacts/search/?q=${encodeURIComponent(query)}`)
        .then((page) => page.results),
    searchMessages: (conversationId: number, query: string) =>
      client
        .request<{ results: ChatMessage[] }>(
          `/api/chat/conversations/${conversationId}/messages/search/?q=${encodeURIComponent(query)}`,
        )
        .then((page) => page.results),
  };
}
