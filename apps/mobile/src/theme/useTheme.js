import { ADAPTIVE_MODES } from '@sahayakpay/contracts';
import { darkColors, lightColors, radii, spacing, typography } from '@sahayakpay/ui-tokens';
import { useAppStore } from '../store/useAppStore';

export function useTheme() {
  const colorScheme = useAppStore((s) => s.colorScheme);
  const adaptiveMode = useAppStore((s) => s.adaptiveMode);
  const colors = colorScheme === 'dark' ? darkColors : lightColors;
  const isSenior = adaptiveMode === ADAPTIVE_MODES.SENIOR_SHIELD;

  return {
    colors,
    spacing,
    radii,
    typography,
    colorScheme,
    adaptiveMode,
    isSenior,
    minTouchTarget: isSenior ? 56 : 48,
    bodyFontSize: isSenior ? 18 : typography.bodyLarge.fontSize,
  };
}
