import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ADAPTIVE_MODES, SUPPORTED_LANGUAGES } from '@sahayakpay/contracts';
import i18n from '../src/i18n';
import WelcomeScreen from '../app/(auth)/welcome';
import LoginScreen from '../app/(auth)/login';
import HomeDashboardScreen from '../app/(tabs)/index';
import { useAppStore } from '../src/store/useAppStore';

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn() }),
  useSegments: () => ['(auth)'],
  usePathname: () => '/',
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children }) => children,
    SafeAreaView: ({ children, ...props }) => <View {...props}>{children}</View>,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

const createdClients = [];

function renderWithProviders(ui) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  createdClients.push(qc);
  return render(
    <SafeAreaProvider>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('SahayakPay Mobile Screens', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage(SUPPORTED_LANGUAGES.EN_IN);
    useAppStore.setState({
      user: { fullName: 'Ramesh Kumar', email: 'ramesh@example.com' },
      isAuthenticated: false,
      isHydrated: true,
      preferredLanguage: SUPPORTED_LANGUAGES.EN_IN,
      adaptiveMode: ADAPTIVE_MODES.STANDARD,
      colorScheme: 'light',
    });
  });

  afterEach(() => {
    while (createdClients.length) {
      createdClients.pop().clear();
    }
  });

  it('switches language to Hindi and adaptive mode to Merchant on WelcomeScreen', () => {
    renderWithProviders(<WelcomeScreen />);

    fireEvent.press(screen.getByText('हिन्दी'));
    expect(useAppStore.getState().preferredLanguage).toBe(SUPPORTED_LANGUAGES.HI_IN);

    fireEvent.press(screen.getByText('दुकानदार / किराना'));
    expect(useAppStore.getState().adaptiveMode).toBe(ADAPTIVE_MODES.MERCHANT);
  });

  it('validates LoginScreen form before submission', async () => {
    renderWithProviders(<LoginScreen />);

    fireEvent.press(screen.getByTestId('login-submit'));
    expect(await screen.findByText(/invalid email/i)).toBeTruthy();
  });

  it('renders HomeDashboardScreen with Safe-to-Spend estimate and Senior Shield adaptation', () => {
    useAppStore.setState({ adaptiveMode: ADAPTIVE_MODES.SENIOR_SHIELD });
    renderWithProviders(<HomeDashboardScreen />);

    expect(screen.getByTestId('home-greeting')).toHaveTextContent('Namaste, Ramesh Kumar');
    expect(screen.getByTestId('safe-to-spend-amount')).toHaveTextContent('₹0.00');
    expect(screen.getByText('Protection status & trusted contacts')).toBeTruthy();
  });
});
