import { apiRequest } from './client';
import type { AuthResponse, PickedPhoto, User, UserPatch } from './types';

export type UsernameCheck = {
  username: string;
  available: boolean;
  reason: string | null;
};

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

export function checkUsername(username: string): Promise<UsernameCheck> {
  const query = encodeURIComponent(username);
  return apiRequest<UsernameCheck>(`/api/auth/username/check/?username=${query}`);
}

export function uploadProfilePicture(photo: PickedPhoto): Promise<User> {
  const form = new FormData();
  form.append('photo', {
    uri: photo.uri,
    name: photo.fileName ?? 'profile.jpg',
    type: photo.mimeType ?? 'image/jpeg',
  } as unknown as Blob);
  return apiRequest<User>('/api/auth/me/picture/', { method: 'POST', body: form });
}

export function removeProfilePicture(): Promise<User> {
  return apiRequest<User>('/api/auth/me/picture/', { method: 'DELETE' });
}
