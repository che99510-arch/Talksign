import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useRealtime, type RealtimeEvent } from '../chat/useRealtime';
import { useSession } from '../session/SessionProvider';

export type InboxListener = {
  onEvent: (event: RealtimeEvent) => void;
  onOpen?: () => void;
};

type InboxValue = {
  subscribe: (listener: InboxListener) => () => void;
  connected: boolean;
};

const InboxContext = createContext<InboxValue | null>(null);

export function InboxProvider({ children }: { children: ReactNode }) {
  const { api } = useSession();
  const listeners = useRef(new Set<InboxListener>());
  const [connected, setConnected] = useState(false);

  useRealtime('/ws/inbox/', {
    onEvent: (event) => listeners.current.forEach((listener) => listener.onEvent(event)),
    onOpen: () => {
      setConnected(true);
      listeners.current.forEach((listener) => listener.onOpen?.());
    },
    onClose: () => setConnected(false),
    refreshSession: () => api.fetchMe(),
  });

  const subscribe = useCallback((listener: InboxListener) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  const value = useMemo(() => ({ subscribe, connected }), [subscribe, connected]);
  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>;
}

export function useInboxEvents(listener: InboxListener) {
  const inbox = useContext(InboxContext);
  if (!inbox) throw new Error('useInboxEvents must be used inside InboxProvider');
  const latest = useRef(listener);
  useEffect(() => {
    latest.current = listener;
  });
  useEffect(
    () =>
      inbox.subscribe({
        onEvent: (event) => latest.current.onEvent(event),
        onOpen: () => latest.current.onOpen?.(),
      }),
    [inbox],
  );
}

export function useInboxConnection(): boolean {
  const inbox = useContext(InboxContext);
  if (!inbox) throw new Error('useInboxConnection must be used inside InboxProvider');
  return inbox.connected;
}
