import {
  ConnectionState,
  RemoteVideoTrack,
  Room,
  RoomEvent,
  Track,
  type LocalVideoTrack,
  type RemoteParticipant,
  type VideoTrack,
} from 'livekit-client';

import type { CallMedia, MediaCredentials } from '../api/types';
import { failureNotice } from './mediaNotices';
import type { MediaEngine, MediaPhase, MediaSnapshot, RemoteTile } from './mediaTypes';

export type PlatformHooks = {
  beforeConnect?: (media: CallMedia) => Promise<void>;
  afterDisconnect?: () => Promise<void>;
  setSpeaker?: (on: boolean) => Promise<void>;
};

function cameraOf(participant: RemoteParticipant): VideoTrack | null {
  const track = participant.getTrackPublication(Track.Source.Camera)?.track;
  return track instanceof RemoteVideoTrack ? track : null;
}

function remoteTiles(room: Room): RemoteTile[] {
  return Array.from(room.remoteParticipants.values()).map((participant) => ({
    identity: participant.identity,
    name: participant.name || participant.identity,
    video: cameraOf(participant),
    speaking: participant.isSpeaking,
  }));
}

export function createMediaEngine(hooks: PlatformHooks = {}): MediaEngine {
  const listeners = new Set<() => void>();
  let room: Room | null = null;
  let facing: 'user' | 'environment' = 'user';
  let snapshot: MediaSnapshot = {
    phase: 'idle',
    room: null,
    micOn: false,
    cameraOn: false,
    speakerOn: false,
    speakerSupported: hooks.setSpeaker !== undefined,
    remoteVideo: null,
    localVideo: null,
    remotes: [],
    selfSpeaking: false,
    notice: null,
  };

  function update(patch: Partial<MediaSnapshot>) {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach((listener) => listener());
  }

  function phaseFor(state: ConnectionState): MediaPhase {
    if (state === ConnectionState.Connected) return 'connected';
    if (state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting) return 'reconnecting';
    if (state === ConnectionState.Connecting) return 'connecting';
    return 'disconnected';
  }

  function teardown(current: Room) {
    if (room !== current) return;
    room = null;
    current.removeAllListeners();
    update({
      phase: 'disconnected',
      room: null,
      micOn: false,
      cameraOn: false,
      remoteVideo: null,
      localVideo: null,
      remotes: [],
      selfSpeaking: false,
    });
    void hooks.afterDisconnect?.().catch(() => undefined);
  }

  function refreshParticipants(current: Room) {
    if (room !== current) return;
    update({ remotes: remoteTiles(current), selfSpeaking: current.localParticipant.isSpeaking });
  }

  function attach(next: Room) {
    next.on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === Track.Kind.Video) update({ remoteVideo: track as VideoTrack });
      refreshParticipants(next);
    });
    next.on(RoomEvent.TrackUnsubscribed, (track) => {
      if (snapshot.remoteVideo === track) update({ remoteVideo: null });
      refreshParticipants(next);
    });
    next.on(RoomEvent.ParticipantConnected, () => refreshParticipants(next));
    next.on(RoomEvent.ParticipantDisconnected, (_participant: RemoteParticipant) => {
      update({ remoteVideo: null });
      refreshParticipants(next);
    });
    next.on(RoomEvent.ActiveSpeakersChanged, () => refreshParticipants(next));
    next.on(RoomEvent.ConnectionStateChanged, (state) => {
      if (room === next) update({ phase: phaseFor(state) });
    });
    next.on(RoomEvent.Disconnected, () => teardown(next));
  }

  function requireRoom(): Room {
    if (!room) throw new Error('Call media is not connected.');
    return room;
  }

  const engine: MediaEngine = {
    getSnapshot: () => snapshot,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async connect(credentials: MediaCredentials, media: CallMedia) {
      if (room) throw new Error('Call media is already connected.');
      update({ phase: 'connecting', notice: null });
      await hooks.beforeConnect?.(media);
      const next = new Room({ adaptiveStream: true, dynacast: true });
      room = next;
      attach(next);
      try {
        await next.connect(credentials.url, credentials.token);
        await next.localParticipant.setMicrophoneEnabled(true);
        update({
          phase: 'connected',
          room: next,
          micOn: next.localParticipant.isMicrophoneEnabled,
          speakerOn: media === 'video',
        });
      } catch (caught) {
        teardown(next);
        await next.disconnect().catch(() => undefined);
        throw caught;
      }
      if (hooks.setSpeaker) {
        await engine.setSpeaker(media === 'video').catch((caught: unknown) => update({ notice: failureNotice('Speaker', caught) }));
      }
      if (media === 'video') {
        await engine.setCamera(true).catch((caught: unknown) => update({ notice: failureNotice('Camera', caught) }));
      }
    },

    async disconnect() {
      const current = room;
      if (!current) return;
      await current.disconnect();
      teardown(current);
    },

    async setMicrophone(enabled) {
      const current = requireRoom();
      await current.localParticipant.setMicrophoneEnabled(enabled);
      update({ micOn: current.localParticipant.isMicrophoneEnabled });
    },

    async setCamera(enabled) {
      const current = requireRoom();
      const publication = await current.localParticipant.setCameraEnabled(enabled);
      update({
        cameraOn: current.localParticipant.isCameraEnabled,
        localVideo: enabled ? ((publication?.track as LocalVideoTrack | undefined) ?? null) : null,
        notice: null,
      });
    },

    async flipCamera() {
      const track = snapshot.localVideo;
      if (!track) throw new Error('Turn the camera on before switching it.');
      facing = facing === 'user' ? 'environment' : 'user';
      await track.restartTrack({ facingMode: facing });
    },

    async setSpeaker(on) {
      if (!hooks.setSpeaker) throw new Error('Speaker routing is set by your device.');
      await hooks.setSpeaker(on);
      update({ speakerOn: on });
    },
  };
  return engine;
}
