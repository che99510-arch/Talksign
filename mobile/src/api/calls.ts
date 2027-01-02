import type { ApiClient } from './client';
import type { CallMedia, CallRecord, GroupCall, InterpreterRequest, MediaCredentials } from './types';

export type CallApi = ReturnType<typeof createCallApi>;

export type CallListFilter = { direction?: 'incoming' | 'outgoing' };

export function createCallApi(client: ApiClient) {
  return {
    list: (filter: CallListFilter = {}) => {
      const query = filter.direction ? `?direction=${filter.direction}` : '';
      return client
        .request<{ results: CallRecord[] }>(`/api/calls/${query}`)
        .then((page) => page.results);
    },
    create: (calleeId: number, media: CallMedia) =>
      client.request<CallRecord>('/api/calls/', { method: 'POST', body: { callee_id: calleeId, media } }),
    get: (callId: number) => client.request<CallRecord>(`/api/calls/${callId}/`),
    answer: (callId: number) => client.request<CallRecord>(`/api/calls/${callId}/answer/`, { method: 'POST' }),
    decline: (callId: number) => client.request<CallRecord>(`/api/calls/${callId}/decline/`, { method: 'POST' }),
    end: (callId: number) => client.request<CallRecord>(`/api/calls/${callId}/end/`, { method: 'POST' }),
    mediaToken: (callId: number) =>
      client.request<MediaCredentials>(`/api/calls/${callId}/media-token/`, { method: 'POST' }),
    listGroups: () =>
      client.request<{ results: GroupCall[] }>('/api/calls/group/').then((page) => page.results),
    startGroup: (conversationId: number, media: CallMedia) =>
      client.request<GroupCall>('/api/calls/group/', {
        method: 'POST',
        body: { conversation_id: conversationId, media },
      }),
    joinGroup: (groupCallId: number) =>
      client.request<GroupCall>(`/api/calls/group/${groupCallId}/join/`, { method: 'POST' }),
    leaveGroup: (groupCallId: number) =>
      client.request<GroupCall>(`/api/calls/group/${groupCallId}/leave/`, { method: 'POST' }),
    groupMediaToken: (groupCallId: number) =>
      client.request<MediaCredentials>(`/api/calls/group/${groupCallId}/media-token/`, { method: 'POST' }),
    getInterpreter: (callId: number) =>
      client
        .request<{ request: InterpreterRequest | null }>(`/api/calls/${callId}/interpreter/`)
        .then((page) => page.request),
    requestInterpreter: (callId: number) =>
      client.request<InterpreterRequest>(`/api/calls/${callId}/interpreter/`, { method: 'POST' }),
    respondInterpreter: (requestId: number, accept: boolean) =>
      client.request<InterpreterRequest>(
        `/api/calls/interpreter/${requestId}/${accept ? 'accept' : 'decline'}/`,
        { method: 'POST' },
      ),
    closeInterpreter: (requestId: number) =>
      client.request<InterpreterRequest>(`/api/calls/interpreter/${requestId}/close/`, { method: 'POST' }),
  };
}
