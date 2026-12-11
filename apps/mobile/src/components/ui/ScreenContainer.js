import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/useTheme';

export function ScreenContainer({ children, scrollable = true, maxWidth = 920, contentStyle }) {
  const { colors, spacing } = useTheme();

  if (!scrollable) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.backgroundDefault }]}>
        <View style={[styles.inner, { maxWidth, padding: spacing.md }, contentStyle]}>{children}</View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.backgroundDefault }]}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { padding: spacing.md }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.inner, { maxWidth }, contentStyle]}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    alignSelf: 'center',
  },
});
