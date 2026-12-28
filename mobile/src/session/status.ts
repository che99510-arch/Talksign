export type AuthenticatedStatus = 'onboarding' | 'signedIn';

export function sessionStatusFor(profile: { onboarding_completed: boolean }): AuthenticatedStatus {
  return profile.onboarding_completed ? 'signedIn' : 'onboarding';
}

export function restoreFailureStatus(error: unknown): 'signedOut' | 'offline' {
  const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : undefined;
  return status === 401 || status === 403 ? 'signedOut' : 'offline';
}
