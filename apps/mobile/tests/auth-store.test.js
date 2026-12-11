import * as SecureStore from 'expo-secure-store';
import { ADAPTIVE_MODES, SUPPORTED_LANGUAGES } from '@sahayakpay/contracts';
import { useAppStore } from '../src/store/useAppStore';
import i18n from '../src/i18n';

describe('useAppStore & SecureStore token persistence', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await useAppStore.getState().clearSession();
    useAppStore.getState().setPreferredLanguage(SUPPORTED_LANGUAGES.EN_IN);
    useAppStore.getState().setAdaptiveMode(ADAPTIVE_MODES.STANDARD);
  });

  it('persists tokens in Expo SecureStore on setSession and clears on clearSession', async () => {
    await useAppStore.getState().setSession({
      user: {
        id: 'u-1',
        email: 'ramesh@sahayakpay.test',
        fullName: 'Ramesh Kumar',
        preferredLanguage: SUPPORTED_LANGUAGES.HI_IN,
        adaptiveMode: ADAPTIVE_MODES.MERCHANT,
      },
      accessToken: 'jwt-access-123',
      refreshToken: 'opaque-refresh-456',
    });

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('sahayakpay_access_token', 'jwt-access-123');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('sahayakpay_refresh_token', 'opaque-refresh-456');
    expect(useAppStore.getState().isAuthenticated).toBe(true);
    expect(useAppStore.getState().adaptiveMode).toBe(ADAPTIVE_MODES.MERCHANT);
    expect(i18n.language).toBe(SUPPORTED_LANGUAGES.HI_IN);

    await useAppStore.getState().clearSession();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('sahayakpay_access_token');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('sahayakpay_refresh_token');
    expect(useAppStore.getState().isAuthenticated).toBe(false);
  });
});
