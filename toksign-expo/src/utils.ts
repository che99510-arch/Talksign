import { useWindowDimensions } from 'react-native';

export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const factor = Math.min(1.12, Math.max(0.82, width / 390));

  return {
    width,
    height,
    isSmall: width < 360 || height < 650,
    isLandscape: width > height,
    factor,
    scale: (size: number) => Math.round(size * factor),
    horizontalPadding: width >= 768 ? 32 : width < 360 ? 12 : 18,
    maxContentWidth: width >= 768 ? 720 : width,
  };
}
