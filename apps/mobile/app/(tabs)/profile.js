import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ADAPTIVE_MODES, SUPPORTED_LANGUAGES } from '@sahayakpay/contracts';
import {
  useConsentsQuery,
  useLogoutMutation,
  useMarkNotificationReadMutation,
  useMeQuery,
  useNotificationsQuery,
  useUpdateConsentMutation,
  useUpdateProfileMutation,
} from '../../src/api/hooks';
import { clearQuickUnlockPin, hasQuickUnlockPin, setQuickUnlockPin } from '../../src/auth/quickUnlock';
import { AppCard } from '../../src/components/ui/AppCard';
import { AppText } from '../../src/components/ui/AppText';
import { PrimaryButton, SecondaryButton } from '../../src/components/ui/Buttons';
import { FormField } from '../../src/components/ui/FormField';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { StatusBanner } from '../../src/components/ui/StatusBanner';
import { useAppStore } from '../../src/store/useAppStore';
import { useTheme } from '../../src/theme/useTheme';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, radii, spacing, minTouchTarget } = useTheme();
  const preferredLanguage = useAppStore((s) => s.preferredLanguage);
  const adaptiveMode = useAppStore((s) => s.adaptiveMode);
  const colorScheme = useAppStore((s) => s.colorScheme);
  const setPreferredLanguage = useAppStore((s) => s.setPreferredLanguage);
  const setAdaptiveMode = useAppStore((s) => s.setAdaptiveMode);
  const setColorScheme = useAppStore((s) => s.setColorScheme);
  const { data: me } = useMeQuery();
  const { data: consents } = useConsentsQuery();
  const { data: notifications } = useNotificationsQuery();
  const markRead = useMarkNotificationReadMutation();
  const updateProfile = useUpdateProfileMutation();
  const updateConsent = useUpdateConsentMutation();
  const logout = useLogoutMutation();

  const [pinInput, setPinInput] = useState('');
  const [pinConfigured, setPinConfigured] = useState(false);
  const [pinFeedback, setPinFeedback] = useState(null);

  useEffect(() => {
    hasQuickUnlockPin().then(setPinConfigured).catch(() => {});
  }, []);

  const handleSavePin = async () => {
    setPinFeedback(null);
    try {
      await setQuickUnlockPin(pinInput.trim());
      setPinInput('');
      setPinConfigured(true);
      setPinFeedback({ tone: 'success', message: t('profile.pinSaved') });
    } catch {
      setPinFeedback({ tone: 'error', message: t('profile.pinInvalid') });
    }
  };

  const handleClearPin = async () => {
    setPinFeedback(null);
    await clearQuickUnlockPin();
    setPinConfigured(false);
    setPinFeedback({ tone: 'info', message: t('profile.pinCleared') });
  };

  const CONSENT_TYPES = [
    'FINANCIAL_DATA_ACCESS',
    'AI_PROCESSING',
    'TRUSTED_CONTACT_SHARING',
    'CREDIT_PROFILE_SHARING',
  ];

  const handleLanguageChange = (lang) => {
    setPreferredLanguage(lang);
    updateProfile.mutate({ preferredLanguage: lang });
  };

  const handleModeChange = (mode) => {
    setAdaptiveMode(mode);
    updateProfile.mutate({ adaptiveMode: mode });
  };

  const handleSignOut = async () => {
    await logout.mutateAsync();
    router.replace('/(auth)/welcome');
  };

  return (
    <ScreenContainer>
      <AppText variant="headingLarge" style={{ marginBottom: spacing.lg }}>
        {t('profile.title')}
      </AppText>

      <AppCard style={{ marginBottom: spacing.md }}>
        <AppText variant="title" style={{ marginBottom: spacing.xxs }}>
          {t('profile.accountInfo')}
        </AppText>
        <AppText variant="bodyLarge">{me?.fullName || 'SahayakPay User'}</AppText>
        <AppText variant="bodyMedium" color={colors.textSecondary}>
          {me?.email || ''}
        </AppText>
      </AppCard>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('profile.language')}
      </AppText>
      <View style={[styles.chipRow, { gap: spacing.sm, marginBottom: spacing.md }]}>
        {[
          { code: SUPPORTED_LANGUAGES.EN_IN, label: 'English' },
          { code: SUPPORTED_LANGUAGES.HI_IN, label: 'हिन्दी' },
        ].map((item) => {
          const active = preferredLanguage === item.code;
          return (
            <Pressable
              key={item.code}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              onPress={() => handleLanguageChange(item.code)}
              style={[
                styles.chip,
                {
                  minHeight: minTouchTarget,
                  borderRadius: radii.button,
                  borderColor: active ? colors.brandPrimary : colors.borderDefault,
                  backgroundColor: active ? colors.brandSecondary : colors.surfaceDefault,
                },
              ]}
            >
              <AppText variant="button" color={active ? colors.brandPrimary : colors.textPrimary}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('profile.adaptiveMode')}
      </AppText>
      <View style={[styles.chipRow, { gap: spacing.sm, marginBottom: spacing.md }]}>
        {Object.values(ADAPTIVE_MODES).map((mode) => {
          const active = adaptiveMode === mode;
          return (
            <Pressable
              key={mode}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              onPress={() => handleModeChange(mode)}
              style={[
                styles.chip,
                {
                  minHeight: minTouchTarget,
                  borderRadius: radii.button,
                  borderColor: active ? colors.brandPrimary : colors.borderDefault,
                  backgroundColor: active ? colors.brandSecondary : colors.surfaceDefault,
                },
              ]}
            >
              <AppText variant="bodyMedium" color={active ? colors.brandPrimary : colors.textPrimary}>
                {t(`onboarding.modes.${mode}.title`)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('profile.appearance')}
      </AppText>
      <View style={[styles.chipRow, { gap: spacing.sm, marginBottom: spacing.xl }]}>
        {[
          { code: 'light', label: t('profile.light') },
          { code: 'dark', label: t('profile.dark') },
        ].map((item) => {
          const active = colorScheme === item.code;
          return (
            <Pressable
              key={item.code}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              onPress={() => setColorScheme(item.code)}
              style={[
                styles.chip,
                {
                  minHeight: minTouchTarget,
                  borderRadius: radii.button,
                  borderColor: active ? colors.brandPrimary : colors.borderDefault,
                  backgroundColor: active ? colors.brandSecondary : colors.surfaceDefault,
                },
              ]}
            >
              <AppText variant="button" color={active ? colors.brandPrimary : colors.textPrimary}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('profile.consents')}
      </AppText>
      <AppCard style={{ marginBottom: spacing.xl }}>
        <View style={{ gap: spacing.sm }}>
          {CONSENT_TYPES.map((consentType) => {
            const granted = Boolean(consents?.find((c) => c.consent_type === consentType)?.granted);
            return (
              <View key={consentType} style={styles.consentRow}>
                <AppText variant="bodyMedium" style={{ flex: 1 }}>
                  {consentType}
                </AppText>
                <Switch
                  value={granted}
                  onValueChange={(nextVal) => updateConsent.mutate({ consentType, granted: nextVal })}
                />
              </View>
            );
          })}
        </View>
      </AppCard>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('profile.notificationsTitle')}
      </AppText>
      <AppCard style={{ marginBottom: spacing.xl }}>
        {!notifications || notifications.length === 0 ? (
          <AppText variant="bodyMedium" color={colors.textSecondary}>
            {t('profile.noNotifications')}
          </AppText>
        ) : (
          <View style={{ gap: spacing.sm }}>
            {notifications.slice(0, 5).map((n) => (
              <View key={n.id} style={[styles.consentRow, { borderBottomColor: colors.borderDefault, borderBottomWidth: 1, paddingBottom: spacing.xs }]}>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyMedium">{n.title}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {n.body} • {n.status}
                  </AppText>
                </View>
                {n.status !== 'READ' ? (
                  <SecondaryButton
                    label={t('profile.markRead')}
                    onPress={() => markRead.mutate(n.id)}
                  />
                ) : null}
              </View>
            ))}
          </View>
        )}
      </AppCard>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('profile.quickUnlockTitle')}
      </AppText>
      <AppCard style={{ marginBottom: spacing.xl }}>
        <AppText variant="bodyMedium" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
          {pinConfigured ? t('profile.quickUnlockActive') : t('profile.quickUnlockInactive')}
        </AppText>
        {pinFeedback ? (
          <View style={{ marginBottom: spacing.sm }}>
            <StatusBanner tone={pinFeedback.tone} message={pinFeedback.message} />
          </View>
        ) : null}
        <FormField
          testID="profile-pin-input"
          label={t('profile.quickUnlockTitle')}
          value={pinInput}
          onChangeText={setPinInput}
          placeholder={t('profile.pinPlaceholder')}
          keyboardType="number-pad"
          secureTextEntry
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <PrimaryButton
            testID="profile-save-pin"
            label={t('profile.savePin')}
            onPress={handleSavePin}
            style={{ flex: 1 }}
          />
          {pinConfigured ? (
            <SecondaryButton
              testID="profile-clear-pin"
              label={t('profile.clearPin')}
              onPress={handleClearPin}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      </AppCard>

      <SecondaryButton
        testID="sign-out-button"
        label={t('profile.signOut')}
        destructive
        onPress={handleSignOut}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    borderWidth: 1,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
});
