import type { ApiClient } from './client';
import type { LoginInput, Profile, ProfilePatch, RegisterInput, SessionPayload } from './types';

export type AccountApi = ReturnType<typeof createAccountApi>;

export function createAccountApi(client: ApiClient) {
  return {
    register: (input: RegisterInput) =>
      client.request<SessionPayload>('/api/auth/register/', { method: 'POST', body: input, auth: false }),
    login: (input: LoginInput) =>
      client.request<SessionPayload>('/api/auth/login/', { method: 'POST', body: input, auth: false }),
    fetchMe: () => client.request<Profile>('/api/auth/me/'),
    updateMe: (patch: ProfilePatch) => client.request<Profile>('/api/auth/me/', { method: 'PATCH', body: patch }),
    deleteAccount: (password: string) =>
      client.request<void>('/api/auth/account/delete/', { method: 'POST', body: { password } }),
    registerPushToken: (token: string, platform: 'ios' | 'android') =>
      client.request<void>('/api/auth/push-tokens/', { method: 'POST', body: { token, platform } }),
    removePushToken: (token: string) =>
      client.request<void>('/api/auth/push-tokens/', { method: 'DELETE', body: { token } }),
    signOut: async () => {
      const tokens = await client.storage.read();
      if (tokens) {
        await client
          .request('/api/auth/token/blacklist/', { method: 'POST', body: { refresh: tokens.refresh }, auth: false })
          .catch(() => undefined);
      }
      await client.storage.clear();
    },
  };
}
