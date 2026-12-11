import { useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { ArrowLeft, Check, Mic, Square } from 'lucide-react-native';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { VOICE_INTENTS } from '@sahayakpay/contracts';
import { extractApiErrorMessage } from '../src/api/client';
import {
  useConfirmVoiceIntentMutation,
  useCreateVoiceIntentMutation,
  usePatchVoiceIntentMutation,
  useTranscribeVoiceMutation,
  useVoiceSessionsQuery,
} from '../src/api/hooks';
import { AppCard } from '../src/components/ui/AppCard';
import { AppText, MoneyText } from '../src/components/ui/AppText';
import { PrimaryButton, SecondaryButton } from '../src/components/ui/Buttons';
import { FormField } from '../src/components/ui/FormField';
import { ScreenContainer } from '../src/components/ui/ScreenContainer';
import { StatusBanner } from '../src/components/ui/StatusBanner';
import { useAppStore } from '../src/store/useAppStore';
import { useTheme } from '../src/theme/useTheme';
import { paiseToRupeeInput, parseRupeesToPaiseString } from '../src/utils/money';

const SAMPLE_PROMPTS = [
  'Aaj dukan se 1250 rupaye aaye',
  'Spent 500 on petrol',
];

export default function VoiceAssistantScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, radii, spacing, minTouchTarget } = useTheme();
  const preferredLanguage = useAppStore((s) => s.preferredLanguage);
  const adaptiveMode = useAppStore((s) => s.adaptiveMode);

  const { data: sessions } = useVoiceSessionsQuery();
  const createIntent = useCreateVoiceIntentMutation();
  const patchIntent = usePatchVoiceIntentMutation();
  const confirmIntent = useConfirmVoiceIntentMutation();
  const transcribeVoice = useTranscribeVoiceMutation();

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const [isRecording, setIsRecording] = useState(false);

  const [transcript, setTranscript] = useState('');
  const [preview, setPreview] = useState(null);
  const [editIntentType, setEditIntentType] = useState(VOICE_INTENTS.LOG_EXPENSE);
  const [editAmountRupees, setEditAmountRupees] = useState('');
  const [editMerchant, setEditMerchant] = useState('');
  const [editNote, setEditNote] = useState('');
  const [feedback, setFeedback] = useState(null);

  const handleToggleRecording = async () => {
    setFeedback(null);
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setFeedback({ tone: 'info', message: t('voice.micUnavailable') });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      recorder.ondataavailable = (evt) => {
        if (evt.data?.size > 0) audioChunksRef.current.push(evt.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64 = String(reader.result || '').split(',')[1] || '';
          if (!base64) return;
          try {
            const res = await transcribeVoice.mutateAsync({
              audioBase64: base64,
              mimeType,
              language: preferredLanguage,
            });
            if (res?.transcript) setTranscript(res.transcript);
          } catch {
            setFeedback({ tone: 'info', message: t('voice.micUnavailable') });
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setFeedback({ tone: 'info', message: t('voice.micUnavailable') });
    }
  };

  const handleDiscardPreview = () => {
    setPreview(null);
    setEditAmountRupees('');
    setEditMerchant('');
    setEditNote('');
    setFeedback({ tone: 'info', message: t('voice.cancelledPreview') });
  };

  const handleExtract = async () => {
    if (!transcript.trim()) return;
    setFeedback(null);
    try {
      const intent = await createIntent.mutateAsync({
        transcript: transcript.trim(),
        language: preferredLanguage,
        adaptiveMode,
      });
      setPreview(intent);
      setEditIntentType(
        intent.intentType === VOICE_INTENTS.LOG_INCOME ? VOICE_INTENTS.LOG_INCOME : VOICE_INTENTS.LOG_EXPENSE
      );
      setEditAmountRupees(paiseToRupeeInput(intent.amountPaise));
      setEditMerchant('');
      setEditNote('');
    } catch (err) {
      setFeedback({ tone: 'error', message: extractApiErrorMessage(err) });
    }
  };

  const handleConfirm = async () => {
    if (!preview) return;
    setFeedback(null);
    const amountPaise = parseRupeesToPaiseString(editAmountRupees);
    if (!amountPaise || BigInt(amountPaise) <= 0n) {
      setFeedback({ tone: 'error', message: t('wallet.invalidAmount') });
      return;
    }

    try {
      await patchIntent.mutateAsync({
        intentId: preview.id,
        intentType: editIntentType,
        amountPaise,
        ...(editMerchant.trim() ? { merchantName: editMerchant.trim() } : {}),
        ...(editNote.trim() ? { note: editNote.trim() } : {}),
      });
      await confirmIntent.mutateAsync(preview.id);
      setPreview(null);
      setTranscript('');
      setFeedback({ tone: 'success', message: t('voice.confirmedSuccess') });
    } catch (err) {
      setFeedback({ tone: 'error', message: extractApiErrorMessage(err) });
    }
  };

  return (
    <ScreenContainer maxWidth={620}>
      <View style={{ marginBottom: spacing.md, alignSelf: 'flex-start' }}>
        <SecondaryButton
          label={t('nav.home')}
          icon={<ArrowLeft size={18} color={colors.textPrimary} />}
          onPress={() => router.back()}
        />
      </View>

      <AppText variant="headingLarge" style={{ marginBottom: spacing.xs }}>
        {t('voice.title')}
      </AppText>
      <AppText variant="bodyLarge" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
        {t('voice.subtitle')}
      </AppText>

      <StatusBanner tone="info" message={t('voice.confirmNote')} style={{ marginBottom: spacing.md }} />
      {feedback ? <StatusBanner tone={feedback.tone} message={feedback.message} style={{ marginBottom: spacing.md }} /> : null}

      <View style={[styles.rowWrap, { gap: spacing.xs, marginBottom: spacing.md }]}>
        {SAMPLE_PROMPTS.map((sample) => (
          <Pressable
            key={sample}
            onPress={() => setTranscript(sample)}
            style={[
              styles.sampleChip,
              {
                minHeight: minTouchTarget,
                borderRadius: radii.button,
                borderColor: colors.borderDefault,
                backgroundColor: colors.surfaceDefault,
                paddingHorizontal: spacing.sm,
              },
            ]}
          >
            <AppText variant="caption" color={colors.brandPrimary}>
              {sample}
            </AppText>
          </Pressable>
        ))}
      </View>

      <AppCard style={{ marginBottom: spacing.lg }}>
        <FormField
          testID="voice-transcript-input"
          label={t('voice.title')}
          value={transcript}
          onChangeText={setTranscript}
          placeholder={t('voice.placeholder')}
        />

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <SecondaryButton
            testID="voice-mic-button"
            label={isRecording ? t('voice.stopMic') : t('voice.recordMic')}
            icon={isRecording ? <Square size={16} color={colors.brandPrimary} /> : <Mic size={16} color={colors.brandPrimary} />}
            disabled={transcribeVoice.isPending}
            onPress={handleToggleRecording}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            testID="voice-preview-button"
            label={t('voice.submit')}
            icon={<Mic size={18} color="#FFFFFF" />}
            loading={createIntent.isPending}
            onPress={handleExtract}
            style={{ flex: 1 }}
          />
        </View>
      </AppCard>

      {preview ? (
        <AppCard highlighted style={{ marginBottom: spacing.lg }}>
          <AppText variant="headingSmall" color={colors.brandPrimary} style={{ marginBottom: spacing.sm }}>
            {t('voice.previewTitle')}
          </AppText>

          <AppText variant="bodyMedium" style={{ marginBottom: spacing.xs }}>
            {t('voice.intentLabel')}
          </AppText>
          <View style={[styles.rowWrap, { gap: spacing.sm, marginBottom: spacing.md }]}>
            {[VOICE_INTENTS.LOG_INCOME, VOICE_INTENTS.LOG_EXPENSE].map((intentType) => {
              const active = editIntentType === intentType;
              return (
                <Pressable
                  key={intentType}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  onPress={() => setEditIntentType(intentType)}
                  style={[
                    styles.typeChip,
                    {
                      minHeight: minTouchTarget,
                      borderRadius: radii.button,
                      borderColor: active ? colors.brandPrimary : colors.borderDefault,
                      backgroundColor: active ? colors.surfaceDefault : colors.backgroundDefault,
                    },
                  ]}
                >
                  <AppText variant="bodyMedium" color={active ? colors.brandPrimary : colors.textPrimary}>
                    {intentType}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <FormField
            testID="voice-edit-amount"
            label={t('wallet.amountLabel')}
            value={editAmountRupees}
            onChangeText={setEditAmountRupees}
            keyboardType="decimal-pad"
          />
          <FormField
            label={t('wallet.merchantLabel')}
            value={editMerchant}
            onChangeText={setEditMerchant}
            autoCapitalize="words"
          />
          <FormField
            label={t('wallet.noteLabel')}
            value={editNote}
            onChangeText={setEditNote}
            autoCapitalize="sentences"
          />

          {parseRupeesToPaiseString(editAmountRupees) ? (
            <View style={{ marginBottom: spacing.md }}>
              <MoneyText
                amountPaise={parseRupeesToPaiseString(editAmountRupees)}
                variant="headingMedium"
                color={colors.brandPrimary}
              />
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <SecondaryButton
              testID="voice-cancel-preview"
              label={t('voice.cancelPreview')}
              disabled={patchIntent.isPending || confirmIntent.isPending}
              onPress={handleDiscardPreview}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              testID="voice-confirm-button"
              label={t('voice.confirmAndRecord')}
              icon={<Check size={18} color="#FFFFFF" />}
              loading={patchIntent.isPending || confirmIntent.isPending}
              onPress={handleConfirm}
              style={{ flex: 1 }}
            />
          </View>
        </AppCard>
      ) : null}

      <AppText variant="headingSmall" style={{ marginBottom: spacing.xs }}>
        {t('voice.recentSessions')}
      </AppText>
      <AppCard>
        {!sessions || sessions.length === 0 ? (
          <AppText variant="bodyMedium" color={colors.textSecondary}>
            {t('wallet.empty')}
          </AppText>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {sessions.slice(0, 5).map((s) => (
              <View key={s.id} style={[styles.sessionRow, { borderBottomColor: colors.borderDefault }]}>
                <AppText variant="bodyMedium">
                  {s.language} • {s.adaptive_mode}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {s.status}
                </AppText>
              </View>
            ))}
          </View>
        )}
      </AppCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  sampleChip: {
    borderWidth: 1,
    justifyContent: 'center',
  },
  typeChip: {
    flex: 1,
    minWidth: 140,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  sessionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
});
