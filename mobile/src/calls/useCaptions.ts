import { useEffect, useRef, useState } from 'react';
import { useAudioRecorder } from '@siteed/audio-studio';
import { RoomEvent, type RemoteParticipant, type Room } from 'livekit-client';

import { errorMessage } from '../api/client';
import { API_BASE_URL } from '../api/config';
import type { PreferredLanguage } from '../api/types';
import { secureTokenStorage } from '../api/tokenStorage';
import { socketUrl } from '../api/wsUrl';
import { useInboxEvents } from '../realtime/InboxProvider';
import {
  appendCaptionLine,
  parseCaptionLine,
  parseCaptionStatus,
  type CaptionLine,
  type CaptionStatus,
} from '../speech/captions';
import {
  CAPTION_PREFS_HEARTBEAT_MS,
  CAPTION_PREFS_TOPIC,
  CAPTION_WORKER_SILENT_MS,
  CAPTIONS_TOPIC,
  decodeCaptionEnvelope,
  encodeCaptionPrefs,
} from './captionTransport';
import { pcmBytes } from './pcm';

const SAMPLE_RATE = 16000;
const FRAME_INTERVAL_MS = 250;
const MAX_RETRY_MS = 30_000;
const OPEN = 1;
const TERMINAL_CLOSE_CODES = new Set([1000, 1009, 4403, 4503]);

export type CaptionSource = 'livekit' | 'fallback' | 'pending';

export type CaptionFeed = {
  lines: CaptionLine[];
  selfStatus: CaptionStatus | null;
  peerStatus: CaptionStatus | null;
  captionError: string | null;
  workerSilent: boolean;
};

export function useCaptions({
  callId,
  selfId,
  peerId,
  language,
  enabled,
  shareSpeech,
  source,
  room,
}: {
  callId: number;
  selfId: number;
  peerId: number;
  language: PreferredLanguage;
  enabled: boolean;
  shareSpeech: boolean;
  source: CaptionSource;
  room: Room | null;
}): CaptionFeed {
  const [lines, setLines] = useState<CaptionLine[]>([]);
  const [selfStatus, setSelfStatus] = useState<CaptionStatus | null>(null);
  const [peerStatus, setPeerStatus] = useState<CaptionStatus | null>(null);
  const [captionError, setCaptionError] = useState<string | null>(null);
  const [socketOpen, setSocketOpen] = useState(false);
  const [workerReady, setWorkerReady] = useState(false);
  const [workerSilent, setWorkerSilent] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const recorder = useAudioRecorder();
  const recorderRef = useRef(recorder);
  recorderRef.current = recorder;

  const serverActive = enabled && source === 'livekit' && room !== null;
  const fallbackActive = enabled && source === 'fallback';

  useInboxEvents({
    onEvent: (event) => {
      if (source !== 'fallback') return;
      if (event.type === 'call.caption') {
        const line = parseCaptionLine(event.data);
        if (line?.callId === callId) setLines((current) => appendCaptionLine(current, line));
        return;
      }
      if (event.type === 'call.caption.status') {
        const status = parseCaptionStatus(event.data);
        if (!status || status.callId !== callId) return;
        if (status.speakerId === selfId) setSelfStatus(status);
        else if (status.speakerId === peerId) setPeerStatus(status);
      }
    },
  });

  useEffect(() => {
    if (!room || !serverActive) return;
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
      if (envelope.event === 'call.caption') {
        const line = parseCaptionLine(envelope.data);
        if (line?.callId === callId) setLines((current) => appendCaptionLine(current, line));
        return;
      }
      if (envelope.event === 'call.caption.worker') {
        setWorkerReady(true);
        return;
      }
      if (envelope.event === 'call.caption.status') {
        const status = parseCaptionStatus(envelope.data);
        if (!status || status.callId !== callId) return;
        setWorkerReady(true);
        if (status.speakerId === selfId) setSelfStatus(status);
        else if (status.speakerId === peerId) setPeerStatus(status);
      }
    };
    room.on(RoomEvent.DataReceived, onData);

    return () => {
      clearInterval(heartbeat);
      room.off(RoomEvent.DataReceived, onData);
      void publishPrefs(false);
    };
  }, [room, serverActive, language, shareSpeech, callId, selfId, peerId]);

  useEffect(() => {
    if (!serverActive || workerReady) {
      setWorkerSilent(false);
      return;
    }
    const timer = setTimeout(() => setWorkerSilent(true), CAPTION_WORKER_SILENT_MS);
    return () => clearTimeout(timer);
  }, [serverActive, workerReady]);

  useEffect(() => {
    if (!fallbackActive) {
      setSocketOpen(false);
      setSelfStatus(null);
      setPeerStatus(null);
      return;
    }
    let closed = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let socket: WebSocket | null = null;

    async function connect() {
      const tokens = await secureTokenStorage.read();
      if (closed || !tokens) return;
      const next = new WebSocket(socketUrl(API_BASE_URL, `/ws/calls/${callId}/captions/`));
      socket = next;
      socketRef.current = next;
      next.onopen = () => {
        attempt = 0;
        setSelfStatus(null);
        next.send(JSON.stringify({ type: 'auth', token: tokens.access, language }));
        setSocketOpen(true);
      };
      next.onclose = (close) => {
        setSocketOpen(false);
        if (socketRef.current === next) socketRef.current = null;
        if (closed || TERMINAL_CLOSE_CODES.has(close.code)) return;
        timer = setTimeout(connect, Math.min(MAX_RETRY_MS, 1000 * 2 ** attempt));
        attempt += 1;
      };
    }

    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      socket?.close();
      socketRef.current = null;
      setSocketOpen(false);
    };
  }, [fallbackActive, callId, language]);

  const selfLive = fallbackActive && socketOpen && selfStatus?.state === 'live';

  useEffect(() => {
    if (!selfLive) return;
    let active = true;
    const recording = recorderRef.current;
    recording
      .startRecording({
        sampleRate: SAMPLE_RATE,
        channels: 1,
        encoding: 'pcm_16bit',
        interval: FRAME_INTERVAL_MS,
        onAudioStream: async (event) => {
          const socket = socketRef.current;
          if (socket?.readyState !== OPEN) return;
          socket.send(pcmBytes(event.data).slice().buffer);
        },
      })
      .catch((caught: unknown) => {
        if (active) setCaptionError(errorMessage(caught));
      });
    return () => {
      active = false;
      recording.stopRecording().catch(() => undefined);
    };
  }, [selfLive]);

  return { lines, selfStatus, peerStatus, captionError, workerSilent };
}
