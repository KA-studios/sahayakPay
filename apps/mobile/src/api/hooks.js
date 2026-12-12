import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from './client';
import { useAppStore } from '../store/useAppStore';
import { syncOfflineDrafts } from '../storage/offlineDrafts';
import { generateIdempotencyKey } from '../utils/money';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

export function useMeQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const setUserProfile = useAppStore((s) => s.setUserProfile);

  return useQuery({
    queryKey: ['users', 'me'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/users/me');
      const profile = res.data.data;
      setUserProfile(profile);
      return profile;
    },
  });
}

export function useSafeToSpendQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['intelligence', 'safe-to-spend'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/intelligence/safe-to-spend');
      return res.data.data;
    },
  });
}

export function useIntelligenceOverviewQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['intelligence', 'overview'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/intelligence/overview');
      return res.data.data;
    },
  });
}

export function useWalletQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['wallet'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/wallet');
      return res.data.data;
    },
  });
}

export function useTransactionsQuery(limit = 20) {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['transactions', limit],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/transactions', { params: { limit } });
      return res.data.data;
    },
  });
}

export function useCreateTransactionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ idempotencyKey, ...payload }) => {
      const res = await apiClient.post('/transactions', payload, {
        headers: {
          'Idempotency-Key': idempotencyKey || generateIdempotencyKey('tx'),
        },
      });
      return res.data.data;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['wallet'] }),
        qc.invalidateQueries({ queryKey: ['transactions'] }),
        qc.invalidateQueries({ queryKey: ['intelligence'] }),
        qc.invalidateQueries({ queryKey: ['credit'] }),
      ]);
    },
  });
}

export function useReverseTransactionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ transactionId, reason }) => {
      const res = await apiClient.post(`/transactions/${transactionId}/reverse`, { reason });
      return res.data.data;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['wallet'] }),
        qc.invalidateQueries({ queryKey: ['transactions'] }),
        qc.invalidateQueries({ queryKey: ['intelligence'] }),
      ]);
    },
  });
}

export function useSavingsEnvelopesQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['savings-envelopes'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/savings-envelopes');
      return res.data.data;
    },
  });
}

export function useCreateEnvelopeMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await apiClient.post('/savings-envelopes', payload);
      return res.data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['savings-envelopes'] }),
  });
}

export function useAutoSplitMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (amountPaise) => {
      const res = await apiClient.post('/savings-envelopes/auto-split', { amountPaise });
      return res.data.data;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['savings-envelopes'] }),
        qc.invalidateQueries({ queryKey: ['intelligence'] }),
      ]);
    },
  });
}

export function useSavingsGoalsQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['savings-goals'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/savings-goals');
      return res.data.data;
    },
  });
}

export function useCreateGoalMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await apiClient.post('/savings-goals', payload);
      return res.data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['savings-goals'] }),
  });
}

export function useContributeGoalMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ goalId, amountPaise }) => {
      const res = await apiClient.post(`/savings-goals/${goalId}/contribute`, { amountPaise });
      return res.data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['savings-goals'] }),
  });
}

export function useObligationsQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['obligations'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/obligations');
      return res.data.data;
    },
  });
}

export function useCreateObligationMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await apiClient.post('/obligations', payload);
      return res.data.data;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['obligations'] }),
        qc.invalidateQueries({ queryKey: ['intelligence'] }),
      ]);
    },
  });
}

export function useVoiceSessionsQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['voice', 'sessions'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/voice/sessions');
      return res.data.data;
    },
  });
}

export function useCreateVoiceIntentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ transcript, language, adaptiveMode }) => {
      const sessionRes = await apiClient.post('/voice/sessions', { language, adaptiveMode });
      const sessionId = sessionRes.data.data.id;
      const intentRes = await apiClient.post(`/voice/sessions/${sessionId}/intents`, { transcript });
      return intentRes.data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['voice', 'sessions'] }),
  });
}

export function usePatchVoiceIntentMutation() {
  return useMutation({
    mutationFn: async ({ intentId, ...patch }) => {
      const res = await apiClient.patch(`/voice/intents/${intentId}`, patch);
      return res.data.data;
    },
  });
}

export function useConfirmVoiceIntentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (intentId) => {
      const res = await apiClient.post(`/voice/intents/${intentId}/confirm`);
      return res.data.data;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['wallet'] }),
        qc.invalidateQueries({ queryKey: ['transactions'] }),
        qc.invalidateQueries({ queryKey: ['intelligence'] }),
        qc.invalidateQueries({ queryKey: ['voice'] }),
      ]);
    },
  });
}

export function useShieldAlertsQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['shield', 'alerts'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/shield/alerts');
      return res.data.data;
    },
  });
}

export function useCreateTrustedContactMutation() {
  return useMutation({
    mutationFn: async (payload) => {
      const res = await apiClient.post('/shield/trusted-contacts', payload);
      return res.data.data;
    },
  });
}

export function useEvaluateRiskMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await apiClient.post('/shield/evaluate', payload);
      return res.data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shield', 'alerts'] }),
  });
}

export function useGuardianDecisionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ assessmentId, decision }) => {
      const res = await apiClient.post(`/shield/guardian/${assessmentId}/decide`, { decision });
      return res.data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shield', 'alerts'] }),
  });
}

export function useCreditPassportQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['credit', 'passport'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/credit/passport');
      return res.data.data;
    },
  });
}

export function useConsentsQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['consents'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/consents');
      return res.data.data;
    },
  });
}

export function useUpdateConsentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await apiClient.put('/consents', payload);
      return res.data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['consents'] }),
  });
}

export function useShareCreditPassportMutation() {
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.post('/credit/passport/share');
      return res.data.data;
    },
  });
}

export function useSimulateAffordabilityMutation() {
  return useMutation({
    mutationFn: async (payload) => {
      const res = await apiClient.post('/credit/affordability/simulate', payload);
      return res.data.data;
    },
  });
}

export function useLoginMutation() {
  const qc = useQueryClient();
  const setSession = useAppStore((s) => s.setSession);

  return useMutation({
    mutationFn: async (payload) => {
      const res = await apiClient.post('/auth/login', payload);
      return res.data.data;
    },
    onSuccess: async (data) => {
      qc.clear();
      await setSession({
        user: data.user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      });
    },
  });
}

export function useRegisterMutation() {
  const qc = useQueryClient();
  const setSession = useAppStore((s) => s.setSession);

  return useMutation({
    mutationFn: async (payload) => {
      const res = await apiClient.post('/auth/register', payload);
      return res.data.data;
    },
    onSuccess: async (data, variables) => {
      qc.clear();
      await setSession({
        user: {
          ...data.user,
          fullName: data.user?.fullName || variables.fullName,
          preferredLanguage: data.user?.preferredLanguage || variables.preferredLanguage,
          adaptiveMode: data.user?.adaptiveMode || variables.adaptiveMode,
        },
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      });
    },
  });
}

export function useUpdateProfileMutation() {
  const qc = useQueryClient();
  const setUserProfile = useAppStore((s) => s.setUserProfile);

  return useMutation({
    mutationFn: async (payload) => {
      const res = await apiClient.patch('/users/me', payload);
      return res.data.data;
    },
    onSuccess: (updated) => {
      setUserProfile(updated);
      qc.invalidateQueries({ queryKey: ['users', 'me'] });
    },
  });
}

export function useLogoutMutation() {
  const qc = useQueryClient();
  const clearSession = useAppStore((s) => s.clearSession);

  return useMutation({
    mutationFn: async () => {
      try {
        await apiClient.post('/auth/logout');
      } catch {
        // Always clear local session even if server session already expired
      }
    },
    onSettled: async () => {
      await clearSession();
      qc.clear();
    },
  });
}

export function useTranscribeVoiceMutation() {
  return useMutation({
    mutationFn: async ({ audioBase64, mimeType, language }) => {
      const res = await apiClient.post('/voice/transcribe', {
        audioBase64,
        mimeType,
        language,
      });
      return res.data.data;
    },
  });
}

export function useNotificationsQuery() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: ['notifications'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const res = await apiClient.get('/notifications');
      return res.data.data;
    },
  });
}

export function useMarkNotificationReadMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (notificationId) => {
      const res = await apiClient.patch(`/notifications/${notificationId}/read`);
      return res.data.data;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useSyncOfflineDraftsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      syncOfflineDrafts(async (draft) => {
        await apiClient.post(
          '/transactions',
          {
            type: draft.type,
            amountPaise: draft.amountPaise,
            currency: draft.currency || 'INR',
            merchantName: draft.merchantName,
            note: draft.note,
          },
          {
            headers: {
              'Idempotency-Key': draft.idempotencyKey,
            },
          }
        );
      }),
    onSuccess: async (result) => {
      if (result.syncedIds.length > 0) {
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['wallet'] }),
          qc.invalidateQueries({ queryKey: ['transactions'] }),
          qc.invalidateQueries({ queryKey: ['intelligence'] }),
          qc.invalidateQueries({ queryKey: ['credit'] }),
        ]);
      }
    },
  });
}
