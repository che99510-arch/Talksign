import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { createAccountApi, type AccountApi } from '../api/accounts';
import { createAiApi, type AiApi } from '../api/ai';
import { createApiClient } from '../api/client';
import { createCallApi, type CallApi } from '../api/calls';
import { createChatApi, type ChatApi } from '../api/chat';
import { API_BASE_URL } from '../api/config';
import { secureTokenStorage } from '../api/tokenStorage';
import type { Profile, ProfilePatch, SessionPayload } from '../api/types';
import { registerPushToken, unregisterPushToken } from '../notifications/push';
import { restoreFailureStatus, sessionStatusFor } from './status';

export type SessionStatus = 'loading' | 'offline' | 'signedOut' | 'onboarding' | 'signedIn';

type SessionState = {
  status: SessionStatus;
  profile: Profile | null;
};

type SessionValue = SessionState & {
  api: AccountApi;
  chat: ChatApi;
  calls: CallApi;
  ai: AiApi;
  mediaHeaders: () => Promise<Record<string, string>>;
  signIn: (payload: SessionPayload) => Promise<void>;
  updateProfile: (patch: ProfilePatch) => Promise<void>;
  replaceProfile: (profile: Profile) => void;
  signOut: () => Promise<void>;
  retry: () => Promise<void>;
};

const SIGNED_OUT: SessionState = { status: 'signedOut', profile: null };
const OFFLINE: SessionState = { status: 'offline', profile: null };

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading', profile: null });

  const { api, chat, calls, ai, mediaHeaders } = useMemo(() => {
    const client = createApiClient({
      baseUrl: API_BASE_URL,
      storage: secureTokenStorage,
      onSessionEnded: () => setState(SIGNED_OUT),
    });
    return {
      api: createAccountApi(client),
      chat: createChatApi(client),
      calls: createCallApi(client),
      ai: createAiApi(client),
      mediaHeaders: client.mediaHeaders,
    };
  }, []);

  const restore = useCallback(async () => {
    setState({ status: 'loading', profile: null });
    try {
      const tokens = await secureTokenStorage.read();
      if (!tokens) {
        setState(SIGNED_OUT);
        return;
      }
      const profile = await api.fetchMe();
      setState({ status: sessionStatusFor(profile), profile });
    } catch (error) {
      setState(restoreFailureStatus(error) === 'offline' ? OFFLINE : SIGNED_OUT);
    }
  }, [api]);

  useEffect(() => {
    restore();
  }, [restore]);

  useEffect(() => {
    if (state.status !== 'signedIn') return;
    registerPushToken(api).catch(() => undefined);
  }, [state.status, api]);

  const signIn = useCallback(async (payload: SessionPayload) => {
    await secureTokenStorage.write({ access: payload.access, refresh: payload.refresh });
    setState({ status: sessionStatusFor(payload.user), profile: payload.user });
  }, []);

  const updateProfile = useCallback(
    async (patch: ProfilePatch) => {
      const profile = await api.updateMe(patch);
      setState({ status: sessionStatusFor(profile), profile });
    },
    [api],
  );

  const replaceProfile = useCallback((profile: Profile) => {
    setState((current) => ({ ...current, profile }));
  }, []);

  const signOut = useCallback(async () => {
    await unregisterPushToken(api);
    await api.signOut();
    setState(SIGNED_OUT);
  }, [api]);

  const value = useMemo<SessionValue>(
    () => ({ ...state, api, chat, calls, ai, mediaHeaders, signIn, updateProfile, replaceProfile, signOut, retry: restore }),
    [state, api, chat, calls, ai, mediaHeaders, signIn, updateProfile, replaceProfile, signOut, restore],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
