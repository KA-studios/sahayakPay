import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { extractApiErrorMessage } from '../../src/api/client';
import {
  useCreateTrustedContactMutation,
  useEvaluateRiskMutation,
  useGuardianDecisionMutation,
  useShieldAlertsQuery,
} from '../../src/api/hooks';
import { AppCard } from '../../src/components/ui/AppCard';
import { AppText } from '../../src/components/ui/AppText';
import { PrimaryButton, SecondaryButton } from '../../src/components/ui/Buttons';
import { FormField } from '../../src/components/ui/FormField';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { StatusBanner } from '../../src/components/ui/StatusBanner';
import { useTheme } from '../../src/theme/useTheme';
import { parseRupeesToPaiseString } from '../../src/utils/money';

export default function ShieldScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { data: alerts } = useShieldAlertsQuery();
  const evaluateRisk = useEvaluateRiskMutation();
  const guardianDecide = useGuardianDecisionMutation();
  const createContact = useCreateTrustedContactMutation();

  const [recipient, setRecipient] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [firstTime, setFirstTime] = useState(true);
  const [activeUnknownCall, setActiveUnknownCall] = useState(false);
  const [assessment, setAssessment] = useState(null);

  const [contactName, setContactName] = useState('');
  const [contactRelation, setContactRelation] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [feedback, setFeedback] = useState(null);

  const handleEvaluate = async () => {
    setFeedback(null);
    const amountPaise = parseRupeesToPaiseString(amountRupees);
    if (!recipient.trim() || !amountPaise || BigInt(amountPaise) <= 0n) {
      setFeedback({ tone: 'error', message: t('wallet.invalidAmount') });
      return;
    }
    try {
      const res = await evaluateRisk.mutateAsync({
        amountPaise,
        recipientIdentifier: recipient.trim(),
        isFirstTimeRecipient: firstTime,
        isActiveUnknownCall: activeUnknownCall,
      });
      setAssessment(res);
    } catch (err) {
      setFeedback({ tone: 'error', message: extractApiErrorMessage(err) });
    }
  };

  const handleGuardianDecision = async (decision) => {
    if (!assessment) return;
    setFeedback(null);
    try {
      const updated = await guardianDecide.mutateAsync({
        assessmentId: assessment.id,
        decision,
      });
      setAssessment((prev) => (prev ? { ...prev, guardianStatus: updated.guardianStatus } : null));
    } catch (err) {
      setFeedback({ tone: 'error', message: extractApiErrorMessage(err) });
    }
  };

  const handleAddContact = async () => {
    setFeedback(null);
    if (!contactName.trim() || contactInfo.trim().length < 3) {
      setFeedback({ tone: 'error', message: t('wallet.invalidAmount') });
      return;
    }
    try {
      await createContact.mutateAsync({
        displayName: contactName.trim(),
        ...(contactRelation.trim() ? { relationship: contactRelation.trim() } : {}),
        phoneOrEmail: contactInfo.trim(),
      });
      setContactName('');
      setContactRelation('');
      setContactInfo('');
      setFeedback({ tone: 'success', message: t('shield.contactAdded') });
    } catch (err) {
      setFeedback({ tone: 'error', message: extractApiErrorMessage(err) });
    }
  };

  return (
    <ScreenContainer>
      <AppText variant="headingLarge" style={{ marginBottom: spacing.xxs }}>
        {t('shield.title')}
      </AppText>
      <AppText variant="bodyLarge" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
        {t('shield.subtitle')}
      </AppText>

      {feedback ? <StatusBanner tone={feedback.tone} message={feedback.message} style={{ marginBottom: spacing.md }} /> : null}

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('shield.checkPaymentTitle')}
      </AppText>
      <AppCard style={{ marginBottom: spacing.lg }}>
        <FormField
          testID="shield-recipient-input"
          label={t('shield.recipientLabel')}
          value={recipient}
          onChangeText={setRecipient}
          placeholder="+919800000412"
        />
        <FormField
          testID="shield-amount-input"
          label={t('shield.amountLabel')}
          value={amountRupees}
          onChangeText={setAmountRupees}
          placeholder="8500"
          keyboardType="decimal-pad"
        />

        <View style={[styles.switchRow, { marginBottom: spacing.sm }]}>
          <AppText variant="bodyMedium" style={{ flex: 1 }}>
            {t('shield.firstTimeToggle')}
          </AppText>
          <Switch value={firstTime} onValueChange={setFirstTime} />
        </View>

        <View style={[styles.switchRow, { marginBottom: spacing.md }]}>
          <AppText variant="bodyMedium" style={{ flex: 1 }}>
            {t('shield.activeCallToggle')}
          </AppText>
          <Switch value={activeUnknownCall} onValueChange={setActiveUnknownCall} />
        </View>

        <PrimaryButton
          testID="shield-evaluate-button"
          label={t('shield.evaluateAction')}
          loading={evaluateRisk.isPending}
          onPress={handleEvaluate}
        />

        {assessment ? (
          <View style={{ marginTop: spacing.md, gap: spacing.xs }}>
            <StatusBanner
              tone={assessment.riskScore >= 75 ? 'error' : assessment.riskScore >= 30 ? 'warning' : 'success'}
              message={`${assessment.decision} • Risk score: ${assessment.riskScore}/100 • Guardian: ${assessment.guardianStatus}`}
            />
            {assessment.reasons?.map((reason) => (
              <AppText key={reason} variant="bodyMedium" color={colors.textSecondary}>
                • {reason}
              </AppText>
            ))}

            {assessment.guardianStatus === 'PENDING_GUARDIAN' ? (
              <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
                <AppText variant="title">{t('shield.guardianReviewTitle')}</AppText>
                <View style={[styles.btnRow, { gap: spacing.sm }]}>
                  <SecondaryButton
                    label={t('shield.guardianApprove')}
                    onPress={() => handleGuardianDecision('APPROVED')}
                    style={{ flex: 1 }}
                  />
                  <SecondaryButton
                    label={t('shield.guardianReject')}
                    destructive
                    onPress={() => handleGuardianDecision('REJECTED')}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ) : null}
          </View>
        ) : null}
      </AppCard>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('shield.trustedContactsTitle')}
      </AppText>
      <AppCard style={{ marginBottom: spacing.lg }}>
        <FormField
          label={t('shield.contactName')}
          value={contactName}
          onChangeText={setContactName}
          placeholder="Priya Sharma"
          autoCapitalize="words"
        />
        <FormField
          label={t('shield.contactRelation')}
          value={contactRelation}
          onChangeText={setContactRelation}
          placeholder="Daughter"
          autoCapitalize="words"
        />
        <FormField
          label={t('shield.contactInfo')}
          value={contactInfo}
          onChangeText={setContactInfo}
          placeholder="+919800000001"
        />
        <PrimaryButton
          label={t('shield.addContact')}
          loading={createContact.isPending}
          onPress={handleAddContact}
        />
      </AppCard>

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('shield.openAlerts')}
      </AppText>

      {alerts?.length ? (
        <View style={{ gap: spacing.sm }}>
          {alerts.map((alert) => (
            <AppCard key={alert.id}>
              <StatusBanner
                tone={alert.risk_score >= 75 ? 'error' : 'warning'}
                message={`${alert.decision} (${alert.risk_score}/100): ${alert.summary} • ${alert.guardian_status}`}
              />
            </AppCard>
          ))}
        </View>
      ) : (
        <AppCard>
          <AppText variant="bodyMedium" color={colors.textSecondary}>
            {t('shield.noAlerts')}
          </AppText>
        </AppCard>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
