import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { UserRound } from 'lucide-react-native';
import { C } from './theme';

type Props = {
  name: string;
  uri?: string | null;
  size: number;
  color?: string;
};

export function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return (first + last).toUpperCase();
}

export default function Avatar({ name, uri, size, color = C.primaryLight }: Props) {
  const shape = { width: size, height: size, borderRadius: size / 2 };

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={shape}
        accessibilityIgnoresInvertColors
        accessibilityLabel={name ? `${name} profile photo` : 'Profile photo'}
      />
    );
  }

  const initials = initialsFor(name);
  return (
    <View style={[styles.base, shape, { backgroundColor: color }]} accessible={false}>
      {initials ? (
        <Text style={[styles.initials, { fontSize: size * 0.36 }]}>{initials}</Text>
      ) : (
        <UserRound size={size * 0.46} color={C.primaryDark} strokeWidth={1.8} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  initials: { fontWeight: '700', color: C.primaryDark, letterSpacing: 0.5 },
});
