import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useSession } from './session/SessionProvider';
import { readAccessibility } from './settings/accessibility';
import { buildType, palettes, type Palette, type Typography } from './theme';

type Theme = { colors: Palette; type: Typography };

function makeTheme(highContrast: boolean): Theme {
  const colors = highContrast ? palettes.highContrast : palettes.standard;
  return { colors, type: buildType(colors) };
}

const ThemeContext = createContext<Theme>(makeTheme(false));

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { profile } = useSession();
  const highContrast = readAccessibility(profile?.accessibility_settings).highContrast;
  const theme = useMemo(() => makeTheme(highContrast), [highContrast]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

export function useThemedStyles<T>(
  createStyles: (colors: Palette, type: Typography) => T,
): Theme & { styles: T } {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme.colors, theme.type), [createStyles, theme]);
  return { ...theme, styles };
}
