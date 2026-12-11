import { StyleSheet, Text } from 'react-native';
import { useTheme } from '../../theme/useTheme';

export function AppText({ variant = 'bodyLarge', color, style, children, ...props }) {
  const { colors, typography, isSenior } = useTheme();
  const baseStyle = typography[variant] || typography.bodyLarge;
  const scaledSize =
    isSenior && (variant === 'bodyLarge' || variant === 'bodyMedium' || variant === 'button')
      ? baseStyle.fontSize + 2
      : baseStyle.fontSize;

  return (
    <Text
      style={[
        baseStyle,
        {
          fontSize: scaledSize,
          lineHeight: isSenior ? Math.round(scaledSize * 1.4) : baseStyle.lineHeight,
          color: color || colors.textPrimary,
        },
        style,
      ]}
      {...props}
    >
      {children}
    </Text>
  );
}

export function MoneyText({ amountPaise, showPlus = false, variant = 'displayLarge', color, style, ...props }) {
  const { formatPaiseInr } = require('../../utils/money');
  const { colors } = useTheme();

  return (
    <AppText
      variant={variant}
      color={color || colors.textPrimary}
      style={[styles.tabular, style]}
      {...props}
    >
      {formatPaiseInr(amountPaise, { showPlus })}
    </AppText>
  );
}

const styles = StyleSheet.create({
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
