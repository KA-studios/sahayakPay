import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { loginSchema } from '@sahayakpay/validation';
import { extractApiErrorMessage } from '../../src/api/client';
import { useLoginMutation } from '../../src/api/hooks';
import { AppCard } from '../../src/components/ui/AppCard';
import { AppText } from '../../src/components/ui/AppText';
import { PrimaryButton, SecondaryButton } from '../../src/components/ui/Buttons';
import { FormField } from '../../src/components/ui/FormField';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { StatusBanner } from '../../src/components/ui/StatusBanner';
import { useTheme } from '../../src/theme/useTheme';

export default function LoginScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const loginMutation = useLoginMutation();
  const [serverError, setServerError] = useState(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setServerError(null);
    try {
      await loginMutation.mutateAsync(values);
      router.replace('/(tabs)');
    } catch (err) {
      setServerError(extractApiErrorMessage(err));
    }
  };

  return (
    <ScreenContainer maxWidth={480}>
      <AppText variant="headingLarge" style={{ marginBottom: spacing.xs }}>
        {t('auth.loginTitle')}
      </AppText>
      <AppText variant="bodyLarge" color={colors.textSecondary} style={{ marginBottom: spacing.lg }}>
        {t('auth.loginSubtitle')}
      </AppText>

      <AppCard>
        {serverError ? (
          <StatusBanner tone="error" message={serverError} style={{ marginBottom: spacing.md }} />
        ) : null}

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <FormField
              testID="login-email"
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
              testID="login-password"
              label={t('auth.password')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              placeholder="••••••••••••"
              secureTextEntry
              autoComplete="password"
              error={errors.password?.message}
            />
          )}
        />

        <PrimaryButton
          testID="login-submit"
          label={t('auth.signIn')}
          loading={loginMutation.isPending}
          onPress={handleSubmit(onSubmit)}
        />
      </AppCard>

      <View style={[styles.footerActions, { gap: spacing.sm, marginTop: spacing.lg }]}>
        <SecondaryButton
          label={t('auth.noAccount')}
          onPress={() => router.push('/(auth)/register')}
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
