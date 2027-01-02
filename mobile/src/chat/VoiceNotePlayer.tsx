import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Pause, Play } from 'lucide-react-native';

import { useSession } from '../session/SessionProvider';
import { formatDuration } from './format';

type Source = { uri: string; headers: Record<string, string> };

export function VoiceNotePlayer({ url, durationMs, color }: { url: string; durationMs: number | null; color: string }) {
  const { mediaHeaders } = useSession();
  const [source, setSource] = useState<Source | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    mediaHeaders()
      .then((headers) => {
        if (active) setSource({ uri: url, headers });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [url, mediaHeaders]);

  if (failed) return <Text style={[styles.label, { color }]}>This voice note could not be loaded.</Text>;
  if (!source) return <ActivityIndicator color={color} />;
  return <LoadedVoiceNote source={source} durationMs={durationMs} color={color} />;
}

function LoadedVoiceNote({ source, durationMs, color }: { source: Source; durationMs: number | null; color: string }) {
  const player = useAudioPlayer(source);
  const status = useAudioPlayerStatus(player);
  const finished = status.duration > 0 && status.currentTime >= status.duration;

  function toggle() {
    if (status.playing) {
      player.pause();
      return;
    }
    if (status.didJustFinish || finished) void player.seekTo(0);
    player.play();
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={status.playing ? 'Pause voice note' : 'Play voice note'}
      onPress={toggle}
      style={styles.row}
    >
      {status.playing ? <Pause size={18} color={color} /> : <Play size={18} color={color} />}
      <Text style={[styles.label, { color }]}>Voice note • {formatDuration(durationMs)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 16, lineHeight: 22 },
});
