import type { ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { type Palette, type Typography } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

export function Avatar({
  name,
  uri,
  size = 48,
  icon,
  online = false,
}: {
  name: string;
  uri?: string | null;
  size?: number;
  icon?: ReactNode;
  online?: boolean;
}) {
  const { styles } = useThemedStyles(createStyles);
  const shape = { width: size, height: size, borderRadius: size / 2 };
  const dot = Math.max(10, Math.round(size * 0.28));
  return (
    <View style={{ width: size, height: size }}>
      {uri ? (
        <Image source={{ uri }} style={shape} accessibilityLabel={name} />
      ) : (
        <View style={[styles.fallback, shape]} accessibilityLabel={name}>
          {icon ?? <Text style={[styles.initials, { fontSize: size * 0.36 }]}>{initialsOf(name)}</Text>}
        </View>
      )}
      {online ? (
        <View
          style={[styles.dot, { width: dot, height: dot, borderRadius: dot / 2 }]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      ) : null}
    </View>
  );
}

function initialsOf(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('');
  return letters.toUpperCase() || '?';
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.selectedSurface },
  initials: { fontWeight: '700', color: colors.primary },
  dot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    backgroundColor: colors.online,
    borderWidth: 2,
    borderColor: colors.surface,
  },
});
