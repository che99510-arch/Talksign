const standardColors = {
  primary: '#6C47FF',
  primaryPressed: '#5A36E6',
  secondary: '#2563EB',
  canvas: '#F8F9FB',
  surface: '#FFFFFF',
  selectedSurface: '#EEEBFE',
  ink: '#14132B',
  body: '#374151',
  muted: '#4B5563',
  subtle: '#9CA3AF',
  border: '#E5E7EB',
  track: '#E5E7EB',
  dot: '#D1D5DB',
  primaryDisabled: '#C9BDFF',
  danger: '#B91C1C',
  online: '#16A34A',
  onPrimary: '#FFFFFF',
};

const highContrastColors: Palette = {
  primary: '#3A1BB8',
  primaryPressed: '#2A0F8A',
  secondary: '#0B3FA8',
  canvas: '#FFFFFF',
  surface: '#FFFFFF',
  selectedSurface: '#D9D2FF',
  ink: '#000000',
  body: '#000000',
  muted: '#1F2937',
  subtle: '#374151',
  border: '#525252',
  track: '#6B7280',
  dot: '#6B7280',
  primaryDisabled: '#8F82D6',
  danger: '#991B1B',
  online: '#14532D',
  onPrimary: '#FFFFFF',
};

export type Palette = { readonly [K in keyof typeof standardColors]: string };

export const palettes: { standard: Palette; highContrast: Palette } = {
  standard: standardColors,
  highContrast: highContrastColors,
};

export function buildType(colors: Palette) {
  return {
    display: { fontSize: 28, fontWeight: '700', lineHeight: 34, color: colors.ink },
    title: { fontSize: 20, fontWeight: '700', color: colors.ink },
    body: { fontSize: 16, fontWeight: '400', lineHeight: 23, color: colors.muted },
    label: { fontSize: 14, fontWeight: '600', color: colors.body },
    caption: { fontSize: 13, fontWeight: '400', color: colors.muted },
    button: { fontSize: 17, fontWeight: '600', color: colors.onPrimary },
  } as const;
}

export type Typography = ReturnType<typeof buildType>;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 10, md: 14, lg: 18, pill: 999 } as const;
