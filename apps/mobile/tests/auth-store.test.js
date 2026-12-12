import axios from 'axios';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { ADAPTIVE_MODES, SUPPORTED_LANGUAGES } from '@sahayakpay/contracts';
import { getAccessTokenSync, getRefreshTokenSync } from '../src/auth/tokenStorage';
import { useAppStore } from '../src/store/useAppStore';
import i18n from '../src/i18n';

describe('useAppStore & SecureStore token persistence', () => {
  const originalPlatform = Platform.OS;

  beforeEach(async () => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    Platform.OS = originalPlatform;
    await useAppStore.getState().clearSession();
    useAppStore.getState().setPreferredLanguage(SUPPORTED_LANGUAGES.EN_IN);
    useAppStore.getState().setAdaptiveMode(ADAPTIVE_MODES.STANDARD);
  });

  afterAll(() => {
    Platform.OS = originalPlatform;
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

  it('keeps refreshToken out of JS storage on web and restores session via HttpOnly cookie refresh on hydrateSession', async () => {
    Platform.OS = 'web';

    await useAppStore.getState().setSession({
      user: { id: 'u-web', email: 'web@sahayakpay.test' },
      accessToken: 'web-access-1',
      refreshToken: 'should-not-be-kept-in-js',
    });
    expect(getAccessTokenSync()).toBe('web-access-1');
    expect(getRefreshTokenSync()).toBeNull();
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();

    // Simulate page reload wiping in-memory state
    await useAppStore.getState().clearSession();
    useAppStore.setState({ isHydrated: false });

    const postSpy = jest.spyOn(axios, 'post').mockResolvedValueOnce({
      data: {
        data: {
          accessToken: 'restored-access-2',
          user: {
            id: 'u-web',
            email: 'web@sahayakpay.test',
            fullName: 'Web User',
            preferredLanguage: SUPPORTED_LANGUAGES.HI_IN,
            adaptiveMode: ADAPTIVE_MODES.MERCHANT,
          },
        },
      },
    });

    await useAppStore.getState().hydrateSession();

    expect(postSpy).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/refresh$/),
      {},
      expect.objectContaining({ withCredentials: true })
    );
    expect(useAppStore.getState().isAuthenticated).toBe(true);
    expect(useAppStore.getState().isHydrated).toBe(true);
    expect(useAppStore.getState().user?.fullName).toBe('Web User');
    expect(useAppStore.getState().adaptiveMode).toBe(ADAPTIVE_MODES.MERCHANT);
    expect(getAccessTokenSync()).toBe('restored-access-2');
  });

  it('marks session unauthenticated cleanly on web hydrateSession when cookie refresh returns 401', async () => {
    Platform.OS = 'web';
    useAppStore.setState({ isHydrated: false, isAuthenticated: false });

    jest.spyOn(axios, 'post').mockRejectedValueOnce(new Error('401 Unauthorized'));

    await useAppStore.getState().hydrateSession();

    expect(useAppStore.getState().isAuthenticated).toBe(false);
    expect(useAppStore.getState().isHydrated).toBe(true);
    expect(useAppStore.getState().user).toBeNull();
  });
});
