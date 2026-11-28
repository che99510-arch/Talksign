import { apiRequest } from './client';
import type { AuthResponse, User, UserPatch } from './types';

export type RegisterInput = {
  email: string;
  password: string;
  fullName: string;
  phoneNumber?: string;
};

export function loginWithPassword(identifier: string, password: string): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/auth/login/', {
    method: 'POST',
    body: { identifier, password },
    auth: false,
  });
}

export function registerWithPassword(input: RegisterInput): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/auth/register/', {
    method: 'POST',
    body: {
      email: input.email,
      password: input.password,
      full_name: input.fullName,
      phone_number: input.phoneNumber ?? '',
    },
    auth: false,
  });
}

export function fetchCurrentUser(): Promise<User> {
  return apiRequest<User>('/api/auth/me/');
}

export function updateCurrentUser(patch: UserPatch): Promise<User> {
  return apiRequest<User>('/api/auth/me/', { method: 'PATCH', body: patch });
}

export function revokeRefreshToken(refresh: string): Promise<void> {
  return apiRequest<void>('/api/auth/token/blacklist/', {
    method: 'POST',
    body: { refresh },
    auth: false,
  }).catch(() => undefined);
}
