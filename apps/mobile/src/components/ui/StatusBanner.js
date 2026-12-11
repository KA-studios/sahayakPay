import { AlertTriangle, CheckCircle2, Info } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { AppText } from './AppText';

export function StatusBanner({ tone = 'info', message, style }) {
  const { colors, radii, spacing, colorScheme } = useTheme();
  const isDark = colorScheme === 'dark';

  const palette = {
    info: { bg: colors.brandSecondary, border: colors.semanticInfo, fg: colors.semanticInfo, Icon: Info },
    success: { bg: colors.brandSecondary, border: colors.semanticSuccess, fg: colors.semanticSuccess, Icon: CheckCircle2 },
    warning: { bg: isDark ? colors.surfaceDefault : '#FDF4E1', border: colors.semanticWarning, fg: colors.semanticWarning, Icon: AlertTriangle },
    error: { bg: isDark ? colors.surfaceDefault : '#FDECEC', border: colors.semanticError, fg: colors.semanticError, Icon: AlertTriangle },
  }[tone] || { bg: colors.brandSecondary, border: colors.semanticInfo, fg: colors.semanticInfo, Icon: Info };

  const IconComponent = palette.Icon;

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderRadius: radii.button,
          padding: spacing.sm,
        },
        style,
      ]}
    >
      <IconComponent size={18} color={palette.fg} style={{ marginRight: spacing.xs }} />
      <AppText variant="bodyMedium" color={palette.fg} style={styles.text}>
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  text: {
    flex: 1,
    fontWeight: '500',
  },
});
