import { StyleSheet } from 'react-native';
import { VideoView } from '@livekit/react-native';
import type { LocalVideoTrack, VideoTrack } from 'livekit-client';

export function VideoSurface({ track, mirror = false }: { track: VideoTrack | LocalVideoTrack; mirror?: boolean }) {
  return <VideoView videoTrack={track} objectFit="cover" mirror={mirror} style={StyleSheet.absoluteFill} />;
}
