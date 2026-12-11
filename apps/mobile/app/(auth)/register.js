import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { registerSchema } from '@sahayakpay/validation';
import { extractApiErrorMessage } from '../../src/api/client';
import { useRegisterMutation } from '../../src/api/hooks';
import { AppCard } from '../../src/components/ui/AppCard';
import { AppText } from '../../src/components/ui/AppText';
import { PrimaryButton, SecondaryButton } from '../../src/components/ui/Buttons';
import { FormField } from '../../src/components/ui/FormField';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { StatusBanner } from '../../src/components/ui/StatusBanner';
import { useAppStore } from '../../src/store/useAppStore';
import { useTheme } from '../../src/theme/useTheme';

export default function RegisterScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const preferredLanguage = useAppStore((s) => s.preferredLanguage);
  const adaptiveMode = useAppStore((s) => s.adaptiveMode);
  const registerMutation = useRegisterMutation();
  const [serverError, setServerError] = useState(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      preferredLanguage,
      adaptiveMode,
    },
  });

  const onSubmit = async (values) => {
    setServerError(null);
    try {
      await registerMutation.mutateAsync({
        ...values,
        preferredLanguage,
        adaptiveMode,
      });
      router.replace('/(tabs)');
    } catch (err) {
      setServerError(extractApiErrorMessage(err));
    }
  };

  return (
    <ScreenContainer maxWidth={480}>
      <AppText variant="headingLarge" style={{ marginBottom: spacing.xs }}>
        {t('auth.registerTitle')}
      </AppText>
      <AppText variant="bodyLarge" color={colors.textSecondary} style={{ marginBottom: spacing.lg }}>
        {t('auth.registerSubtitle')}
      </AppText>

      <AppCard>
        {serverError ? (
          <StatusBanner tone="error" message={serverError} style={{ marginBottom: spacing.md }} />
        ) : null}

        <Controller
          control={control}
          name="fullName"
          render={({ field: { onChange, onBlur, value } }) => (
            <FormField
              testID="register-fullname"
              label={t('auth.fullName')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              placeholder="Ramesh Kumar"
              autoCapitalize="words"
              error={errors.fullName?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <FormField
              testID="register-email"
              label={t('auth.email')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              placeholder="ramesh@example.com"
              keyboardType="email-address"
              autoComplete="email"
              error={errors.email?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <FormField
              testID="register-password"
              label={t('auth.password')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              placeholder="••••••••••••"
              secureTextEntry
              error={errors.password?.message}
            />
          )}
        />

        <PrimaryButton
          testID="register-submit"
          label={t('auth.createAccount')}
          loading={registerMutation.isPending}
          onPress={handleSubmit(onSubmit)}
        />
      </AppCard>

      <View style={[styles.footerActions, { gap: spacing.sm, marginTop: spacing.lg }]}>
        <SecondaryButton
          label={t('auth.haveAccount')}
          onPress={() => router.push('/(auth)/login')}
        />
        <SecondaryButton
          label={t('auth.changeLanguageOrMode')}
          onPress={() => router.push('/(auth)/welcome')}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  footerActions: {
    width: '100%',
  },
});
