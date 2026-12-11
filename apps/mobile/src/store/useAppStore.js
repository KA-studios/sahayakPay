import { create } from 'zustand';
import { ADAPTIVE_MODES, SUPPORTED_LANGUAGES } from '@sahayakpay/contracts';
import i18n from '../i18n';
import { clearTokens, loadTokens, saveTokens } from '../auth/tokenStorage';

export const useAppStore = create((set, get) => ({
  user: null,
  isAuthenticated: false,
  isHydrated: false,
  preferredLanguage: SUPPORTED_LANGUAGES.EN_IN,
  adaptiveMode: ADAPTIVE_MODES.STANDARD,
  colorScheme: 'light',

  setPreferredLanguage: (language) => {
    const next = language === SUPPORTED_LANGUAGES.HI_IN ? SUPPORTED_LANGUAGES.HI_IN : SUPPORTED_LANGUAGES.EN_IN;
    i18n.changeLanguage(next);
    set({ preferredLanguage: next });
  },

  setAdaptiveMode: (mode) => {
    if (Object.values(ADAPTIVE_MODES).includes(mode)) {
      set({ adaptiveMode: mode });
    }
  },

  setColorScheme: (scheme) => {
    if (scheme === 'light' || scheme === 'dark') {
      set({ colorScheme: scheme });
    }
  },

  setSession: async ({ user, accessToken, refreshToken }) => {
    await saveTokens({ accessToken, refreshToken });
    const nextLanguage = user?.preferredLanguage || get().preferredLanguage;
    if (nextLanguage && nextLanguage !== i18n.language) {
      i18n.changeLanguage(nextLanguage);
    }
    set({
      user: user ?? null,
      isAuthenticated: Boolean(accessToken),
      preferredLanguage: nextLanguage,
      adaptiveMode: user?.adaptiveMode || get().adaptiveMode,
      isHydrated: true,
    });
  },

  setUserProfile: (profile) => {
    if (!profile) return;
    const nextLanguage = profile.preferredLanguage || get().preferredLanguage;
    if (nextLanguage && nextLanguage !== i18n.language) {
      i18n.changeLanguage(nextLanguage);
    }
    set({
      user: { ...(get().user || {}), ...profile },
      preferredLanguage: nextLanguage,
      adaptiveMode: profile.adaptiveMode || get().adaptiveMode,
    });
  },

  hydrateSession: async () => {
    try {
      const { accessToken } = await loadTokens();
      set({
        isAuthenticated: Boolean(accessToken),
        isHydrated: true,
      });
    } catch {
      set({
        isAuthenticated: false,
        isHydrated: true,
      });
    }
  },

  clearSession: async () => {
    await clearTokens();
    set({
      user: null,
      isAuthenticated: false,
      isHydrated: true,
    });
  },
}));
