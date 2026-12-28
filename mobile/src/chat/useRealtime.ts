import { useCallback, useEffect, useRef } from 'react';

import { API_BASE_URL } from '../api/config';
import { secureTokenStorage } from '../api/tokenStorage';
import { socketUrl } from '../api/wsUrl';

export type RealtimeEvent = { type: string; data: unknown };
export type RealtimeSend = (message: Record<string, unknown>) => void;

type Handlers = {
  onEvent: (event: RealtimeEvent) => void;
  onOpen: () => void;
  onClose?: () => void;
  refreshSession: () => Promise<unknown>;
};

const UNAUTHORIZED = 4401;
const MAX_DELAY_MS = 30_000;
const OPEN = 1;
const SESSION_READY = 'session.ready';

export function useRealtime(path: string, handlers: Handlers): { send: RealtimeSend } {
  const latest = useRef(handlers);
  const socketRef = useRef<WebSocket | null>(null);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    let attempt = 0;
    let tokenStale = false;

    async function connect() {
      if (tokenStale) {
        await latest.current.refreshSession().catch(() => undefined);
        tokenStale = false;
      }
      const tokens = await secureTokenStorage.read();
      if (closed || !tokens) return;
      const next = new WebSocket(socketUrl(API_BASE_URL, path));
      socket = next;
      socketRef.current = next;
      next.onopen = () => {
        next.send(JSON.stringify({ type: 'auth', token: tokens.access }));
      };
      next.onmessage = (message) => {
        const event = JSON.parse(message.data as string) as RealtimeEvent;
        if (event.type === SESSION_READY) {
          attempt = 0;
          latest.current.onOpen();
          return;
        }
        latest.current.onEvent(event);
      };
      next.onclose = (close) => {
        if (closed) return;
        tokenStale = close.code === UNAUTHORIZED;
        latest.current.onClose?.();
        timer = setTimeout(connect, Math.min(MAX_DELAY_MS, 1000 * 2 ** attempt));
        attempt += 1;
      };
    }

    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      socket?.close();
      socketRef.current = null;
    };
  }, [path]);

  const send = useCallback<RealtimeSend>((message) => {
    const socket = socketRef.current;
    if (socket?.readyState === OPEN) socket.send(JSON.stringify(message));
  }, []);

  return { send };
}
