import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ADAPTIVE_MODES, SUPPORTED_LANGUAGES, VOICE_INTENTS } from '@sahayakpay/contracts';
import i18n from '../src/i18n';
import { apiClient } from '../src/api/client';
import { useAppStore } from '../src/store/useAppStore';
import WalletScreen from '../app/(tabs)/wallet';
import VoiceAssistantScreen from '../app/voice';
import ShieldScreen from '../app/(tabs)/shield';
import CreditPassportScreen from '../app/credit';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useSegments: () => ['(tabs)'],
  usePathname: () => '/(tabs)/wallet',
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children }) => children,
    SafeAreaView: ({ children, ...props }) => <View {...props}>{children}</View>,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

const clients = [];

function renderWithProviders(ui) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  clients.push(qc);
  return render(
    <SafeAreaProvider>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('SahayakPay Interactive Feature Screens', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await i18n.changeLanguage(SUPPORTED_LANGUAGES.EN_IN);
    useAppStore.setState({
      user: { fullName: 'Ramesh Kumar', email: 'ramesh@example.com' },
      isAuthenticated: false,
      isHydrated: true,
      preferredLanguage: SUPPORTED_LANGUAGES.EN_IN,
      adaptiveMode: ADAPTIVE_MODES.MERCHANT,
      colorScheme: 'light',
    });
  });

  afterEach(() => {
    while (clients.length) {
      clients.pop().clear();
    }
  });

  it('records income in WalletScreen using integer paise and Idempotency-Key', async () => {
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: { data: { id: 'tx-1', amountPaise: '125050' } },
    });

    renderWithProviders(<WalletScreen />);
    fireEvent.changeText(screen.getByTestId('wallet-amount-input'), '1250.50');
    fireEvent.changeText(screen.getByTestId('wallet-merchant-input'), 'Kirana Counter');
    fireEvent.press(screen.getByTestId('wallet-record-income'));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/transactions',
        expect.objectContaining({
          type: 'INCOME',
          amountPaise: '125050',
          currency: 'INR',
          merchantName: 'Kirana Counter',
        }),
        expect.objectContaining({
          headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }),
        })
      );
    });
  });

  it('runs Voice preview -> editable patch -> explicit confirmation', async () => {
    const postSpy = jest.spyOn(apiClient, 'post').mockImplementation(async (url) => {
      if (url === '/voice/sessions') {
        return { data: { data: { id: 'vs-1' } } };
      }
      if (url === '/voice/sessions/vs-1/intents') {
        return {
          data: {
            data: {
              id: 'vi-1',
              intentType: VOICE_INTENTS.LOG_INCOME,
              amountPaise: '125000',
              status: 'PENDING_CONFIRMATION',
            },
          },
        };
      }
      if (url === '/voice/intents/vi-1/confirm') {
        return { data: { data: { intentId: 'vi-1', status: 'EXECUTED' } } };
      }
      throw new Error(`Unexpected POST ${url}`);
    });

    const patchSpy = jest.spyOn(apiClient, 'patch').mockResolvedValueOnce({
      data: { data: { id: 'vi-1', amountPaise: '150000', status: 'PENDING_CONFIRMATION' } },
    });

    renderWithProviders(<VoiceAssistantScreen />);

    fireEvent.changeText(screen.getByTestId('voice-transcript-input'), 'Aaj dukan se 1250 rupaye aaye');
    fireEvent.press(screen.getByTestId('voice-preview-button'));

    const amountInput = await screen.findByTestId('voice-edit-amount');
    fireEvent.changeText(amountInput, '1500');
    fireEvent.press(screen.getByTestId('voice-confirm-button'));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/voice/intents/vi-1', {
        intentType: VOICE_INTENTS.LOG_INCOME,
        amountPaise: '150000',
      });
      expect(postSpy).toHaveBeenCalledWith('/voice/intents/vi-1/confirm');
    });
  });

  it('evaluates risk in ShieldScreen and displays Guardian review actions', async () => {
    jest.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        data: {
          id: 'ra-1',
          riskScore: 75,
          decision: 'REVIEW',
          guardianStatus: 'PENDING_GUARDIAN',
          reasons: ['First-time recipient — never paid before'],
        },
      },
    });

    renderWithProviders(<ShieldScreen />);

    fireEvent.changeText(screen.getByTestId('shield-recipient-input'), '+919800000412');
    fireEvent.changeText(screen.getByTestId('shield-amount-input'), '8500');
    fireEvent.press(screen.getByTestId('shield-evaluate-button'));

    expect(await screen.findByText('Trusted Guardian Review required')).toBeTruthy();
    expect(screen.getByText('Guardian: Approve')).toBeTruthy();
    expect(screen.getByText('Guardian: Block / Reject')).toBeTruthy();
  });

  it('runs affordability simulation in CreditPassportScreen', async () => {
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        data: {
          id: 'sim-1',
          annualInterestRatePercent: 12,
          estimatedDailyDeductionPaise: '7100',
          estimatedTotalInterestPaise: '8876',
          estimatedTotalRepaymentPaise: '308876',
          zeroIncomeDayProtection: true,
        },
      },
    });

    renderWithProviders(<CreditPassportScreen />);

    fireEvent.changeText(screen.getByTestId('credit-principal-input'), '3000');
    fireEvent.press(screen.getByTestId('credit-simulate-button'));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/credit/affordability/simulate',
        expect.objectContaining({ principalPaise: '300000', repaymentRateBps: 500 })
      );
    });
    expect(await screen.findByText('₹3,088.76')).toBeTruthy();
  });
});
