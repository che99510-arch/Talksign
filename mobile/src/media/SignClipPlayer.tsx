import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

import { readAccessibility } from '../settings/accessibility';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

type Source = { uri: string; headers: Record<string, string> };

const autoPlayed = new Set<string>();

export function SignClipPlayer({ url, label, autoPlay = false }: { url: string; label: string; autoPlay?: boolean }) {
  const { styles } = useThemedStyles(createStyles);
  const { mediaHeaders, profile } = useSession();
  const playAutomatically = autoPlay && readAccessibility(profile?.accessibility_settings).autoPlaySignClips;
  const [source, setSource] = useState<Source | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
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

  const player = useVideoPlayer(source, (instance) => {
    instance.loop = false;
  });

  useEffect(() => {
    const subscription = player.addListener('statusChange', ({ status }) => {
      if (status === 'error') setFailed(true);
    });
    return () => subscription.remove();
  }, [player]);

  useEffect(() => {
    if (!playAutomatically || !source || autoPlayed.has(url)) return;
    autoPlayed.add(url);
    player.play();
  }, [playAutomatically, source, player, url]);

  if (failed) {
    return (
      <View style={styles.frame} accessibilityLiveRegion="polite">
        <Text style={styles.message}>This sign clip could not be played. Check your connection and try again.</Text>
      </View>
    );
  }

  return (
    <VideoView
      player={player}
      style={styles.frame}
      nativeControls
      contentFit="contain"
      accessibilityLabel={`Sign clip: ${label}`}
    />
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radius.sm,
    backgroundColor: colors.ink,
    justifyContent: 'center',
  },
  message: { color: colors.onPrimary, fontSize: 13, padding: spacing.md, textAlign: 'center' },
});
