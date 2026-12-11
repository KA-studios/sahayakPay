import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ADAPTIVE_MODES, TRANSACTION_TYPES } from '@sahayakpay/contracts';
import { extractApiErrorMessage } from '../../src/api/client';
import {
  useAutoSplitMutation,
  useCreateEnvelopeMutation,
  useCreateTransactionMutation,
  useReverseTransactionMutation,
  useSavingsEnvelopesQuery,
  useSyncOfflineDraftsMutation,
  useTransactionsQuery,
  useWalletQuery,
} from '../../src/api/hooks';
import { loadOfflineDrafts, saveOfflineDraft } from '../../src/storage/offlineDrafts';
import { AppCard } from '../../src/components/ui/AppCard';
import { AppText, MoneyText } from '../../src/components/ui/AppText';
import { PrimaryButton, SecondaryButton } from '../../src/components/ui/Buttons';
import { FormField } from '../../src/components/ui/FormField';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { StatusBanner } from '../../src/components/ui/StatusBanner';
import { useAppStore } from '../../src/store/useAppStore';
import { useTheme } from '../../src/theme/useTheme';
import { generateIdempotencyKey, parseRupeesToPaiseString } from '../../src/utils/money';

export default function WalletScreen() {
  const { t } = useTranslation();
  const { colors, radii, spacing, minTouchTarget } = useTheme();
  const adaptiveMode = useAppStore((s) => s.adaptiveMode);

  const { data: wallet } = useWalletQuery();
  const { data: transactions } = useTransactionsQuery(25);
  const { data: envelopes } = useSavingsEnvelopesQuery();

  const createTx = useCreateTransactionMutation();
  const reverseTx = useReverseTransactionMutation();
  const createEnvelope = useCreateEnvelopeMutation();
  const autoSplit = useAutoSplitMutation();
  const syncDrafts = useSyncOfflineDraftsMutation();

  const [amountInput, setAmountInput] = useState('');
  const [merchantInput, setMerchantInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [splitInput, setSplitInput] = useState('');
  const [shopOnly, setShopOnly] = useState(adaptiveMode === ADAPTIVE_MODES.MERCHANT);
  const [offlineDrafts, setOfflineDrafts] = useState([]);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    loadOfflineDrafts().then(setOfflineDrafts).catch(() => {});
  }, []);

  const handleSaveOfflineDraft = async () => {
    setFeedback(null);
    const amountPaise = parseRupeesToPaiseString(amountInput);
    if (!amountPaise || BigInt(amountPaise) <= 0n) {
      setFeedback({ tone: 'error', message: t('wallet.invalidAmount') });
      return;
    }
    try {
      await saveOfflineDraft({
        type: TRANSACTION_TYPES.EXPENSE,
        amountPaise,
        merchantName: merchantInput.trim() || undefined,
        note: noteInput.trim() || undefined,
      });
      setAmountInput('');
      setMerchantInput('');
      setNoteInput('');
      setOfflineDrafts(await loadOfflineDrafts());
      setFeedback({ tone: 'info', message: t('wallet.draftSaved') });
    } catch (err) {
      setFeedback({ tone: 'error', message: err?.message || t('wallet.invalidAmount') });
    }
  };

  const handleSyncDrafts = async () => {
    setFeedback(null);
    try {
      const result = await syncDrafts.mutateAsync();
      setOfflineDrafts(await loadOfflineDrafts());
      if (result.syncedIds.length > 0) {
        setFeedback({ tone: 'success', message: t('wallet.syncedDrafts', { count: result.syncedIds.length }) });
      } else if (result.failed.length > 0) {
        setFeedback({ tone: 'error', message: result.failed[0].error });
      }
    } catch (err) {
      setFeedback({ tone: 'error', message: extractApiErrorMessage(err) });
    }
  };

  const handleRecord = async (type) => {
    setFeedback(null);
    const amountPaise = parseRupeesToPaiseString(amountInput);
    if (!amountPaise || BigInt(amountPaise) <= 0n) {
      setFeedback({ tone: 'error', message: t('wallet.invalidAmount') });
      return;
    }

    try {
      await createTx.mutateAsync({
        idempotencyKey: generateIdempotencyKey('wallet'),
        type,
        amountPaise,
        currency: 'INR',
        ...(merchantInput.trim() ? { merchantName: merchantInput.trim() } : {}),
        ...(noteInput.trim() ? { note: noteInput.trim() } : {}),
      });
      setAmountInput('');
      setMerchantInput('');
      setNoteInput('');
      setFeedback({ tone: 'success', message: t('wallet.recordedSuccess') });
    } catch (err) {
      setFeedback({ tone: 'error', message: extractApiErrorMessage(err) });
    }
  };

  const handleReverse = async (transactionId) => {
    setFeedback(null);
    try {
      await reverseTx.mutateAsync({
        transactionId,
        reason: 'User requested reversal from Wallet',
      });
      setFeedback({ tone: 'success', message: t('wallet.reversedSuccess') });
    } catch (err) {
      setFeedback({ tone: 'error', message: extractApiErrorMessage(err) });
    }
  };

  const handleSetupDefaultVaults = async () => {
    setFeedback(null);
    try {
      await createEnvelope.mutateAsync({ name: 'Shop Stock', envelopeType: 'STOCK', allocationBps: 6000, isProtected: false });
      await createEnvelope.mutateAsync({ name: 'Upcoming Bills', envelopeType: 'BILLS', allocationBps: 2500, isProtected: false });
      await createEnvelope.mutateAsync({ name: 'Emergency Reserve', envelopeType: 'EMERGENCY', allocationBps: 1500, isProtected: true });
    } catch (err) {
      setFeedback({ tone: 'error', message: extractApiErrorMessage(err) });
    }
  };

  const handleAutoSplit = async () => {
    setFeedback(null);
    const amountPaise = parseRupeesToPaiseString(splitInput);
    if (!amountPaise || BigInt(amountPaise) <= 0n) {
      setFeedback({ tone: 'error', message: t('wallet.invalidAmount') });
      return;
    }
    try {
      await autoSplit.mutateAsync(amountPaise);
      setSplitInput('');
      setFeedback({ tone: 'success', message: t('wallet.autoSplitSuccess') });
    } catch (err) {
      setFeedback({ tone: 'error', message: extractApiErrorMessage(err) });
    }
  };

  const filteredTx = (transactions || []).filter((tx) => {
    if (!shopOnly) return true;
    return Boolean(tx.merchantName) || tx.type === TRANSACTION_TYPES.INCOME || tx.type === TRANSACTION_TYPES.EXPENSE;
  });

  return (
    <ScreenContainer>
      <AppText variant="headingLarge" style={{ marginBottom: spacing.xxs }}>
        {t('wallet.title')}
      </AppText>
      <AppText variant="bodyLarge" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
        {t('wallet.subtitle')}
      </AppText>

      {feedback ? (
        <StatusBanner tone={feedback.tone} message={feedback.message} style={{ marginBottom: spacing.md }} />
      ) : null}

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('wallet.accounts')}
      </AppText>
      <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
        {wallet?.accounts?.length ? (
          wallet.accounts.map((acc) => (
            <AppCard key={acc.id}>
              <View style={styles.row}>
                <View>
                  <AppText variant="title">{acc.displayName}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {acc.accountType}
                  </AppText>
                </View>
                <MoneyText amountPaise={acc.balancePaise || '0'} variant="headingSmall" color={colors.brandPrimary} />
              </View>
            </AppCard>
          ))
        ) : (
          <AppCard>
            <MoneyText amountPaise={wallet?.totalBalancePaise || '0'} variant="displayMedium" color={colors.brandPrimary} />
          </AppCard>
        )}
      </View>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('wallet.recordTitle')}
      </AppText>
      <AppCard style={{ marginBottom: spacing.lg }}>
        <FormField
          testID="wallet-amount-input"
          label={t('wallet.amountLabel')}
          value={amountInput}
          onChangeText={setAmountInput}
          placeholder="500.00"
          keyboardType="decimal-pad"
        />
        <FormField
          testID="wallet-merchant-input"
          label={t('wallet.merchantLabel')}
          value={merchantInput}
          onChangeText={setMerchantInput}
          placeholder="Kirana Counter"
          autoCapitalize="words"
        />
        <FormField
          label={t('wallet.noteLabel')}
          value={noteInput}
          onChangeText={setNoteInput}
          placeholder="Daily stock / Tea"
          autoCapitalize="sentences"
        />
        <View style={[styles.btnRow, { gap: spacing.sm }]}>
          <PrimaryButton
            testID="wallet-record-income"
            label={t('wallet.submitIncome')}
            loading={createTx.isPending}
            onPress={() => handleRecord(TRANSACTION_TYPES.INCOME)}
            style={styles.flexBtn}
          />
          <SecondaryButton
            testID="wallet-record-expense"
            label={t('wallet.submitExpense')}
            disabled={createTx.isPending}
            onPress={() => handleRecord(TRANSACTION_TYPES.EXPENSE)}
            style={styles.flexBtn}
          />
        </View>
        <SecondaryButton
          testID="wallet-save-offline-draft"
          label={t('wallet.saveOfflineDraft')}
          disabled={createTx.isPending}
          onPress={handleSaveOfflineDraft}
          style={{ marginTop: spacing.sm }}
        />
      </AppCard>

      {offlineDrafts.length > 0 ? (
        <View style={{ marginBottom: spacing.lg }}>
          <View style={[styles.row, { marginBottom: spacing.xs }]}>
            <AppText variant="headingSmall">{t('wallet.offlineDraftsTitle')}</AppText>
            <SecondaryButton
              testID="wallet-sync-drafts"
              label={t('wallet.syncDrafts')}
              loading={syncDrafts.isPending}
              onPress={handleSyncDrafts}
            />
          </View>
          <AppCard>
            <View style={{ gap: spacing.sm }}>
              {offlineDrafts.map((draft) => (
                <View key={draft.id} style={[styles.row, { borderBottomColor: colors.borderDefault, borderBottomWidth: 1, paddingBottom: spacing.xs }]}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyLarge">{draft.merchantName || draft.note || draft.type}</AppText>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {t('wallet.pendingDraftBadge')}
                    </AppText>
                  </View>
                  <MoneyText amountPaise={draft.amountPaise} variant="title" />
                </View>
              ))}
            </View>
          </AppCard>
        </View>
      ) : null}

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('wallet.vaultsTitle')}
      </AppText>
      <AppCard style={{ marginBottom: spacing.lg }}>
        {!envelopes || envelopes.length === 0 ? (
          <PrimaryButton
            label={t('wallet.createDefaultVaults')}
            loading={createEnvelope.isPending}
            onPress={handleSetupDefaultVaults}
          />
        ) : (
          <View style={{ gap: spacing.sm }}>
            {envelopes.map((env) => (
              <View key={env.id} style={[styles.row, { borderBottomColor: colors.borderDefault, borderBottomWidth: 1, paddingBottom: spacing.xs }]}>
                <View>
                  <AppText variant="bodyLarge">{env.name}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {(env.allocationBps / 100).toFixed(0)}% {env.isProtected ? '• Protected' : ''}
                  </AppText>
                </View>
                <MoneyText amountPaise={env.balancePaise} variant="title" />
              </View>
            ))}
            <FormField
              label={t('wallet.autoSplitLabel')}
              value={splitInput}
              onChangeText={setSplitInput}
              placeholder="1000.00"
              keyboardType="decimal-pad"
            />
            <PrimaryButton
              label={t('wallet.autoSplitAction')}
              loading={autoSplit.isPending}
              onPress={handleAutoSplit}
            />
          </View>
        )}
      </AppCard>

      <View style={[styles.row, { marginBottom: spacing.xs }]}>
        <AppText variant="headingSmall">{t('wallet.transactions')}</AppText>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: shopOnly }}
          onPress={() => setShopOnly((v) => !v)}
          style={[
            styles.filterChip,
            {
              minHeight: minTouchTarget,
              borderRadius: radii.button,
              borderColor: shopOnly ? colors.brandPrimary : colors.borderDefault,
              backgroundColor: shopOnly ? colors.brandSecondary : colors.surfaceDefault,
              paddingHorizontal: spacing.sm,
            },
          ]}
        >
          <AppText variant="caption" color={shopOnly ? colors.brandPrimary : colors.textSecondary}>
            {shopOnly ? t('wallet.shopFilter') : t('wallet.allEntries')}
          </AppText>
        </Pressable>
      </View>

      <AppCard>
        {filteredTx.length === 0 ? (
          <AppText variant="bodyMedium" color={colors.textSecondary}>
            {t('wallet.empty')}
          </AppText>
        ) : (
          <View style={{ gap: spacing.sm }}>
            {filteredTx.map((tx) => {
              const isIncome = tx.type === TRANSACTION_TYPES.INCOME || tx.type === TRANSACTION_TYPES.REFUND;
              const canReverse = tx.status === 'POSTED' && tx.type !== TRANSACTION_TYPES.REVERSAL;
              return (
                <View key={tx.id} style={[styles.row, { borderBottomColor: colors.borderDefault, borderBottomWidth: 1, paddingBottom: spacing.xs }]}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyLarge">{tx.merchantName || tx.note || tx.type}</AppText>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {tx.type} • {tx.status}
                    </AppText>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <MoneyText
                      amountPaise={isIncome ? tx.amountPaise : `-${tx.amountPaise}`}
                      showPlus
                      variant="title"
                      color={isIncome ? colors.semanticSuccess : colors.textPrimary}
                    />
                    {canReverse ? (
                      <Pressable onPress={() => handleReverse(tx.id)} accessibilityRole="button">
                        <AppText variant="caption" color={colors.semanticError}>
                          {t('wallet.reverse')}
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  flexBtn: {
    flex: 1,
    minWidth: 140,
  },
  filterChip: {
    borderWidth: 1,
    justifyContent: 'center',
  },
});
