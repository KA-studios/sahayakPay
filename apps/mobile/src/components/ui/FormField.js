import { StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { AppText } from './AppText';

export function FormField({
  label,
  error,
  value,
  onChangeText,
  onBlur,
  placeholder,
  secureTextEntry = false,
  keyboardType = 'default',
  autoCapitalize = 'none',
  autoComplete,
  testID,
}) {
  const { colors, radii, spacing, minTouchTarget, bodyFontSize } = useTheme();

  return (
    <View style={{ marginBottom: spacing.md }}>
      <AppText variant="bodyMedium" color={colors.textPrimary} style={styles.label}>
        {label}
      </AppText>
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        style={[
          styles.input,
          {
            minHeight: minTouchTarget,
            fontSize: bodyFontSize,
            borderRadius: radii.input,
            borderColor: error ? colors.semanticError : colors.borderDefault,
            backgroundColor: colors.surfaceDefault,
            color: colors.textPrimary,
            paddingHorizontal: spacing.sm,
          },
        ]}
      />
      {error ? (
        <AppText variant="caption" color={colors.semanticError} style={{ marginTop: spacing.xxs }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    fontWeight: '500',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    paddingVertical: 10,
  },
});
