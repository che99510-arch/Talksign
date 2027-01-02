import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomEvent, type RemoteParticipant, type Room } from 'livekit-client';

import { errorMessage } from '../api/client';
import type { PreferredLanguage } from '../api/types';
import {
  appendCaptionLine,
  parseCaptionLine,
  parseCaptionStatus,
  type CaptionLine,
  type CaptionStatus,
} from '../speech/captions';
import {
  CAPTION_PREFS_HEARTBEAT_MS,
  CAPTION_PREFS_STALE_MS,
  CAPTION_PREFS_TOPIC,
  CAPTION_WORKER_SILENT_MS,
  CAPTIONS_TOPIC,
  decodeCaptionEnvelope,
  encodeCaptionPrefs,
  parseCaptionPrefs,
} from './captionTransport';
import {
  encodeSigning,
  parseSigning,
  pruneStale,
  SIGNING_HEARTBEAT_MS,
  SIGNING_STALE_MS,
  SIGNING_TOPIC,
  withMember,
} from './groupCalls';

export type GroupRoomFeed = {
  lines: CaptionLine[];
  statuses: Record<number, CaptionStatus>;
  captionError: string | null;
  workerSilent: boolean;
  signers: string[];
  selfSigning: boolean;
  setSelfSigning: (active: boolean) => void;
  viewers: string[];
};

export function useGroupRoom({
  callId,
  language,
  captionsOn,
  shareSpeech,
  room,
}: {
  callId: number;
  language: PreferredLanguage;
  captionsOn: boolean;
  shareSpeech: boolean;
  room: Room | null;
}): GroupRoomFeed {
  const [lines, setLines] = useState<CaptionLine[]>([]);
  const [statuses, setStatuses] = useState<Record<number, CaptionStatus>>({});
  const [captionError, setCaptionError] = useState<string | null>(null);
  const [workerReady, setWorkerReady] = useState(false);
  const [workerSilent, setWorkerSilent] = useState(false);
  const [signers, setSigners] = useState<string[]>([]);
  const [selfSigning, setSelfSigningState] = useState(false);
  const [viewers, setViewers] = useState<string[]>([]);
  const lastSeenRef = useRef<Record<string, number>>({});
  const viewerSeenRef = useRef<Record<string, number>>({});

  const setSelfSigning = useCallback((active: boolean) => setSelfSigningState(active), []);

  useEffect(() => {
    if (!room) return;
    const publishSigning = (active: boolean) =>
      room.localParticipant
        .publishData(encodeSigning(active), { reliable: true, topic: SIGNING_TOPIC })
        .catch((caught: unknown) => setCaptionError(errorMessage(caught)));

    void publishSigning(selfSigning);
    if (!selfSigning) return;
    const heartbeat = setInterval(() => void publishSigning(true), SIGNING_HEARTBEAT_MS);
    return () => clearInterval(heartbeat);
  }, [room, selfSigning]);

  useEffect(() => {
    if (!room) {
      setSigners([]);
      return;
    }
    const onSigning = (payload: Uint8Array, participant?: RemoteParticipant, _kind?: unknown, topic?: string) => {
      if (topic !== SIGNING_TOPIC || !participant) return;
      const active = parseSigning(payload);
      if (active === null) return;
      if (active) lastSeenRef.current[participant.identity] = Date.now();
      setSigners((current) => withMember(current, participant.identity, active));
    };
    const onLeft = (participant: RemoteParticipant) => {
      setSigners((current) => withMember(current, participant.identity, false));
    };
    const prune = setInterval(() => {
      const now = Date.now();
      setSigners((current) => pruneStale(current, lastSeenRef.current, now, SIGNING_STALE_MS));
    }, SIGNING_HEARTBEAT_MS);
    room.on(RoomEvent.DataReceived, onSigning);
    room.on(RoomEvent.ParticipantDisconnected, onLeft);
    return () => {
      clearInterval(prune);
      room.off(RoomEvent.DataReceived, onSigning);
      room.off(RoomEvent.ParticipantDisconnected, onLeft);
    };
  }, [room]);

  useEffect(() => {
    if (!room) {
      setViewers([]);
      return;
    }
    const onPrefs = (payload: Uint8Array, participant?: RemoteParticipant, _kind?: unknown, topic?: string) => {
      if (topic !== CAPTION_PREFS_TOPIC || !participant) return;
      const prefs = parseCaptionPrefs(payload);
      if (!prefs) return;
      if (prefs.enabled) viewerSeenRef.current[participant.identity] = Date.now();
      setViewers((current) => withMember(current, participant.identity, prefs.enabled));
    };
    const onLeft = (participant: RemoteParticipant) => {
      setViewers((current) => withMember(current, participant.identity, false));
    };
    const prune = setInterval(() => {
      const now = Date.now();
      setViewers((current) => pruneStale(current, viewerSeenRef.current, now, CAPTION_PREFS_STALE_MS));
    }, CAPTION_PREFS_HEARTBEAT_MS);
    room.on(RoomEvent.DataReceived, onPrefs);
    room.on(RoomEvent.ParticipantDisconnected, onLeft);
    return () => {
      clearInterval(prune);
      room.off(RoomEvent.DataReceived, onPrefs);
      room.off(RoomEvent.ParticipantDisconnected, onLeft);
    };
  }, [room]);

  useEffect(() => {
    if (!room || !captionsOn) return;
    const publishPrefs = (on: boolean) =>
      room.localParticipant
        .publishData(encodeCaptionPrefs(on, language, shareSpeech), { reliable: true, topic: CAPTION_PREFS_TOPIC })
        .catch((caught: unknown) => setCaptionError(errorMessage(caught)));

    void publishPrefs(true);
    const heartbeat = setInterval(() => void publishPrefs(true), CAPTION_PREFS_HEARTBEAT_MS);

    // LiveKit withholds the sender of hidden participants, so only the caption worker arrives without one.
    const onData = (payload: Uint8Array, participant?: RemoteParticipant, _kind?: unknown, topic?: string) => {
      if (topic !== CAPTIONS_TOPIC || participant !== undefined) return;
      const envelope = decodeCaptionEnvelope(payload);
      if (!envelope) return;
      if (envelope.event === 'group.caption') {
        const line = parseCaptionLine(envelope.data);
        if (line?.callId === callId) setLines((current) => appendCaptionLine(current, line));
        return;
      }
      if (envelope.event === 'group.caption.worker') {
        setWorkerReady(true);
        return;
      }
      if (envelope.event === 'group.caption.status') {
        const status = parseCaptionStatus(envelope.data);
        if (!status || status.callId !== callId) return;
        setWorkerReady(true);
        setStatuses((current) => ({ ...current, [status.speakerId]: status }));
      }
    };
    room.on(RoomEvent.DataReceived, onData);

    return () => {
      clearInterval(heartbeat);
      room.off(RoomEvent.DataReceived, onData);
      void publishPrefs(false);
    };
  }, [room, captionsOn, language, shareSpeech, callId]);

  useEffect(() => {
    if (!room || !captionsOn || workerReady) {
      setWorkerSilent(false);
      return;
    }
    const timer = setTimeout(() => setWorkerSilent(true), CAPTION_WORKER_SILENT_MS);
    return () => clearTimeout(timer);
  }, [room, captionsOn, workerReady]);

  return { lines, statuses, captionError, workerSilent, signers, selfSigning, setSelfSigning, viewers };
}
