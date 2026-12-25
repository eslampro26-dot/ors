// Keeps the admin's currency table on the Central Bank of Egypt's rate.
//
// A row is automatic unless the operator switched it off, or unless he typed a
// rate himself in Settings — that save sets auto:false, so his manual override
// always wins. An automatic row is refreshed at most once every AUTO_RATE_HOURS,
// by the daily cron and, as a backstop, the first time a page reads the table
// after that window.
//
// A failed read never changes a price: the stored rate stays exactly as it was.

import { revalidateTag } from 'next/cache';
import { getSettings, saveSettings } from './db.admin';
import { fetchCbeRates } from './cbe-rate';
import { CACHE_TAGS } from './data-cache';
import { RATE_CURRENCIES, BASE_CURRENCY } from './rates';

export const AUTO_RATE_HOURS = 12;
const HOUR_MS = 60 * 60 * 1000;

/** True when this row follows the Central Bank. A row with no flag is automatic. */
export function isAutoRow(entry) {
  if (!entry || typeof entry !== 'object') return true;
  return entry.auto !== false;
}

/** The rows that should be refreshed now, given what is stored. */
export function autoRowsDue(stored, now = Date.now()) {
  const table = stored && typeof stored === 'object' ? stored : {};
  return RATE_CURRENCIES.filter((code) => {
    if (code === BASE_CURRENCY) return false;
    const entry = table[code];
    if (!isAutoRow(entry)) return false;
    const updatedAt = entry && typeof entry === 'object' ? entry.updatedAt : null;
    const stamp = updatedAt ? new Date(updatedAt).getTime() : 0;
    if (!Number.isFinite(stamp) || stamp <= 0) return true;
    return now - stamp >= AUTO_RATE_HOURS * HOUR_MS;
  });
}

/**
 * Read CBE and write the automatic rows.
 * @param {{force?: boolean}} options force ignores the freshness window
 * @returns {Promise<{updated: string[], date?: string|null, skipped?: string, error?: string}>}
 */
export async function refreshManagedRates({ force = false } = {}) {
  let settings = null;
  try {
    settings = await getSettings();
  } catch (err) {
    return { updated: [], error: `settings unavailable: ${err?.message || err}` };
  }
  const stored = settings?.currencyRates && typeof settings.currencyRates === 'object'
    ? { ...settings.currencyRates }
    : {};

  const due = force
    ? RATE_CURRENCIES.filter((code) => code !== BASE_CURRENCY && isAutoRow(stored[code]))
    : autoRowsDue(stored);
  if (!due.length) return { updated: [], skipped: 'nothing due' };

  let fetched;
  try {
    fetched = await fetchCbeRates();
  } catch (err) {
    console.warn('[auto-rates] CBE read failed:', err?.message || err);
    return { updated: [], error: `CBE read failed: ${err?.message || err}` };
  }

  const now = new Date().toISOString();
  const next = { ...stored };
  const updated = [];
  for (const code of due) {
    const rate = Number(fetched.rates?.[code]);
    if (!(rate > 0)) continue;
    next[code] = {
      rate,
      updatedAt: now,
      auto: true,
      source: 'cbe',
      rateDate: fetched.date || null,
    };
    updated.push(code);
  }
  if (!updated.length) return { updated: [], error: 'CBE had no usable rate' };

  const saved = await saveSettings({ currencyRates: next });
  if (!saved) return { updated: [], error: 'could not save the rate' };
  revalidateTag(CACHE_TAGS.settings);
  return { updated, date: fetched.date || null };
}
