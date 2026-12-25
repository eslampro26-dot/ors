// The currency table prices are shown from, and the rate bookings are charged at.
//
// A guest picks EUR, EGP or USD and every price is shown in that currency.
// Payments settle in EGP only, so the EGP row is not just a display rate: it is
// the rate the booking is charged at. The checkout quote, the bookings route and
// the storefront all read this one table, so the EGP figure the guest is shown
// at checkout is the figure the gateway is asked for.
//
// Each row carries the date it was last changed, so a surface can say how old
// the number it used is instead of implying a live market rate. The admin edits
// these in Settings; EUR is the base currency and stays fixed at 1.

export const BASE_CURRENCY = 'EUR';
export const SETTLEMENT_CURRENCY = 'EGP';
export const RATE_CURRENCIES = ['EUR', 'USD', 'EGP'];
export const CURRENCY_COOKIE = 'orluxus_currency';

// What the site used before the rates were editable. Used only when the admin
// has never saved a rate, or saved one that is not a usable number.
export const DEFAULT_RATES = { EUR: 1, USD: 1.08, EGP: 60.5 };

// A rate this old is still used. Refusing a sale because nobody touched a number
// would cost more than a slightly off-market conversion, and the checkout shows
// the date of the rate it applied. The admin panel flags it instead.
export const STALE_AFTER_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

function ageInDays(updatedAt) {
  if (!updatedAt) return null;
  const ts = new Date(updatedAt).getTime();
  if (!Number.isFinite(ts)) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / DAY_MS));
}

/**
 * One stored row, as the admin form saves it: { rate, updatedAt }.
 * A bare number is accepted too, so an older settings document still reads.
 */
function readEntry(raw, fallbackRate) {
  const stored = (raw && typeof raw === 'object') ? raw : { rate: raw };
  const rate = positive(stored.rate) || fallbackRate;
  const usedFallback = !positive(stored.rate);
  const updatedAt = typeof stored.updatedAt === 'string' && stored.updatedAt ? stored.updatedAt : null;
  // A row follows the Central Bank unless the operator turned that off; a rate
  // he types himself is saved with auto:false, so his override always wins.
  const auto = stored.auto !== false;
  const source = usedFallback ? 'default' : (stored.source === 'cbe' ? 'cbe' : 'admin');
  const rateDate = typeof stored.rateDate === 'string' && stored.rateDate ? stored.rateDate : null;
  return { rate, updatedAt, source, auto, rateDate };
}

/**
 * Normalise a settings document (or a partial one) into the full table.
 * @param {Object} raw settings.currencyRates
 * @returns {{rates: Object, updatedAt: Object, source: Object, ageDays: Object, stale: Object, settlement: string}}
 */
export function normalizeRates(raw) {
  const stored = (raw && typeof raw === 'object') ? raw : {};
  const rates = {};
  const updatedAt = {};
  const source = {};
  const ageDays = {};
  const stale = {};
  const auto = {};
  const rateDate = {};

  for (const code of RATE_CURRENCIES) {
    if (code === BASE_CURRENCY) {
      rates[code] = 1;
      updatedAt[code] = null;
      source[code] = 'base';
      ageDays[code] = 0;
      stale[code] = false;
      auto[code] = false;
      rateDate[code] = null;
      continue;
    }
    const entry = readEntry(stored[code], DEFAULT_RATES[code]);
    rates[code] = entry.rate;
    updatedAt[code] = entry.updatedAt;
    source[code] = entry.source;
    auto[code] = entry.auto;
    rateDate[code] = entry.rateDate;
    const age = ageInDays(entry.updatedAt);
    ageDays[code] = age;
    stale[code] = entry.source === 'default' || (age !== null && age > STALE_AFTER_DAYS);
  }

  return { rates, updatedAt, source, ageDays, stale, auto, rateDate, settlement: SETTLEMENT_CURRENCY };
}

/** The table for a settings document that has already been read. */
export function rateTableFromSettings(settings) {
  return normalizeRates(settings?.currencyRates);
}

/** The plain { CODE: rate } map the money helpers take. */
export function ratesOf(table) {
  return (table && table.rates) ? table.rates : { ...DEFAULT_RATES };
}

/** The admin form's own view of a row, for the settings page. */
export function adminRateRows(table) {
  return RATE_CURRENCIES.map((code) => ({
    code,
    rate: table?.rates?.[code] ?? DEFAULT_RATES[code],
    updatedAt: table?.updatedAt?.[code] || null,
    ageDays: table?.ageDays?.[code] ?? null,
    source: table?.source?.[code] || 'default',
    auto: Boolean(table?.auto?.[code]),
    rateDate: table?.rateDate?.[code] || null,
    stale: Boolean(table?.stale?.[code]),
    fixed: code === BASE_CURRENCY,
    settlement: code === SETTLEMENT_CURRENCY,
  }));
}
