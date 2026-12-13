// The language a server-rendered page should use.
//
// The site keeps the visitor's choice in localStorage for the client components.
// A server component cannot read localStorage, so the switcher also writes the
// same value into a cookie, and the first load migrates an existing localStorage
// choice into that cookie so nobody's selection resets. The cookie is only a
// preference: it carries no identity and nothing personal.

import { cookies } from 'next/headers';
import { SUPPORTED_LOCALES, DEFAULT_LOCALE } from './i18n';

export const LOCALE_COOKIE = 'orluxus_locale';

/** The locale for this request, from the cookie. Never throws, always valid. */
export async function getServerLocale() {
  try {
    const store = await cookies();
    const raw = String(store.get(LOCALE_COOKIE)?.value || '').trim().toLowerCase();
    return SUPPORTED_LOCALES.includes(raw) ? raw : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

/**
 * A stored content field in the given language: `base` + locale suffix
 * (titleDe), falling back to English, then Arabic, then the base field itself.
 * The catalogue stores one field per language, so a missing translation falls
 * back instead of rendering an empty title.
 */
export function localizedField(doc, base, locale) {
  if (!doc) return '';
  const loc = String(locale || DEFAULT_LOCALE).toLowerCase();
  const cap = loc.charAt(0).toUpperCase() + loc.slice(1);
  const candidates = [
    doc[`${base}${cap}`],
    doc[`${base}En`],
    doc[`${base}Ar`],
    doc[base],
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value;
  }
  return '';
}

/** BCP47 tag for the <html lang> attribute. */
export function htmlLang(locale) {
  return SUPPORTED_LOCALES.includes(locale) ? locale : DEFAULT_LOCALE;
}
