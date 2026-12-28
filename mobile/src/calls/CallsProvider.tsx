import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { errorMessage } from '../api/client';
import type { CallMedia, CallRecord } from '../api/types';
import { useInboxEvents } from '../realtime/InboxProvider';
import { useSession } from '../session/SessionProvider';
import { incomingCall, upsertCall } from './format';

const RINGING_REFRESH_MS = 5000;

type CallsValue = {
  history: CallRecord[] | null;
  historyError: string | null;
  incoming: CallRecord | null;
  active: CallRecord | null;
  reloadHistory: () => Promise<void>;
  placeCall: (calleeId: number, media: CallMedia) => Promise<void>;
  answer: (call: CallRecord) => Promise<void>;
  decline: (call: CallRecord) => Promise<void>;
  hangUp: (call: CallRecord) => Promise<void>;
  closeCall: () => void;
};

const CallsContext = createContext<CallsValue | null>(null);

export function CallsProvider({ children }: { children: ReactNode }) {
  const { calls: callApi } = useSession();
  const [history, setHistory] = useState<CallRecord[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [active, setActive] = useState<CallRecord | null>(null);

  const remember = useCallback((call: CallRecord) => {
    setHistory((current) => upsertCall(current ?? [], call));
    setActive((current) => (current && current.id === call.id ? call : current));
  }, []);

  const reloadHistory = useCallback(async () => {
    try {
      setHistory(await callApi.list());
      setHistoryError(null);
    } catch (caught) {
      setHistoryError(errorMessage(caught));
    }
  }, [callApi]);

  useEffect(() => {
    reloadHistory();
  }, [reloadHistory]);

  const anyRinging = history?.some((call) => call.status === 'ringing') ?? false;
  useEffect(() => {
    if (!anyRinging) return;
    const timer = setInterval(() => void reloadHistory(), RINGING_REFRESH_MS);
    return () => clearInterval(timer);
  }, [anyRinging, reloadHistory]);

  useInboxEvents({
    onEvent: (event) => {
      if (event.type === 'call.updated') remember(event.data as CallRecord);
    },
    onOpen: reloadHistory,
  });

  const placeCall = useCallback(
    async (calleeId: number, media: CallMedia) => {
      const call = await callApi.create(calleeId, media);
      remember(call);
      setActive(call);
    },
    [callApi, remember],
  );

  const answer = useCallback(
    async (call: CallRecord) => {
      const updated = await callApi.answer(call.id);
      remember(updated);
      setActive(updated);
    },
    [callApi, remember],
  );

  const decline = useCallback(
    async (call: CallRecord) => {
      remember(await callApi.decline(call.id));
    },
    [callApi, remember],
  );

  const hangUp = useCallback(
    async (call: CallRecord) => {
      remember(await callApi.end(call.id));
    },
    [callApi, remember],
  );

  const closeCall = useCallback(() => setActive(null), []);

  const value = useMemo<CallsValue>(
    () => ({
      history,
      historyError,
      incoming: history ? incomingCall(history) : null,
      active,
      reloadHistory,
      placeCall,
      answer,
      decline,
      hangUp,
      closeCall,
    }),
    [history, historyError, active, reloadHistory, placeCall, answer, decline, hangUp, closeCall],
  );

  return <CallsContext.Provider value={value}>{children}</CallsContext.Provider>;
}

export function useCalls(): CallsValue {
  const value = useContext(CallsContext);
  if (!value) throw new Error('useCalls must be used inside CallsProvider');
  return value;
}
