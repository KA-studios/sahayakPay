import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'sahayakpay_access_token';
const REFRESH_TOKEN_KEY = 'sahayakpay_refresh_token';

/**
 * In-memory store used on web (never localStorage/sessionStorage per security rules)
 * and as a fast mirror on native.
 */
let memoryAccessToken = null;
let memoryRefreshToken = null;

export async function saveTokens({ accessToken, refreshToken }) {
  memoryAccessToken = accessToken ?? null;

  if (Platform.OS === 'web') {
    // On web, the refresh token is managed via an HttpOnly cookie (never JS storage).
    memoryRefreshToken = null;
    return;
  }

  memoryRefreshToken = refreshToken ?? null;
  if (accessToken) {
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
  } else {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
  }
  if (refreshToken) {
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
  } else {
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  }
}

export async function loadTokens() {
  if (Platform.OS === 'web') {
    return {
      accessToken: memoryAccessToken,
      refreshToken: memoryRefreshToken,
    };
  }
  const [accessToken, refreshToken] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
  ]);
  memoryAccessToken = accessToken ?? null;
  memoryRefreshToken = refreshToken ?? null;
  return { accessToken: memoryAccessToken, refreshToken: memoryRefreshToken };
}

export function getAccessTokenSync() {
  return memoryAccessToken;
}

export function getRefreshTokenSync() {
  return memoryRefreshToken;
}

export async function clearTokens() {
  memoryAccessToken = null;
  memoryRefreshToken = null;
  if (Platform.OS !== 'web') {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    ]);
  }
}
