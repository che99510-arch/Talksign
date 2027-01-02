import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '../api/client';
import type { Capability } from '../api/types';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { tierLabel } from './capabilityTiers';
import { ErrorText } from './ui';

export function CapabilityList() {
  const { styles } = useThemedStyles(createStyles);
  const { ai } = useSession();
  const [capabilities, setCapabilities] = useState<Capability[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    ai.capabilities()
      .then((loaded) => {
        if (active) setCapabilities(loaded);
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught));
      });
    return () => {
      active = false;
    };
  }, [ai]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>What works now</Text>
      {capabilities === null && !error ? <Text style={styles.hint}>Checking features…</Text> : null}
      {capabilities?.map((capability) => (
        <View key={capability.id} style={styles.row} accessibilityLabel={`${capability.label}. ${tierLabel(capability)}. ${capability.summary}`}>
          <View style={styles.rowHead}>
            <Text style={styles.label}>{capability.label}</Text>
            <Text style={[styles.tier, !capability.available && styles.unavailable]}>{tierLabel(capability)}</Text>
          </View>
          <Text style={styles.hint}>{capability.summary}</Text>
        </View>
      ))}
      <ErrorText message={error} />
    </View>
  );
}

const createStyles = (colors: Palette, type: Typography) =>
  StyleSheet.create({
    wrap: { gap: spacing.sm },
    heading: { ...type.label, color: colors.ink },
    hint: { ...type.caption, lineHeight: 18 },
    row: {
      gap: spacing.xs,
      padding: spacing.sm,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
    label: { fontSize: 15, fontWeight: '700', color: colors.ink, flexShrink: 1 },
    tier: { fontSize: 13, fontWeight: '600', color: colors.primary },
    unavailable: { color: colors.muted },
  });
