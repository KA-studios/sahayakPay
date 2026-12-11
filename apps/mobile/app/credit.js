import { useState } from 'react';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { extractApiErrorMessage } from '../src/api/client';
import {
  useConsentsQuery,
  useCreditPassportQuery,
  useShareCreditPassportMutation,
  useSimulateAffordabilityMutation,
  useUpdateConsentMutation,
} from '../src/api/hooks';
import { AppCard } from '../src/components/ui/AppCard';
import { AppText, MoneyText } from '../src/components/ui/AppText';
import { PrimaryButton, SecondaryButton } from '../src/components/ui/Buttons';
import { FormField } from '../src/components/ui/FormField';
import { ScreenContainer } from '../src/components/ui/ScreenContainer';
import { StatusBanner } from '../src/components/ui/StatusBanner';
import { useTheme } from '../src/theme/useTheme';
import { parseRupeesToPaiseString } from '../src/utils/money';

export default function CreditPassportScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const { data: passport } = useCreditPassportQuery();
  const { data: consents } = useConsentsQuery();
  const updateConsent = useUpdateConsentMutation();
  const sharePassport = useShareCreditPassportMutation();
  const simulate = useSimulateAffordabilityMutation();

  const [shareResult, setShareResult] = useState(null);
  const [principalRupees, setPrincipalRupees] = useState('3000');
  const [rateBps, setRateBps] = useState('500');
  const [simResult, setSimResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  const shareConsentGranted = Boolean(
    consents?.find((c) => c.consent_type === 'CREDIT_PROFILE_SHARING')?.granted
  );

  const handleToggleConsent = async (granted) => {
    setErrorMsg(null);
    try {
      await updateConsent.mutateAsync({
        consentType: 'CREDIT_PROFILE_SHARING',
        granted,
        purpose: 'Generate consent-based Credit Passport sharing token',
      });
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err));
    }
  };

  const handleGenerateShare = async () => {
    setErrorMsg(null);
    try {
      const res = await sharePassport.mutateAsync();
      setShareResult(res);
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err));
    }
  };

  const handleSimulate = async () => {
    setErrorMsg(null);
    const principalPaise = parseRupeesToPaiseString(principalRupees);
    const bps = Number(rateBps);
    if (!principalPaise || BigInt(principalPaise) <= 0n || !Number.isInteger(bps) || bps < 100 || bps > 5000) {
      setErrorMsg(t('wallet.invalidAmount'));
      return;
    }
    try {
      const res = await simulate.mutateAsync({
        principalPaise,
        repaymentRateBps: bps,
        annualInterestRatePercent: 12,
        avgDailyNetPaise: passport?.metrics?.avgDailyNetPaise || '142000',
      });
      setSimResult(res);
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err));
    }
  };

  return (
    <ScreenContainer maxWidth={720}>
      <View style={{ marginBottom: spacing.md, alignSelf: 'flex-start' }}>
        <SecondaryButton
          label={t('nav.home')}
          icon={<ArrowLeft size={18} color={colors.textPrimary} />}
          onPress={() => router.back()}
        />
      </View>

      <AppText variant="headingLarge" style={{ marginBottom: spacing.xxs }}>
        {t('credit.title')}
      </AppText>
      <AppText variant="bodyLarge" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
        {t('credit.subtitle')}
      </AppText>

      <StatusBanner tone="info" message={t('credit.indicativeNotice')} style={{ marginBottom: spacing.md }} />
      {errorMsg ? <StatusBanner tone="error" message={errorMsg} style={{ marginBottom: spacing.md }} /> : null}

      <AppCard style={{ marginBottom: spacing.lg }}>
        <View style={styles.metricsGrid}>
          <View style={styles.cell}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('credit.resilienceScore')}
            </AppText>
            <AppText variant="displayMedium" color={colors.brandPrimary}>
              {passport?.resilienceScore ?? 0}/100
            </AppText>
          </View>
          <View style={styles.cell}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('credit.consistencyTier')}
            </AppText>
            <AppText variant="headingSmall">{passport?.consistencyTier || 'BUILDING'}</AppText>
          </View>
          <View style={styles.cell}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('credit.activeDays')}
            </AppText>
            <AppText variant="title">{passport?.metrics?.activeDays90d ?? 0}</AppText>
          </View>
          <View style={styles.cell}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('credit.avgDailyNet')}
            </AppText>
            <MoneyText amountPaise={passport?.metrics?.avgDailyNetPaise || '0'} variant="title" />
          </View>
        </View>
      </AppCard>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('credit.shareTitle')}
      </AppText>
      <AppCard style={{ marginBottom: spacing.lg }}>
        <View style={[styles.switchRow, { marginBottom: spacing.md }]}>
          <AppText variant="bodyMedium" style={{ flex: 1 }}>
            {t('credit.consentLabel')}
          </AppText>
          <Switch value={shareConsentGranted} onValueChange={handleToggleConsent} />
        </View>

        <PrimaryButton
          label={t('credit.generateShare')}
          disabled={!shareConsentGranted}
          loading={sharePassport.isPending}
          onPress={handleGenerateShare}
        />

        {shareResult ? (
          <StatusBanner
            tone="success"
            message={`Share token ready (expires ${new Date(shareResult.expiresAt).toLocaleDateString()}): ${shareResult.shareToken.slice(0, 14)}...`}
            style={{ marginTop: spacing.md }}
          />
        ) : null}
      </AppCard>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('credit.simulatorTitle')}
      </AppText>
      <AppCard>
        <FormField
          testID="credit-principal-input"
          label={t('credit.principalLabel')}
          value={principalRupees}
          onChangeText={setPrincipalRupees}
          keyboardType="decimal-pad"
        />
        <FormField
          label={t('credit.rateLabel')}
          value={rateBps}
          onChangeText={setRateBps}
          keyboardType="number-pad"
        />

        <PrimaryButton
          testID="credit-simulate-button"
          label={t('credit.simulateAction')}
          loading={simulate.isPending}
          onPress={handleSimulate}
        />

        {simResult ? (
          <View style={{ marginTop: spacing.md, gap: spacing.xs }}>
            <StatusBanner tone="info" message={t('credit.zeroIncomeProtection')} />
            <View style={styles.row}>
              <AppText variant="bodyMedium">Est. daily deduction:</AppText>
              <MoneyText amountPaise={simResult.estimatedDailyDeductionPaise} variant="title" />
            </View>
            <View style={styles.row}>
              <AppText variant="bodyMedium">Est. total interest (90d @ {simResult.annualInterestRatePercent}%):</AppText>
              <MoneyText amountPaise={simResult.estimatedTotalInterestPaise} variant="title" />
            </View>
            <View style={styles.row}>
              <AppText variant="bodyMedium">Est. total repayment:</AppText>
              <MoneyText amountPaise={simResult.estimatedTotalRepaymentPaise} variant="title" color={colors.brandPrimary} />
            </View>
          </View>
        ) : null}
      </AppCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  cell: {
    minWidth: 130,
    flex: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
