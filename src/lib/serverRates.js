// Server-side reads of the currency table and the visitor's chosen currency.
// Kept apart from ./rates.js so that module stays safe to import from client
// components (it has no Firestore or cookie access).

import { cookies } from 'next/headers';
import { getSettingsCached, withFallback } from './data-cache';
import { normalizeRates, rateTableFromSettings, CURRENCY_COOKIE, RATE_CURRENCIES } from './rates';

/**
 * The live table. Reads the cached public settings document, so an admin save
 * (which invalidates the settings tag) takes effect on the next request.
 */
export async function getManagedRates() {
  try {
    const { data } = await withFallback('settings', getSettingsCached);
    return rateTableFromSettings(data?.settings);
  } catch (err) {
    console.warn('[rates] settings unavailable, using the built-in rates:', err?.message);
    return normalizeRates(null);
  }
}

/**
 * The currency this visitor picked, from the cookie the switcher writes.
 * The same choice also lives in localStorage for the client components; a
 * server component can only see the cookie. Anything unknown is EUR, so a
 * stale or hand-edited cookie cannot break a page.
 */
export async function getServerCurrency() {
  try {
    const store = await cookies();
    const raw = String(store.get(CURRENCY_COOKIE)?.value || '').trim().toUpperCase();
    return RATE_CURRENCIES.includes(raw) ? raw : 'EUR';
  } catch {
    return 'EUR';
  }
}
