import { createElement, useEffect, useRef } from 'react';
import type { LocalVideoTrack, VideoTrack } from 'livekit-client';

export function VideoSurface({ track, mirror = false }: { track: VideoTrack | LocalVideoTrack; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);
  return createElement('video', {
    ref,
    autoPlay: true,
    playsInline: true,
    muted: true,
    style: { width: '100%', height: '100%', objectFit: 'cover', transform: mirror ? 'scaleX(-1)' : undefined },
  });
}
