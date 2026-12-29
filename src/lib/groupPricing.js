// Group-based per-person pricing (point 3).
//
// A service can price by group size: one price per person for the whole party,
// decided by how many people are in that age band. 8 adults at the 8-person
// rung pay the same price each (8 x 53), not a ladder of different prices.
//
// Each age band (adult / child / infant) has its own mode:
//   free  — no charge
//   fixed — one price per person, whatever the party size
//   group — the band's own table: party size -> price per person
// and a booking's total is the sum of the bands.
//
// The existing per-person ladder (1st, 2nd, 3rd, 4th person at their own
// prices) is untouched: this module only runs when a record has
// groupPricing.enabled === true, and the checkout keeps using the old rules
// everywhere else.
//
// Pure module: no imports, so the rules can be unit-tested on their own.

export const GROUP_BANDS = ['adult', 'child', 'infant'];
export const GROUP_MODES = ['free', 'fixed', 'group'];

const toNum = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const toCount = (value) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// A table row is {size, price}; blanks and text from an old save are dropped
// rather than turned into a price of zero.
function cleanTable(table) {
  return (Array.isArray(table) ? table : [])
    .map((row) => {
      if (!row || typeof row !== 'object') return null;
      const size = toCount(row.size ?? row.people ?? row.count);
      const raw = row.price ?? row.rate;
      const price = raw === '' || raw === null || raw === undefined ? NaN : Number(raw);
      if (!size || !Number.isFinite(price) || price < 0) return null;
      return { size, price };
    })
    .filter(Boolean)
    .sort((a, b) => a.size - b.size);
}

function cleanBand(band) {
  const mode = GROUP_MODES.includes(String(band?.mode || '').toLowerCase())
    ? String(band.mode).toLowerCase()
    : 'fixed';
  const fixedRaw = band?.fixedPrice;
  const fixed = fixedRaw === '' || fixedRaw === null || fixedRaw === undefined ? 0 : Math.max(0, toNum(fixedRaw));
  return { mode, fixedPrice: fixed, table: cleanTable(band?.table) };
}

/**
 * Whether one band can actually price a person.
 *
 * A free band is a real price (nothing), but it cannot price a party on its
 * own, so only a band that yields a positive rate counts. A group band with no
 * rows, or rows whose prices are all zero, has not been filled in yet.
 */
function bandHasUsableRate(band) {
  if (!band) return false;
  if (band.mode === 'group') return (band.table || []).some((row) => row.price > 0);
  if (band.mode === 'fixed') return band.fixedPrice > 0;
  return false;
}

/**
 * The stored group-pricing configuration, normalised, or null when the record
 * does not use it. Callers must treat null as "use the existing pricing".
 *
 * Two fallbacks live here, and both exist so a half-filled table can never make
 * a service unbookable:
 *   - a category with no usable adult table falls back to the shared table;
 *   - when neither has one, this returns null and the normal per-person ladder
 *     prices the booking exactly as it did before group pricing existed.
 */
export function normalizeGroupPricing(record, category = '') {
  const raw = record?.groupPricing;
  if (!raw || typeof raw !== 'object') return null;
  if (raw.enabled !== true) return null;

  // A service sold in the three categories can carry its own table per category.
  // The category the customer booked wins when it has a table; otherwise the one
  // table above prices the party, which is exactly the behaviour before
  // per-category tables existed. A service without the three categories never
  // reads them.
  const key = String(category || '').trim().toLowerCase();
  const perCategory = record?.enableTiers === true && raw.categories && typeof raw.categories === 'object'
    ? raw.categories[key]
    : null;

  const sources = [];
  if (perCategory && typeof perCategory === 'object' && perCategory.enabled !== false && perCategory.bands) {
    sources.push(perCategory);
  }
  sources.push(raw);

  for (const source of sources) {
    const bands = {};
    for (const bandKey of GROUP_BANDS) bands[bandKey] = cleanBand(source.bands?.[bandKey]);
    // No usable adult rate means this table cannot price anybody. Skip it and
    // let the next source try, rather than pricing the party at zero.
    if (!bandHasUsableRate(bands.adult)) continue;
    const max = toCount(source.maxPerBooking ?? raw.maxPerBooking);
    return {
      enabled: true,
      perCategory: source !== raw,
      maxPerBooking: max || 0, // 0 = no limit
      bands,
    };
  }

  return null;
}

/**
 * The per-person price for one band at a given party size.
 *
 * The row used is the largest table size that is not bigger than the party: 8
 * people on a table with 7 and 9 uses the 7 row. A party smaller than the first
 * row pays the first row's price, and a party bigger than the last row pays the
 * last row's price, so a group always has a defined price and the bigger the
 * group the cheaper it gets, never the other way round.
 */
export function groupRateFor(band, count) {
  const people = toCount(count);
  if (!band || people <= 0) return 0;
  if (band.mode === 'free') return 0;
  if (band.mode === 'fixed') return band.fixedPrice;
  const table = band.table || [];
  if (!table.length) return band.fixedPrice;
  let chosen = table[0];
  for (const row of table) {
    if (row.size <= people) chosen = row;
    else break;
  }
  return chosen.price;
}

/**
 * What a booking costs under group pricing.
 *
 * @param {Object} input
 * @param {Object} input.record the service document
 * @param {number} [input.adults]
 * @param {number} [input.children]
 * @param {number} [input.infants]
 * @returns {null|{bands:Array<{key:string,count:number,mode:string,rate:number,total:number}>,
 *   passengers:number,total:number,maxPerBooking:number,overCapacity:boolean,capacityLeft:number|null}}
 */
export function quoteGroup({ record, adults = 0, children = 0, infants = 0, category = '' } = {}) {
  const config = normalizeGroupPricing(record, category);
  if (!config) return null;

  const counts = { adult: toCount(adults), child: toCount(children), infant: toCount(infants) };
  const bands = [];
  let total = 0;
  let passengers = 0;

  for (const key of GROUP_BANDS) {
    const count = counts[key];
    const band = config.bands[key];
    const rate = groupRateFor(band, count);
    const bandTotal = Math.round(rate * count * 100) / 100;
    bands.push({ key, count, mode: band.mode, rate, total: bandTotal });
    total += bandTotal;
    passengers += count;
  }

  const max = config.maxPerBooking;
  return {
    bands,
    passengers,
    total: Math.round(total * 100) / 100,
    maxPerBooking: max,
    overCapacity: max > 0 ? passengers > max : false,
    capacityLeft: max > 0 ? Math.max(0, max - passengers) : null,
  };
}

/**
 * The server-side check before a booking is accepted. The browser disables the
 * plus button at the limit, but the limit is enforced here too, because the
 * browser is not a security boundary.
 *
 * @returns {{ok:boolean, code?:string, error?:string}}
 */
export function validateGroupQuote({ record, adults = 0, children = 0, infants = 0, category = '' } = {}) {
  const quote = quoteGroup({ record, adults, children, infants, category });
  if (!quote) return { ok: true }; // service does not use group pricing
  if (quote.passengers < 1) {
    return { ok: false, code: 'no-passengers', error: 'At least one traveller is required' };
  }
  if (quote.overCapacity) {
    return {
      ok: false,
      code: 'over-capacity',
      error: `This booking allows at most ${quote.maxPerBooking} travellers in total; ${quote.passengers} were selected`,
    };
  }
  return { ok: true };
}

/**
 * The public "from" price under group pricing: the cheapest per-person rate the
 * table can reach, so a card never advertises a price the checkout will not
 * charge. Null when the record does not use group pricing.
 */
export function lowestGroupRate(record, category = '') {
  const config = normalizeGroupPricing(record, category);
  if (!config) return null;
  let lowest = null;
  for (const key of GROUP_BANDS) {
    const band = config.bands[key];
    if (band.mode === 'free') continue;
    const candidates = band.mode === 'group' && band.table.length
      ? band.table.map((row) => row.price)
      : [band.fixedPrice];
    for (const price of candidates) {
      if (!(price > 0)) continue;
      if (lowest === null || price < lowest) lowest = price;
    }
  }
  return lowest;
}
