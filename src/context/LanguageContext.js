'use client';

import { createContext, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getMessages, t } from '@/lib/messages';
import { SUPPORTED_LOCALES } from '@/lib/i18n';

export const LanguageContext = createContext(null);

// The same choice is also kept in a cookie so server-rendered pages (trip and
// package pages) can read it: they never see localStorage. Writing it here, and
// once on mount, also migrates an existing localStorage choice into the cookie
// so nobody's language resets.
const LOCALE_COOKIE = 'orluxus_locale';

function writeLocaleCookie(locale) {
  try {
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  } catch (e) {
    // A blocked cookie must not break the client-side language switch.
  }
}

/**
 * The language this visitor picked in this browser, if any.
 * Only a language the visitor picked themselves counts. The site does not
 * follow the browser language or the URL, so nobody lands in a language they
 * never chose. Arabic is not in SUPPORTED_LOCALES, so a legacy 'ar' value can
 * never bring an Arabic site back.
 */
function savedLocale() {
  if (typeof window === 'undefined') return null;
  const saved = localStorage.getItem('orluxus_locale');
  if (saved && SUPPORTED_LOCALES.includes(saved)) return saved;
  if (saved) localStorage.removeItem('orluxus_locale');
  return null;
}

function validLocale(value) {
  const loc = String(value || '').toLowerCase();
  return SUPPORTED_LOCALES.includes(loc) ? loc : null;
}

/**
 * The locale to start from.
 * The server reads the cookie, so its HTML already carries the visitor's
 * language; starting from the same value keeps the first client render (the
 * footer and every other client component) in that language instead of English.
 * A saved choice in this browser still wins, because it is the newest thing the
 * visitor decided.
 */
function detectInitialLocale(serverLocale) {
  return savedLocale() || validLocale(serverLocale) || 'en';
  return 'en';
}

export function LanguageProvider({ children, initialLocale = 'en' }) {
  const router = useRouter();
  const [locale, setLocaleState] = useState(() => validLocale(initialLocale) || 'en');
  const [isReady, setIsReady] = useState(true);

  useEffect(() => {
    const detected = detectInitialLocale(initialLocale);
    if (detected && detected !== locale) {
      setLocaleState(detected);
    }

    const currentLoc = detected || 'en';
    writeLocaleCookie(currentLoc);
    // Apply HTML attributes immediately
    const direction = ['ar'].includes(currentLoc) ? 'rtl' : 'ltr';
    document.documentElement.lang = currentLoc;
    document.documentElement.dir = direction;
    document.body.style.direction = direction;
    document.body.style.fontFamily = ['ar'].includes(currentLoc) ? 'var(--font-ar)' : 'var(--font-en)';
  }, []);

  const setLocale = (newLocale) => {
    if (!SUPPORTED_LOCALES.includes(newLocale)) return;

    setLocaleState(newLocale);
    localStorage.setItem('orluxus_locale', newLocale);
    writeLocaleCookie(newLocale);

    document.documentElement.lang = newLocale;
    document.documentElement.dir = 'ltr';
    document.documentElement.dataset.locale = newLocale;
    document.body.style.fontFamily = 'var(--font-en)';
    document.body.style.direction = 'ltr';

    // The pages are rendered on the server from the cookie just written, so the
    // parts React does not own (trip and package pages, the page title, the
    // structured data) only follow the new language when the server renders
    // again. Without this the visitor had to reload the page by hand.
    try {
      router.refresh();
    } catch (e) {
      // A refresh that cannot run must not break the switch itself.
    }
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
