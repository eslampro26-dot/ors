// Server-side reads of the currency table and the visitor's chosen currency.
// Kept apart from ./rates.js so that module stays safe to import from client
// components (it has no Firestore or cookie access).

import { cookies } from 'next/headers';
import { after } from 'next/server';
import { getSettingsCached, withFallback } from './data-cache';
import { normalizeRates, rateTableFromSettings, CURRENCY_COOKIE, RATE_CURRENCIES } from './rates';
import { autoRowsDue, refreshManagedRates } from './autoRates';

// A refresh attempt is not retried more often than this, however many requests
// arrive: the CBE page is read once, not once per visitor.
const RETRY_AFTER_MS = 30 * 60 * 1000;
let lastAttemptAt = 0;

/**
 * Bring the automatic rate rows up to date after this response has been sent,
 * so no visitor waits on the Central Bank's page. Errors are logged by the
 * refresh itself and leave the stored rate untouched.
 */
function refreshAutomaticRatesWhenDue(stored) {
  try {
    if (!autoRowsDue(stored).length) return;
    const now = Date.now();
    if (now - lastAttemptAt < RETRY_AFTER_MS) return;
    lastAttemptAt = now;
    after(async () => {
      try {
        await refreshManagedRates();
      } catch (err) {
        console.warn('[rates] automatic refresh failed:', err?.message || err);
      }
    });
  } catch (err) {
    // `after` is not available in every render context; the cron job still runs.
    console.warn('[rates] could not schedule the automatic refresh:', err?.message || err);
  }
}

/**
 * The live table. Reads the cached public settings document, so an admin save
 * (which invalidates the settings tag) takes effect on the next request.
 */
export async function getManagedRates() {
  try {
    const { data } = await withFallback('settings', getSettingsCached);
    const stored = data?.settings?.currencyRates;
    const table = rateTableFromSettings(data?.settings);
    refreshAutomaticRatesWhenDue(stored);
    return table;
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
