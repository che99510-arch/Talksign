import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { errorMessage } from '../api/client';
import type { CallMedia, CallRecord, GroupCall } from '../api/types';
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
  groupCalls: GroupCall[] | null;
  groupRinging: GroupCall | null;
  joinedGroup: GroupCall | null;
  startGroupCall: (conversationId: number, media: CallMedia) => Promise<void>;
  joinGroupCall: (call: GroupCall) => Promise<void>;
  leaveGroupCall: (call: GroupCall) => Promise<void>;
  dismissGroupRing: (call: GroupCall) => void;
  closeGroupCall: () => void;
};

const CallsContext = createContext<CallsValue | null>(null);

export function CallsProvider({ children }: { children: ReactNode }) {
  const { calls: callApi, profile } = useSession();
  const [history, setHistory] = useState<CallRecord[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [active, setActive] = useState<CallRecord | null>(null);
  const [groupCalls, setGroupCalls] = useState<GroupCall[] | null>(null);
  const [ringingGroupIds, setRingingGroupIds] = useState<number[]>([]);
  const [joinedGroup, setJoinedGroup] = useState<GroupCall | null>(null);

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

  const rememberGroup = useCallback((call: GroupCall) => {
    setGroupCalls((current) => {
      const list = current ?? [];
      if (call.status !== 'active') return list.filter((item) => item.id !== call.id);
      return list.some((item) => item.id === call.id)
        ? list.map((item) => (item.id === call.id ? call : item))
        : [call, ...list];
    });
    setJoinedGroup((current) => (current && current.id === call.id ? call : current));
  }, []);

  const reloadGroups = useCallback(async () => {
    try {
      setGroupCalls(await callApi.listGroups());
    } catch {
      setGroupCalls((current) => current ?? []);
    }
  }, [callApi]);

  useEffect(() => {
    reloadHistory();
  }, [reloadHistory]);

  useEffect(() => {
    reloadGroups();
  }, [reloadGroups]);

  const anyRinging = history?.some((call) => call.status === 'ringing') ?? false;
  useEffect(() => {
    if (!anyRinging) return;
    const timer = setInterval(() => void reloadHistory(), RINGING_REFRESH_MS);
    return () => clearInterval(timer);
  }, [anyRinging, reloadHistory]);

  useInboxEvents({
    onEvent: (event) => {
      if (event.type === 'call.updated') remember(event.data as CallRecord);
      if (event.type === 'group_call.updated') rememberGroup(event.data as GroupCall);
      if (event.type === 'group_call.ringing') {
        const call = event.data as GroupCall;
        rememberGroup(call);
        setRingingGroupIds((ids) => (ids.includes(call.id) ? ids : [...ids, call.id]));
      }
    },
    onOpen: () => {
      void reloadHistory();
      void reloadGroups();
    },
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

  const startGroupCall = useCallback(
    async (conversationId: number, media: CallMedia) => {
      let call = await callApi.startGroup(conversationId, media);
      if (!call.participants.some((participant) => participant.id === profile?.id)) {
        call = await callApi.joinGroup(call.id);
      }
      rememberGroup(call);
      setJoinedGroup(call);
    },
    [callApi, profile?.id, rememberGroup],
  );

  const joinGroupCall = useCallback(
    async (call: GroupCall) => {
      const joined = await callApi.joinGroup(call.id);
      rememberGroup(joined);
      setJoinedGroup(joined);
    },
    [callApi, rememberGroup],
  );

  const leaveGroupCall = useCallback(
    async (call: GroupCall) => {
      rememberGroup(await callApi.leaveGroup(call.id));
      setJoinedGroup(null);
    },
    [callApi, rememberGroup],
  );

  const dismissGroupRing = useCallback((call: GroupCall) => {
    setRingingGroupIds((ids) => ids.filter((id) => id !== call.id));
  }, []);

  const closeGroupCall = useCallback(() => setJoinedGroup(null), []);

  const groupRinging =
    groupCalls?.find((call) => ringingGroupIds.includes(call.id) && call.id !== joinedGroup?.id) ?? null;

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
      groupCalls,
      groupRinging,
      joinedGroup,
      startGroupCall,
      joinGroupCall,
      leaveGroupCall,
      dismissGroupRing,
      closeGroupCall,
    }),
    [
      history,
      historyError,
      active,
      reloadHistory,
      placeCall,
      answer,
      decline,
      hangUp,
      closeCall,
      groupCalls,
      groupRinging,
      joinedGroup,
      startGroupCall,
      joinGroupCall,
      leaveGroupCall,
      dismissGroupRing,
      closeGroupCall,
    ],
  );

  return <CallsContext.Provider value={value}>{children}</CallsContext.Provider>;
}

export function useCalls(): CallsValue {
  const value = useContext(CallsContext);
  if (!value) throw new Error('useCalls must be used inside CallsProvider');
  return value;
}
