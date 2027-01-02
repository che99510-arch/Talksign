import type { SignVideoDraft } from '../chat/signVideo';
import type { VoiceNoteDraft } from '../chat/voiceNote';
import type { ApiClient } from './client';
import type {
  ChatMessage,
  Conversation,
  GroupSettings,
  InvitePreview,
  InviteJoinResult,
  JoinRequest,
  MessagePage,
  MessageReaction,
  MuteDuration,
  Poll,
  ProfileSummary,
} from './types';

export type GroupPhoto = { uri: string; name: string; mimeType: string };

function replyBody(replyToId?: number | null) {
  return replyToId ? { reply_to_id: replyToId } : {};
}

function appendReply(form: FormData, replyToId?: number | null) {
  if (replyToId) form.append('reply_to_id', String(replyToId));
}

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
      client.request<Conversation & { requested: number }>(`/api/chat/conversations/${conversationId}/members/`, {
        method: 'POST',
        body: { user_ids: userIds },
      }),
    removeMember: (conversationId: number, userId: number) =>
      client.request<void>(`/api/chat/conversations/${conversationId}/members/${userId}/`, { method: 'DELETE' }),
    updateGroup: (conversationId: number, patch: Partial<GroupSettings> & { title?: string; description?: string }) =>
      client.request<Conversation>(`/api/chat/conversations/${conversationId}/`, { method: 'PATCH', body: patch }),
    uploadGroupIcon: (conversationId: number, photo: GroupPhoto) => {
      const form = new FormData();
      form.append('image', { uri: photo.uri, name: photo.name, type: photo.mimeType } as unknown as Blob);
      return client.request<Conversation>(`/api/chat/conversations/${conversationId}/icon/`, { method: 'POST', body: form });
    },
    removeGroupIcon: (conversationId: number) =>
      client.request<Conversation>(`/api/chat/conversations/${conversationId}/icon/`, { method: 'DELETE' }),
    setGroupAdmin: (conversationId: number, userId: number, admin: boolean) =>
      client.request<Conversation>(`/api/chat/conversations/${conversationId}/members/${userId}/admin/`, {
        method: admin ? 'PUT' : 'DELETE',
      }),
    setMute: (conversationId: number, duration: MuteDuration) =>
      client.request<{ muted_until: string | null }>(`/api/chat/conversations/${conversationId}/mute/`, {
        method: 'PUT',
        body: { duration },
      }),
    getInviteCode: (conversationId: number) =>
      client.request<{ code: string }>(`/api/chat/conversations/${conversationId}/invite/`).then((page) => page.code),
    resetInviteCode: (conversationId: number) =>
      client
        .request<{ code: string }>(`/api/chat/conversations/${conversationId}/invite/reset/`, { method: 'POST' })
        .then((page) => page.code),
    previewInvite: (code: string) => client.request<InvitePreview>(`/api/chat/invites/${encodeURIComponent(code)}/`),
    joinByInvite: (code: string) =>
      client.request<InviteJoinResult>(`/api/chat/invites/${encodeURIComponent(code)}/join/`, { method: 'POST' }),
    listJoinRequests: (conversationId: number) =>
      client
        .request<{ results: JoinRequest[] }>(`/api/chat/conversations/${conversationId}/requests/`)
        .then((page) => page.results),
    approveJoinRequest: (conversationId: number, userId: number) =>
      client.request<Conversation>(`/api/chat/conversations/${conversationId}/requests/${userId}/approve/`, { method: 'POST' }),
    denyJoinRequest: (conversationId: number, userId: number) =>
      client.request<void>(`/api/chat/conversations/${conversationId}/requests/${userId}/`, { method: 'DELETE' }),
    listMessages: (conversationId: number, before?: number) => {
      const query = before ? `?before=${before}` : '';
      return client.request<MessagePage>(`/api/chat/conversations/${conversationId}/messages/${query}`);
    },
    sendText: (conversationId: number, body: string, replyToId?: number | null) =>
      client.request<ChatMessage>(`/api/chat/conversations/${conversationId}/messages/`, {
        method: 'POST',
        body: { kind: 'text', body, ...replyBody(replyToId) },
      }),
    sendVoiceNote: (conversationId: number, note: VoiceNoteDraft, replyToId?: number | null) => {
      const form = new FormData();
      form.append('kind', 'voice_note');
      form.append('duration_ms', String(note.durationMs));
      appendReply(form, replyToId);
      form.append('file', { uri: note.uri, name: 'voice-note.m4a', type: 'audio/mp4' } as unknown as Blob);
      return client.request<ChatMessage>(`/api/chat/conversations/${conversationId}/messages/`, {
        method: 'POST',
        body: form,
      });
    },
    sendSignVideo: (conversationId: number, clip: SignVideoDraft, replyToId?: number | null) => {
      const form = new FormData();
      form.append('kind', 'sign_video');
      form.append('duration_ms', String(clip.durationMs));
      if (clip.caption) form.append('body', clip.caption);
      appendReply(form, replyToId);
      form.append('file', { uri: clip.uri, name: 'sign-clip.mp4', type: 'video/mp4' } as unknown as Blob);
      return client.request<ChatMessage>(`/api/chat/conversations/${conversationId}/messages/`, {
        method: 'POST',
        body: form,
      });
    },
    sendAacSpeech: (conversationId: number, phrase: string, replyToId?: number | null) =>
      client.request<ChatMessage>(`/api/chat/conversations/${conversationId}/messages/`, {
        method: 'POST',
        body: { kind: 'aac_speech', body: phrase, ...replyBody(replyToId) },
      }),
    sendPoll: (
      conversationId: number,
      question: string,
      options: string[],
      allowMultiple: boolean,
      anonymous: boolean,
      replyToId?: number | null,
    ) =>
      client.request<ChatMessage>(`/api/chat/conversations/${conversationId}/polls/`, {
        method: 'POST',
        body: { question, options, allow_multiple: allowMultiple, anonymous, ...replyBody(replyToId) },
      }),
    closePoll: (messageId: number) =>
      client.request<{ poll: Poll }>(`/api/chat/messages/${messageId}/poll/close/`, { method: 'POST' }),
    votePoll: (messageId: number, optionIds: number[]) =>
      client.request<{ poll: Poll }>(`/api/chat/messages/${messageId}/poll/vote/`, {
        method: 'PUT',
        body: { option_ids: optionIds },
      }),
    setDisappearing: (conversationId: number, seconds: number | null) =>
      client.request<Conversation>(`/api/chat/conversations/${conversationId}/disappearing/`, {
        method: 'PUT',
        body: { seconds },
      }),
    deleteMessage: (messageId: number) =>
      client.request<void>(`/api/chat/messages/${messageId}/`, { method: 'DELETE' }),
    setReaction: (messageId: number, emoji: string) =>
      client.request<{ reactions: MessageReaction[] }>(`/api/chat/messages/${messageId}/reaction/`, {
        method: 'PUT',
        body: { emoji },
      }),
    removeReaction: (messageId: number) =>
      client.request<{ reactions: MessageReaction[] }>(`/api/chat/messages/${messageId}/reaction/`, { method: 'DELETE' }),
    listPinned: (conversationId: number) =>
      client
        .request<{ results: ChatMessage[] }>(`/api/chat/conversations/${conversationId}/pinned/`)
        .then((page) => page.results),
    pinMessage: (messageId: number) =>
      client
        .request<{ results: ChatMessage[] }>(`/api/chat/messages/${messageId}/pin/`, { method: 'PUT' })
        .then((page) => page.results),
    unpinMessage: (messageId: number) =>
      client
        .request<{ results: ChatMessage[] }>(`/api/chat/messages/${messageId}/pin/`, { method: 'DELETE' })
        .then((page) => page.results),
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
