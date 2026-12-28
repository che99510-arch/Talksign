import type { LocalVideoTrack, Room, VideoTrack } from 'livekit-client';

import type { CallMedia, MediaCredentials } from '../api/types';

export type MediaPhase = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export type MediaSnapshot = {
  phase: MediaPhase;
  room: Room | null;
  micOn: boolean;
  cameraOn: boolean;
  speakerOn: boolean;
  speakerSupported: boolean;
  remoteVideo: VideoTrack | null;
  localVideo: LocalVideoTrack | null;
  notice: string | null;
};

export type MediaEngine = {
  getSnapshot: () => MediaSnapshot;
  subscribe: (listener: () => void) => () => void;
  connect: (credentials: MediaCredentials, media: CallMedia) => Promise<void>;
  disconnect: () => Promise<void>;
  setMicrophone: (enabled: boolean) => Promise<void>;
  setCamera: (enabled: boolean) => Promise<void>;
  flipCamera: () => Promise<void>;
  setSpeaker: (on: boolean) => Promise<void>;
};
