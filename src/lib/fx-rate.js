// EUR -> EGP rate for the "approx N EGP" line on prices. DISPLAY ONLY.
//
// The rate is refreshed once a day and kept: Next's data cache stores the last
// successful fetch, a per-instance last-good copy covers a cold start, and the
// site's own constant is the final fallback. A dead FX provider can never break
// a page or block a render.
//
// Charging is not affected: a booking is priced and charged in EUR by
// serverPricing.js, which never reads this module.
import { unstable_cache } from 'next/cache';
import { DEFAULT_EXCHANGE_RATES } from './currency';

export const FX_TAG = 'fx';
const REVALIDATE_SECONDS = 86400; // once a day is enough for an approximation
const TIMEOUT_MS = 4000;

// Primary: open.er-api.com (free, no key, daily update).
// Secondary: the fawazahmed0 currency API on jsDelivr (free, no key).
const PROVIDERS = [
  {
    url: 'https://open.er-api.com/v6/latest/EUR',
    pick: (d) => (d && d.rates && d.rates.EGP ? d.rates : null),
    updatedAt: (d) => d?.time_last_update_utc || null,
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json',
    pick: (d) => (d && d.eur && d.eur.egp ? d.eur : null),
    updatedAt: (d) => d?.date || null,
  },
];

function shape(raw) {
  return {
    EUR: 1.0,
    USD: Number((raw.USD || 1.08).toFixed(3)),
    GBP: Number((raw.GBP || 0.85).toFixed(3)),
    SAR: Number((raw.SAR || 4.05).toFixed(3)),
    EGP: Number(Number(raw.EGP).toFixed(2)),
  };
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, next: { revalidate: REVALIDATE_SECONDS } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function loadRates() {
  for (const provider of PROVIDERS) {
    try {
      const data = await fetchJson(provider.url);
      const raw = provider.pick(data);
      if (raw && Number(raw.EGP) > 0) {
        return { rates: shape(raw), provider: provider.url, providerUpdatedAt: provider.updatedAt(data) };
      }
    } catch (err) {
      console.warn('[fx-rate] provider failed:', provider.url, err?.message);
    }
  }
  throw new Error('every FX provider failed');
}

export const getFxRatesCached = unstable_cache(
  async () => ({ ...(await loadRates()), fetchedAt: new Date().toISOString() }),
  ['public:fx-rates'],
  { tags: [FX_TAG], revalidate: REVALIDATE_SECONDS }
);

/**
 * @returns {{rates: object, source: string, fetchedAt: string|null, stale: boolean}}
 */
export async function getExchangeRates() {
  const lastGood = globalThis.__orluxusFxLastGood;
  try {
    const fresh = await getFxRatesCached();
    globalThis.__orluxusFxLastGood = fresh;
    return { rates: fresh.rates, source: 'live', fetchedAt: fresh.fetchedAt, stale: false };
  } catch (err) {
    console.warn('[fx-rate] refresh failed:', err?.message);
    if (lastGood && lastGood.rates) {
      return { rates: lastGood.rates, source: 'last-good', fetchedAt: lastGood.fetchedAt, stale: true };
    }
    return { rates: DEFAULT_EXCHANGE_RATES, source: 'fallback', fetchedAt: null, stale: true };
  }
}
