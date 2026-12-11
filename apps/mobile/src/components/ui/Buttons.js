import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { AppText } from './AppText';

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  icon = null,
  style,
  testID,
}) {
  const { colors, radii, spacing, minTouchTarget } = useTheme();
  const isDisabled = disabled || loading;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: minTouchTarget,
          borderRadius: radii.button,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          backgroundColor: isDisabled ? colors.semanticDisabled : colors.brandPrimary,
          opacity: pressed ? 0.88 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color="#FFFFFF" size="small" />
      ) : (
        <View style={styles.row}>
          {icon ? <View style={{ marginRight: spacing.xs }}>{icon}</View> : null}
          <AppText variant="button" color="#FFFFFF" style={styles.label}>
            {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  disabled = false,
  icon = null,
  destructive = false,
  style,
  testID,
}) {
  const { colors, radii, spacing, minTouchTarget } = useTheme();
  const borderColor = destructive ? colors.semanticError : colors.borderDefault;
  const textColor = destructive ? colors.semanticError : colors.textPrimary;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: minTouchTarget,
          borderRadius: radii.button,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          backgroundColor: colors.surfaceDefault,
          borderWidth: 1,
          borderColor,
          opacity: disabled ? 0.5 : pressed ? 0.82 : 1,
        },
        style,
      ]}
    >
      <View style={styles.row}>
        {icon ? <View style={{ marginRight: spacing.xs }}>{icon}</View> : null}
        <AppText variant="button" color={textColor} style={styles.label}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontWeight: '600',
  },
});
