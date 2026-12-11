import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import hi from './hi.json';

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources: {
      'en-IN': { translation: en },
      'hi-IN': { translation: hi },
    },
    lng: 'en-IN',
    fallbackLng: 'en-IN',
    interpolation: {
      escapeValue: false,
    },
    compatibilityJSON: 'v4',
  });
}

export default i18n;
