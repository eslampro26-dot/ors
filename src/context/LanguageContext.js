'use client';

import { createContext, useContext, useState, useEffect } from 'react';
import { getMessages, t } from '@/lib/messages';
import { SUPPORTED_LOCALES } from '@/lib/i18n';

const LanguageContext = createContext(null);

/**
 * Detects the best locale for the user on first visit.
 * Priority: saved localStorage → saved cookie → URL path segment → browser language → 'en'
 * Modified to prioritize user's explicit choice over automatic detection
 */
function detectInitialLocale() {
  // English only on the web. The site used to follow localStorage, a NEXT_LOCALE
  // cookie, the URL or the browser language, so an Arabic browser landed on an
  // Arabic site with no way back except a legal page.
  return 'en';
}

export function LanguageProvider({ children }) {
  const [locale, setLocaleState] = useState('en');
  const [isReady, setIsReady] = useState(true);

  useEffect(() => {
    const detected = detectInitialLocale();
    if (detected && detected !== 'en') {
      setLocaleState(detected);
    }

    const currentLoc = detected || 'en';
    // Apply HTML attributes immediately
    const direction = ['ar'].includes(currentLoc) ? 'rtl' : 'ltr';
    document.documentElement.lang = currentLoc;
    document.documentElement.dir = direction;
    document.body.style.direction = direction;
    document.body.style.fontFamily = ['ar'].includes(currentLoc) ? 'var(--font-ar)' : 'var(--font-en)';
  }, []);

  const setLocale = (newLocale) => {
    // English only: nothing else is applied, and nothing is persisted.
    if (newLocale !== 'en') return;
    setLocaleState('en');
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    document.documentElement.dataset.locale = 'en';
    document.body.style.fontFamily = 'var(--font-en)';
    document.body.style.direction = 'ltr';
  };

  const msgs = getMessages(locale);
  const translate = (key, params) => t(msgs, key, params);

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t: translate, isReady }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
