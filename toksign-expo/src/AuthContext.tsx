import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { fetchCurrentUser, revokeRefreshToken, updateCurrentUser } from './authApi';
import { SessionExpiredError } from './client';
import {
  clearSession,
  loadAccessToken,
  loadCachedUser,
  loadRefreshToken,
  saveCachedUser,
  saveTokens,
} from './session';
import type { TokenPair, User, UserPatch } from './types';

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: User };

type AuthContextValue = {
  state: AuthState;
  signIn: (tokens: TokenPair, user: User) => Promise<void>;
  refreshUser: () => Promise<void>;
  saveProfile: (patch: UserPatch) => Promise<User>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  useEffect(() => {
    let active = true;

    const hydrate = async () => {
      const access = await loadAccessToken();
      const refresh = await loadRefreshToken();
      if (!access && !refresh) {
        if (active) setState({ status: 'signedOut' });
        return;
      }
      try {
        const user = await fetchCurrentUser();
        await saveCachedUser(user);
        if (active) setState({ status: 'signedIn', user });
      } catch (err) {
        if (err instanceof SessionExpiredError) {
          if (active) setState({ status: 'signedOut' });
          return;
        }
        const cached = refresh ? await loadCachedUser() : null;
        if (active) setState(cached ? { status: 'signedIn', user: cached } : { status: 'signedOut' });
      }
    };

    hydrate().catch(() => {
      if (active) setState({ status: 'signedOut' });
    });
    return () => {
      active = false;
    };
  }, []);

  const applyUser = useCallback(async (user: User) => {
    await saveCachedUser(user);
    setState({ status: 'signedIn', user });
  }, []);

  const signIn = useCallback(
    async (tokens: TokenPair, user: User) => {
      await saveTokens(tokens);
      await applyUser(user);
    },
    [applyUser],
  );

  const refreshUser = useCallback(async () => {
    await applyUser(await fetchCurrentUser());
  }, [applyUser]);

  const saveProfile = useCallback(
    async (patch: UserPatch) => {
      const user = await updateCurrentUser(patch);
      await applyUser(user);
      return user;
    },
    [applyUser],
  );

  const signOut = useCallback(async () => {
    const refresh = await loadRefreshToken();
    if (refresh) await revokeRefreshToken(refresh);
    await clearSession();
    setState({ status: 'signedOut' });
  }, []);

  const value = useMemo(
    () => ({ state, signIn, refreshUser, saveProfile, signOut }),
    [state, signIn, refreshUser, saveProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
