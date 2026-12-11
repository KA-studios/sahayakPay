import { useRouter } from 'expo-router';
import { Check, Languages, ShieldCheck } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ADAPTIVE_MODES, SUPPORTED_LANGUAGES } from '@sahayakpay/contracts';
import { useAppStore } from '../../src/store/useAppStore';
import { useTheme } from '../../src/theme/useTheme';
import { AppCard } from '../../src/components/ui/AppCard';
import { AppText } from '../../src/components/ui/AppText';
import { PrimaryButton, SecondaryButton } from '../../src/components/ui/Buttons';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';

const LANGUAGE_OPTIONS = [
  { code: SUPPORTED_LANGUAGES.EN_IN, label: 'English (India)', native: 'English' },
  { code: SUPPORTED_LANGUAGES.HI_IN, label: 'Hindi (हिन्दी)', native: 'हिन्दी' },
];

const MODE_OPTIONS = [
  ADAPTIVE_MODES.STANDARD,
  ADAPTIVE_MODES.MERCHANT,
  ADAPTIVE_MODES.WORKER,
  ADAPTIVE_MODES.SENIOR_SHIELD,
];

export default function WelcomeScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, radii, spacing, minTouchTarget } = useTheme();
  const preferredLanguage = useAppStore((s) => s.preferredLanguage);
  const adaptiveMode = useAppStore((s) => s.adaptiveMode);
  const setPreferredLanguage = useAppStore((s) => s.setPreferredLanguage);
  const setAdaptiveMode = useAppStore((s) => s.setAdaptiveMode);

  return (
    <ScreenContainer maxWidth={640}>
      <View style={[styles.brandRow, { marginBottom: spacing.lg }]}>
        <View style={[styles.logoBadge, { backgroundColor: colors.brandPrimary, borderRadius: radii.button }]}>
          <ShieldCheck size={20} color="#FFFFFF" />
        </View>
        <View style={{ marginLeft: spacing.sm }}>
          <AppText variant="title" color={colors.brandPrimary} style={styles.brandName}>
            {t('app.name')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('app.tagline')}
          </AppText>
        </View>
      </View>

      <AppText variant="headingLarge" style={{ marginBottom: spacing.xs }}>
        {t('onboarding.welcomeTitle')}
      </AppText>
      <AppText variant="bodyLarge" color={colors.textSecondary} style={{ marginBottom: spacing.lg }}>
        {t('onboarding.welcomeSubtitle')}
      </AppText>

      <View style={[styles.sectionHeader, { marginBottom: spacing.xs }]}>
        <Languages size={18} color={colors.brandPrimary} style={{ marginRight: spacing.xs }} />
        <AppText variant="headingSmall">{t('onboarding.chooseLanguage')}</AppText>
      </View>

      <View style={[styles.langRow, { gap: spacing.sm, marginBottom: spacing.lg }]}>
        {LANGUAGE_OPTIONS.map((lang) => {
          const selected = preferredLanguage === lang.code;
          return (
            <Pressable
              key={lang.code}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setPreferredLanguage(lang.code)}
              style={[
                styles.langChip,
                {
                  minHeight: minTouchTarget,
                  borderRadius: radii.button,
                  borderColor: selected ? colors.brandPrimary : colors.borderDefault,
                  backgroundColor: selected ? colors.brandSecondary : colors.surfaceDefault,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                },
              ]}
            >
              <View style={styles.chipInner}>
                <AppText variant="bodyLarge" color={selected ? colors.brandPrimary : colors.textPrimary} style={styles.bold}>
                  {lang.native}
                </AppText>
                {selected ? <Check size={18} color={colors.brandPrimary} /> : null}
              </View>
              <AppText variant="caption" color={colors.textSecondary}>
                {lang.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('onboarding.chooseMode')}
      </AppText>

      <View style={{ gap: spacing.sm, marginBottom: spacing.xl }}>
        {MODE_OPTIONS.map((mode) => {
          const selected = adaptiveMode === mode;
          return (
            <Pressable
              key={mode}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setAdaptiveMode(mode)}
            >
              <AppCard highlighted={selected} style={{ minHeight: minTouchTarget }}>
                <View style={styles.chipInner}>
                  <AppText variant="title" color={selected ? colors.brandPrimary : colors.textPrimary}>
                    {t(`onboarding.modes.${mode}.title`)}
                  </AppText>
                  {selected ? <Check size={20} color={colors.brandPrimary} /> : null}
                </View>
                <AppText variant="bodyMedium" color={colors.textSecondary} style={{ marginTop: spacing.xxs }}>
                  {t(`onboarding.modes.${mode}.desc`)}
                </AppText>
              </AppCard>
            </Pressable>
          );
        })}
      </View>

      <View style={{ gap: spacing.sm }}>
        <PrimaryButton
          label={t('onboarding.continueToRegister')}
          onPress={() => router.push('/(auth)/register')}
        />
        <SecondaryButton
          label={t('onboarding.alreadyHaveAccount')}
          onPress={() => router.push('/(auth)/login')}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoBadge: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  langRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  langChip: {
    flex: 1,
    minWidth: 140,
    borderWidth: 1,
  },
  chipInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bold: {
    fontWeight: '600',
  },
});
