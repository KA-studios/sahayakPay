import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';

export function AppCard({ children, style, highlighted = false }) {
  const { colors, radii, spacing } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: highlighted ? colors.brandSecondary : colors.surfaceDefault,
          borderColor: highlighted ? colors.brandPrimary : colors.borderDefault,
          borderRadius: radii.card,
          padding: spacing.md,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
});
