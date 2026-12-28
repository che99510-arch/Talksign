import type { ApiClient } from './client';
import type { CallMedia, CallRecord, MediaCredentials } from './types';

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
  };
}
