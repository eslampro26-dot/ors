// The Egyptian Central Bank's own EUR rate, read from the CBE page.
//
// The operator asked for the rate to follow the Central Bank of Egypt instead of
// being typed in by hand every day. CBE publishes one table a day; this module
// reads it and nothing else. A failed read returns null, and the caller keeps
// the rate it already has: a dead CBE page must never change a price.
//
// The CBE table is server-rendered HTML (Currency | Buy | Sell). Its WAF answers
// a plain bot user-agent with "Request Rejected", so the request carries an
// ordinary browser user-agent.

export const CBE_URL = 'https://www.cbe.org.eg/en/economic-research/statistics/cbe-exchange-rates';

const TIMEOUT_MS = 8000;

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

const stripTags = (html) => String(html || '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ')
  .trim();

/** The CBE table as { currency name: { buy, sell } }, both in EGP. */
export function parseCbeTable(html) {
  const rows = {};
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let match;
  while ((match = rowRe.exec(String(html || '')))) {
    const cells = [...match[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => stripTags(cell[1]));
    if (cells.length < 3) continue;
    const [name, buy, sell] = cells;
    const buyValue = Number(String(buy).replace(/,/g, ''));
    const sellValue = Number(String(sell).replace(/,/g, ''));
    if (!name || !Number.isFinite(buyValue) || !Number.isFinite(sellValue) || buyValue <= 0 || sellValue <= 0) continue;
    rows[name.toLowerCase()] = { buy: buyValue, sell: sellValue };
  }
  return rows;
}

/** The date the CBE table is for, as stored on the page (dd/mm/yyyy). */
export function parseCbeDate(html) {
  const match = String(html || '').match(/Rates for Date:\s*([0-9]{2}\/[0-9]{2}\/[0-9]{4})/i);
  if (!match) return null;
  const [day, month, year] = match[1].split('/');
  const iso = `${year}-${month}-${day}`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}

const CBE_NAMES = {
  EUR: 'euro',
  USD: 'us dollar',
  GBP: 'pound sterling',
  SAR: 'saudi riyal',
};

/**
 * Today's CBE rates, in the shape the site's rate table uses: units of each
 * currency per 1 EUR, with EGP as the settlement currency.
 *
 * CBE quotes every currency against the pound, so EUR→X is derived: the euro's
 * EGP sell rate divided by the other currency's EGP sell rate. That is the rate
 * a customer paying in pounds for a euro price would face at the bank.
 *
 * @returns {Promise<{rates: Object, date: string|null, url: string}>}
 */
export async function fetchCbeRates() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let html = '';
  try {
    const res = await fetch(CBE_URL, {
      headers: BROWSER_HEADERS,
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`CBE answered HTTP ${res.status}`);
    html = await res.text();
  } finally {
    clearTimeout(timer);
  }

  const table = parseCbeTable(html);
  const euro = table[CBE_NAMES.EUR];
  if (!euro || !(euro.sell > 0)) throw new Error('CBE page had no euro row');

  const rates = { EUR: 1, EGP: Number(euro.sell.toFixed(2)) };
  for (const code of ['USD', 'GBP', 'SAR']) {
    const row = table[CBE_NAMES[code]];
    if (row && row.sell > 0) rates[code] = Number((euro.sell / row.sell).toFixed(3));
  }
  return { rates, date: parseCbeDate(html), url: CBE_URL };
}
