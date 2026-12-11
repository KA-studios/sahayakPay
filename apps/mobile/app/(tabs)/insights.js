import { useState } from 'react';
import { useRouter } from 'expo-router';
import { CreditCard } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { extractApiErrorMessage } from '../../src/api/client';
import {
  useContributeGoalMutation,
  useCreateGoalMutation,
  useCreateObligationMutation,
  useIntelligenceOverviewQuery,
  useObligationsQuery,
  useSafeToSpendQuery,
  useSavingsGoalsQuery,
} from '../../src/api/hooks';
import { AppCard } from '../../src/components/ui/AppCard';
import { AppText, MoneyText } from '../../src/components/ui/AppText';
import { PrimaryButton, SecondaryButton } from '../../src/components/ui/Buttons';
import { FormField } from '../../src/components/ui/FormField';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { StatusBanner } from '../../src/components/ui/StatusBanner';
import { useTheme } from '../../src/theme/useTheme';
import { parseRupeesToPaiseString } from '../../src/utils/money';

export default function InsightsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const { data: sts } = useSafeToSpendQuery();
  const { data: overview } = useIntelligenceOverviewQuery();
  const { data: goals } = useSavingsGoalsQuery();
  const { data: obligations } = useObligationsQuery();

  const createGoal = useCreateGoalMutation();
  const contributeGoal = useContributeGoalMutation();
  const createObligation = useCreateObligationMutation();

  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [obTitle, setObTitle] = useState('');
  const [obAmount, setObAmount] = useState('');
  const [errorMsg, setErrorMsg] = useState(null);

  const stressLevel = sts?.stressLevel || 'LOW';
  const tone = stressLevel === 'HIGH' ? 'error' : stressLevel === 'MODERATE' ? 'warning' : 'success';

  const handleCreateGoal = async () => {
    setErrorMsg(null);
    const targetPaise = parseRupeesToPaiseString(goalTarget);
    if (!goalName.trim() || !targetPaise || BigInt(targetPaise) <= 0n) {
      setErrorMsg(t('wallet.invalidAmount'));
      return;
    }
    try {
      await createGoal.mutateAsync({ name: goalName.trim(), targetPaise });
      setGoalName('');
      setGoalTarget('');
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err));
    }
  };

  const handleAddObligation = async () => {
    setErrorMsg(null);
    const amountPaise = parseRupeesToPaiseString(obAmount);
    if (!obTitle.trim() || !amountPaise || BigInt(amountPaise) <= 0n) {
      setErrorMsg(t('wallet.invalidAmount'));
      return;
    }
    const nextDate = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
    try {
      await createObligation.mutateAsync({
        title: obTitle.trim(),
        amountPaise,
        cadence: 'MONTHLY',
        nextDueDate: nextDate,
        autoReserve: true,
      });
      setObTitle('');
      setObAmount('');
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err));
    }
  };

  return (
    <ScreenContainer>
      <AppText variant="headingLarge" style={{ marginBottom: spacing.xxs }}>
        {t('insights.title')}
      </AppText>
      <AppText variant="bodyLarge" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
        {t('insights.subtitle')}
      </AppText>

      <StatusBanner tone={tone} message={t('insights.stressLabel', { level: stressLevel })} style={{ marginBottom: spacing.md }} />
      {errorMsg ? <StatusBanner tone="error" message={errorMsg} style={{ marginBottom: spacing.md }} /> : null}

      <AppCard style={{ marginBottom: spacing.md }}>
        <AppText variant="bodyMedium" color={colors.textSecondary}>
          {t('home.safeToSpend')}
        </AppText>
        <MoneyText amountPaise={sts?.safeToSpendPaise || '0'} variant="displayMedium" color={colors.brandPrimary} />
        <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
          {t('home.safeToSpendExplain')}
        </AppText>
      </AppCard>

      <SecondaryButton
        label={t('insights.openCredit')}
        icon={<CreditCard size={18} color={colors.brandPrimary} />}
        onPress={() => router.push('/credit')}
        style={{ marginBottom: spacing.lg }}
      />

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('insights.goalsTitle')}
      </AppText>
      <AppCard style={{ marginBottom: spacing.lg }}>
        <FormField
          label={t('insights.goalName')}
          value={goalName}
          onChangeText={setGoalName}
          placeholder="Emergency Buffer"
          autoCapitalize="words"
        />
        <FormField
          label={t('insights.goalTarget')}
          value={goalTarget}
          onChangeText={setGoalTarget}
          placeholder="5000"
          keyboardType="decimal-pad"
        />
        <PrimaryButton label={t('insights.createGoal')} loading={createGoal.isPending} onPress={handleCreateGoal} />

        {goals?.length ? (
          <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
            {goals.map((g) => (
              <View key={g.id} style={[styles.row, { borderTopColor: colors.borderDefault, borderTopWidth: 1, paddingTop: spacing.xs }]}>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyLarge">{g.name}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {g.status}
                  </AppText>
                </View>
                <MoneyText amountPaise={g.currentPaise} variant="bodyLarge" />
                <SecondaryButton
                  label={t('insights.contribute')}
                  onPress={() => contributeGoal.mutate({ goalId: g.id, amountPaise: '10000' })}
                />
              </View>
            ))}
          </View>
        ) : null}
      </AppCard>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('insights.obligationsTitle')}
      </AppText>
      <AppCard style={{ marginBottom: spacing.lg }}>
        <FormField
          label={t('insights.obligationTitle')}
          value={obTitle}
          onChangeText={setObTitle}
          placeholder="Electricity Bill"
          autoCapitalize="words"
        />
        <FormField
          label={t('insights.obligationAmount')}
          value={obAmount}
          onChangeText={setObAmount}
          placeholder="1200"
          keyboardType="decimal-pad"
        />
        <PrimaryButton
          label={t('insights.addObligation')}
          loading={createObligation.isPending}
          onPress={handleAddObligation}
        />

        {obligations?.length ? (
          <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
            {obligations.map((ob) => (
              <View key={ob.id} style={[styles.row, { borderTopColor: colors.borderDefault, borderTopWidth: 1, paddingTop: spacing.xs }]}>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyLarge">{ob.title}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {ob.cadence} • {ob.nextDueDate}
                  </AppText>
                </View>
                <MoneyText amountPaise={ob.amountPaise} variant="title" />
              </View>
            ))}
          </View>
        ) : null}
      </AppCard>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('insights.recommendations')}
      </AppText>
      {overview?.recommendations?.length ? (
        <View style={{ gap: spacing.sm }}>
          {overview.recommendations.map((rec) => (
            <AppCard key={rec.id}>
              <AppText variant="title">{rec.title}</AppText>
              <AppText variant="bodyMedium" color={colors.textSecondary} style={{ marginTop: spacing.xxs }}>
                {rec.explanation}
              </AppText>
            </AppCard>
          ))}
        </View>
      ) : (
        <AppCard>
          <AppText variant="bodyMedium" color={colors.textSecondary}>
            {t('insights.noRecommendations')}
          </AppText>
        </AppCard>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
});
