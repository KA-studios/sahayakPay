import { useRouter } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, CreditCard, Mic, Receipt, ShieldCheck } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ADAPTIVE_MODES, TRANSACTION_TYPES } from '@sahayakpay/contracts';
import { useMeQuery, useSafeToSpendQuery, useTransactionsQuery } from '../../src/api/hooks';
import { AppCard } from '../../src/components/ui/AppCard';
import { AppText, MoneyText } from '../../src/components/ui/AppText';
import { PrimaryButton, SecondaryButton } from '../../src/components/ui/Buttons';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { StatusBanner } from '../../src/components/ui/StatusBanner';
import { useAppStore } from '../../src/store/useAppStore';
import { useTheme } from '../../src/theme/useTheme';
import { formatPaiseInr } from '../../src/utils/money';

export default function HomeDashboardScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, radii, spacing, isSenior } = useTheme();
  const adaptiveMode = useAppStore((s) => s.adaptiveMode);
  const storeUser = useAppStore((s) => s.user);
  const { data: me } = useMeQuery();
  const { data: sts, isLoading: stsLoading, error: stsError } = useSafeToSpendQuery();
  const { data: transactions } = useTransactionsQuery(5);

  const displayName = me?.fullName || storeUser?.fullName || 'Sahayak';
  const shortfallPaise = sts?.shortfallPaise || '0';
  const hasShortfall = BigInt(shortfallPaise) > 0n;

  return (
    <ScreenContainer>
      <View style={[styles.header, { marginBottom: spacing.md }]}>
        <View style={{ flex: 1 }}>
          <AppText variant="headingMedium" testID="home-greeting">
            {t('home.greeting', { name: displayName })}
          </AppText>
        </View>
        <View
          style={[
            styles.modeBadge,
            {
              backgroundColor: colors.brandSecondary,
              borderRadius: radii.smallControl,
              paddingHorizontal: spacing.sm,
              paddingVertical: spacing.xxs,
            },
          ]}
        >
          <AppText variant="caption" color={colors.brandPrimary} style={styles.modeBadgeText}>
            {t(`onboarding.modes.${adaptiveMode}.title`)}
          </AppText>
        </View>
      </View>

      {stsError ? (
        <StatusBanner tone="warning" message={t('home.safeToSpendExplain')} style={{ marginBottom: spacing.md }} />
      ) : null}

      <AppCard style={{ marginBottom: spacing.lg }}>
        <AppText variant="bodyMedium" color={colors.textSecondary}>
          {t('home.safeToSpend')}
        </AppText>
        <MoneyText
          testID="safe-to-spend-amount"
          amountPaise={stsLoading ? '0' : sts?.safeToSpendPaise || '0'}
          variant="displayLarge"
          color={colors.brandPrimary}
          style={{ marginVertical: spacing.xs }}
        />
        <AppText variant="bodyMedium" color={colors.textSecondary}>
          {t('home.safeToSpendExplain')}
        </AppText>

        {hasShortfall ? (
          <StatusBanner
            tone="warning"
            message={t('home.shortfallWarning', { amount: formatPaiseInr(shortfallPaise) })}
            style={{ marginTop: spacing.sm }}
          />
        ) : null}

        <View style={[styles.metricsRow, { marginTop: spacing.md, borderTopColor: colors.borderDefault, paddingTop: spacing.sm }]}>
          <View style={styles.metricCell}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('home.liquidBalance')}
            </AppText>
            <MoneyText amountPaise={sts?.liquidBalancePaise || '0'} variant="title" />
          </View>
          <View style={styles.metricCell}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('home.upcomingBills')}
            </AppText>
            <MoneyText amountPaise={sts?.upcomingObligationsPaise || '0'} variant="title" />
          </View>
          {!isSenior ? (
            <View style={styles.metricCell}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('home.protectedVaults')}
              </AppText>
              <MoneyText amountPaise={sts?.protectedReservesPaise || '0'} variant="title" />
            </View>
          ) : null}
        </View>
      </AppCard>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.sm }}>
        {t('home.quickActions')}
      </AppText>

      <View style={[styles.actionsGrid, { gap: spacing.sm, marginBottom: spacing.lg }]}>
        <PrimaryButton
          label={t('home.speakSahayak')}
          icon={<Mic size={18} color="#FFFFFF" />}
          onPress={() => router.push('/voice')}
          style={styles.actionBtn}
        />
        {isSenior ? (
          <SecondaryButton
            label={t('home.seniorHelp')}
            icon={<ShieldCheck size={18} color={colors.brandPrimary} />}
            onPress={() => router.push('/(tabs)/shield')}
            style={styles.actionBtn}
          />
        ) : (
          <>
            <SecondaryButton
              label={t('home.recordIncome')}
              icon={<ArrowDownLeft size={18} color={colors.semanticSuccess} />}
              onPress={() => router.push('/(tabs)/wallet')}
              style={styles.actionBtn}
            />
            <SecondaryButton
              label={t('home.recordExpense')}
              icon={<ArrowUpRight size={18} color={colors.semanticError} />}
              onPress={() => router.push('/(tabs)/wallet')}
              style={styles.actionBtn}
            />
            {adaptiveMode === ADAPTIVE_MODES.MERCHANT ? (
              <SecondaryButton
                label={t('home.shopLedger')}
                icon={<Receipt size={18} color={colors.brandPrimary} />}
                onPress={() => router.push('/(tabs)/wallet')}
                style={styles.actionBtn}
              />
            ) : null}
            <SecondaryButton
              label={t('home.creditLink')}
              icon={<CreditCard size={18} color={colors.brandPrimary} />}
              onPress={() => router.push('/credit')}
              style={styles.actionBtn}
            />
          </>
        )}
      </View>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.sm }}>
        {t('home.recentActivity')}
      </AppText>

      <AppCard>
        {!transactions || transactions.length === 0 ? (
          <AppText variant="bodyMedium" color={colors.textSecondary}>
            {t('home.noActivity')}
          </AppText>
        ) : (
          <View style={{ gap: spacing.sm }}>
            {transactions.map((tx) => {
              const isIncome = tx.type === TRANSACTION_TYPES.INCOME || tx.type === TRANSACTION_TYPES.REFUND;
              const signedPaise = isIncome ? tx.amountPaise : `-${tx.amountPaise}`;
              return (
                <View
                  key={tx.id}
                  style={[styles.txRow, { borderBottomColor: colors.borderDefault, paddingBottom: spacing.xs }]}
                >
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyLarge">{tx.merchantName || tx.note || tx.type}</AppText>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {tx.type} • {tx.status}
                    </AppText>
                  </View>
                  <MoneyText
                    amountPaise={signedPaise}
                    showPlus
                    variant="title"
                    color={isIncome ? colors.semanticSuccess : colors.textPrimary}
                  />
                </View>
              );
            })}
          </View>
        )}
      </AppCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modeBadge: {
    alignSelf: 'flex-start',
  },
  modeBadgeText: {
    fontWeight: '600',
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    gap: 16,
  },
  metricCell: {
    minWidth: 120,
    flex: 1,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  actionBtn: {
    minWidth: 160,
    flexGrow: 1,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
});
