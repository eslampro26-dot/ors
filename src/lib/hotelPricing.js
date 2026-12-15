// Date-based hotel pricing: pricing periods, promotions, stop-sale.
//
// One pure module: no imports, no Firestore, no clock of its own. The server
// quote (lib/serverPricing.js), the hotel page and the admin's price calendar
// all call the same functions, so the card, the detail page and the amount
// charged cannot drift apart.
//
// The 14% hotel tax is NOT applied here. It stays in
// serverPricing.computeBookingTotals, which taxes the after-discount subtotal,
// so the tax is still charged from one place.
//
// Money is EUR. A date is a calendar day in the hotel's own timezone
// ('YYYY-MM-DD'), never an instant: days are counted in UTC so a stay never
// gains or loses a night across a DST change. The arrival night is charged and
// the departure night is not.

const OCCUPANCY_FIELDS = { single: 'priceSingle', double: 'priceDouble', triple: 'priceTriple' };
const DAY_MS = 24 * 60 * 60 * 1000;

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
};

/** 'YYYY-MM-DD' to a UTC midnight timestamp, or null when it is not a real date. */
export function dayToNumber(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ts = Date.UTC(year, month - 1, day);
  const date = new Date(ts);
  // Rejects 2027-02-30 and friends, which Date.UTC would roll into March.
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return ts;
}

/** A UTC midnight timestamp back to 'YYYY-MM-DD'. */
export function numberToDay(ts) {
  return new Date(ts).toISOString().slice(0, 10);
}

/** Today's date in the hotel's timezone, as 'YYYY-MM-DD'. */
export function todayIn(timeZone = 'Africa/Cairo') {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** The occupancy a rate is read for; anything unknown is a double room. */
export function normaliseOccupancy(value) {
  const key = String(value || 'double').toLowerCase();
  return OCCUPANCY_FIELDS[key] ? key : 'double';
}

/** The nightly rate a holder (room or period) carries for one occupancy. */
export function rateOf(holder, occupancy) {
  const field = OCCUPANCY_FIELDS[normaliseOccupancy(occupancy)];
  return positive(holder?.[field]);
}

/**
 * The nights a stay covers, oldest first. The departure day is not a night.
 * @returns {string[]|null} null when either date is invalid or checkout is not after checkin
 */
export function nightsBetween(checkIn, checkOut) {
  const from = dayToNumber(checkIn);
  const to = dayToNumber(checkOut);
  if (from === null || to === null || to <= from) return null;
  const nights = [];
  for (let ts = from; ts < to; ts += DAY_MS) nights.push(numberToDay(ts));
  return nights;
}

// ---------------------------------------------------------------------------
// Records: what a hotel document carries
// ---------------------------------------------------------------------------

function roomsOf(record) {
  return Array.isArray(record?.hotelRooms) ? record.hotelRooms.filter(Boolean) : [];
}

function periodsOf(record) {
  return (Array.isArray(record?.pricingPeriods) ? record.pricingPeriods : [])
    .filter((period) => period && period.enabled !== false);
}

function stopSalesOf(record) {
  return (Array.isArray(record?.stopSales) ? record.stopSales : [])
    .filter((sale) => sale && sale.enabled !== false);
}

/**
 * The promotions a hotel currently sells under.
 *
 * The panel's older whole-hotel percent (`hotelDiscount`) is read as one
 * hotel-wide promotion, so no hotel has to be re-entered when the new pricing
 * screen ships. It applies only while the record carries no promotions of its
 * own: once he saves a promotion list, that list is the whole truth.
 */
export function promotionsOf(record) {
  const listed = Array.isArray(record?.promotions) ? record.promotions.filter(Boolean) : [];
  if (listed.length) return listed;
  const legacy = positive(record?.hotelDiscount);
  if (!legacy) return [];
  return [{
    id: 'legacy_hotel_discount',
    name: 'Hotel discount (legacy field)',
    scope: 'hotel',
    type: 'percent',
    value: legacy,
    enabled: true,
    stackable: false,
    legacy: true,
    openEnded: true,
  }];
}

/** The enabled pricing periods that belong to one room category. */
export function periodsForRoom(record, roomId) {
  return periodsOf(record).filter((period) => String(period.roomId ?? '') === String(roomId ?? ''));
}

/**
 * The period a night falls in, or null when no period covers it.
 * Validation forbids overlapping periods for the same room; if data written
 * before validation ever overlaps, the latest-starting period wins.
 */
export function periodForNight(periods, night) {
  const day = dayToNumber(night);
  if (day === null) return null;
  let found = null;
  for (const period of periods) {
    const from = dayToNumber(period.from);
    const to = dayToNumber(period.to);
    if (from === null || to === null || day < from || day > to) continue;
    if (!found || from >= dayToNumber(found.from)) found = period;
  }
  return found;
}

/** The nightly rate for one night: its period's rate, else the room's own rate. */
export function baseRateForNight({ record, room, roomId, night, occupancy }) {
  const period = periodForNight(periodsForRoom(record, roomId), night);
  if (period) {
    const rate = rateOf(period, occupancy);
    if (rate > 0) return { rate, source: 'period', periodId: String(period.id || ''), period };
  }
  return { rate: rateOf(room, occupancy), source: 'room', periodId: null, period: null };
}

// ---------------------------------------------------------------------------
// Stop sale
// ---------------------------------------------------------------------------

/**
 * The nights a stop sale blocks, with the sale that blocks each one.
 * A sale blocks the hotel (`scope: 'hotel'`) or one room category
 * (`scope: 'room'`). It reopens by itself when its last date passes: nothing
 * is written and no job has to run.
 * @returns {Array<{date: string, saleId: string, reason: string}>}
 */
export function blockedNights({ record, roomId, nights }) {
  const list = Array.isArray(nights) ? nights : [];
  const sales = stopSalesOf(record);
  const blocked = [];
  for (const night of list) {
    const day = dayToNumber(night);
    if (day === null) continue;
    for (const sale of sales) {
      const scope = String(sale.scope || 'hotel');
      if (scope === 'room' && String(sale.roomId ?? '') !== String(roomId ?? '')) continue;
      if (scope !== 'room' && scope !== 'hotel') continue;
      const from = dayToNumber(sale.from);
      const to = dayToNumber(sale.to);
      if (from === null || to === null || day < from || day > to) continue;
      blocked.push({ date: night, saleId: String(sale.id || ''), reason: String(sale.reason || '') });
      break;
    }
  }
  return blocked;
}

// ---------------------------------------------------------------------------
// Promotions
// ---------------------------------------------------------------------------

/**
 * Does this promotion cover this night?
 *
 * A promotion has up to three windows, and all of them have to hold:
 *   - when it is on sale (validFrom/validTo, compared with today),
 *   - which stays it applies to (stayFrom/stayTo, compared with the night),
 *   - a list of exact dates (dates), when it only covers those.
 * `minNights` compares against the length of the whole stay, not one night.
 */
export function promotionCoversNight(promo, { night, nights, roomId, today }) {
  if (!promo || promo.enabled === false) return false;

  const scope = String(promo.scope || 'hotel');
  if (scope === 'room') {
    if (String(promo.roomId ?? '') !== String(roomId ?? '')) return false;
  } else if (scope !== 'hotel') {
    return false;
  }

  const day = dayToNumber(night);
  if (day === null) return false;

  const stayFrom = dayToNumber(promo.stayFrom);
  const stayTo = dayToNumber(promo.stayTo);
  if (stayFrom !== null && day < stayFrom) return false;
  if (stayTo !== null && day > stayTo) return false;

  const dates = (Array.isArray(promo.dates) ? promo.dates : [])
    .map(dayToNumber)
    .filter((n) => n !== null);
  if (dates.length && !dates.includes(day)) return false;

  const todayDay = dayToNumber(today ?? todayIn());
  if (todayDay !== null) {
    const validFrom = dayToNumber(promo.validFrom);
    const validTo = dayToNumber(promo.validTo);
    if (validFrom !== null && todayDay < validFrom) return false;
    if (validTo !== null && todayDay > validTo) return false;
  }

  const minNights = Math.floor(Number(promo.minNights) || 0);
  if (minNights > 0 && (Array.isArray(nights) ? nights.length : 0) < minNights) return false;

  return true;
}

/**
 * What one promotion takes off one night, never more than the night costs.
 *
 * The legacy whole-hotel percentage (`hotelDiscount`) is the one exception: the
 * checkout has always rounded a discounted night to a whole euro, and existing
 * bookings, invoices and the price the guest was shown all carry that number.
 * So that field keeps its old arithmetic exactly, and every new promotion
 * carries cents like the rest of the catalogue.
 */
export function promotionAmountForNight(promo, baseRate) {
  const rate = positive(baseRate);
  const value = Number(promo?.value);
  if (!(rate > 0) || !Number.isFinite(value) || value <= 0) return 0;
  if (promo.legacy === true && String(promo.type) === 'percent') {
    const discounted = Math.min(rate, Math.round(rate * (1 - value / 100)));
    return round2(rate - discounted);
  }
  const raw = promo.type === 'percent' ? rate * (value / 100) : value;
  return round2(Math.min(rate, raw));
}

/**
 * What a set of already-applicable promotions takes off one night.
 *
 * A promotion that cannot be combined (`stackable: false`) applies on its own:
 * the best single one wins and nothing else is taken off that night. Only when
 * no such promotion applies do the combinable ones stack, percentages first
 * (each on the night's own rate) and then fixed amounts on what is left.
 * The night never goes below zero.
 *
 * @returns {{applied: Array<{id: string, name: string, type: string, value: number, amount: number}>, price: number, discount: number}}
 */
export function promotionsForNight({ baseRate, applicable = [] }) {
  const rate = positive(baseRate);
  if (!(rate > 0)) return { applied: [], price: 0, discount: 0 };

  const combinable = applicable.filter((promo) => promo.stackable === true);
  const exclusive = applicable.filter((promo) => promo.stackable !== true);

  let chosen;
  if (exclusive.length) {
    // One only: the biggest single reduction for this night. A tie keeps the
    // first in the panel's order, so the same data always prices the same.
    chosen = [exclusive.reduce((best, promo) => (
      promotionAmountForNight(promo, rate) > promotionAmountForNight(best, rate) ? promo : best
    ))];
  } else {
    chosen = [...combinable].sort((a, b) => (
      (String(a.type) === 'percent' ? 0 : 1) - (String(b.type) === 'percent' ? 0 : 1)
    ));
  }

  let remaining = rate;
  const applied = [];
  for (const promo of chosen) {
    // A percentage is read against the night's own rate; a fixed amount comes
    // off whatever is still there, so two fixed offers cannot overdraw a night.
    const basis = String(promo.type) === 'percent' ? rate : remaining;
    const amount = promotionAmountForNight(promo, basis);
    if (!(amount > 0)) continue;
    applied.push({
      id: String(promo.id || ''),
      name: String(promo.name || ''),
      type: String(promo.type || 'percent'),
      value: Number(promo.value) || 0,
      amount,
    });
    remaining = round2(Math.max(0, remaining - amount));
  }

  return { applied, price: remaining, discount: round2(rate - remaining) };
}

/**
 * One night of one stay: its rate, where that rate came from, and the offers
 * that applied. Shared by the stay quote and the card's from-price so the two
 * can never read a different number for the same night.
 */
function priceOneNight({ record, room, roomId, night, nights, occupancy, promotions, today }) {
  const base = baseRateForNight({ record, room, roomId, night, occupancy });
  const applicable = promotions.filter((promo) => promotionCoversNight(promo, {
    night, nights, roomId, today,
  }));
  const priced = promotionsForNight({ baseRate: base.rate, applicable });
  return {
    date: night,
    baseRate: base.rate,
    periodId: base.periodId,
    rateSource: base.source,
    promotions: priced.applied,
    discount: priced.discount,
    price: priced.price,
  };
}

// ---------------------------------------------------------------------------
// The engine
// ---------------------------------------------------------------------------

/**
 * Price one stay.
 *
 * @param {Object} input
 * @param {Object} input.record      the hotel document: hotelRooms, pricingPeriods, promotions, stopSales, hotelDiscount
 * @param {string} input.roomId      the room category being booked
 * @param {string} input.checkIn     'YYYY-MM-DD'
 * @param {string} input.checkOut    'YYYY-MM-DD'
 * @param {string} [input.occupancy] single | double | triple
 * @param {string} [input.today]     'YYYY-MM-DD', the day the offer window is judged from
 * @returns {Object} see the shape below
 */
export function priceStay({ record, roomId, checkIn, checkOut, occupancy = 'double', today } = {}) {
  const occ = normaliseOccupancy(occupancy);
  const nights = nightsBetween(checkIn, checkOut);
  if (!nights) {
    return { ok: false, reason: 'invalid_dates', currency: 'EUR', nights: [], originalTotal: 0, discountTotal: 0, finalTotal: 0, appliedPromotions: [], blockedDates: [] };
  }

  const room = roomsOf(record).find((r) => String(r.id) === String(roomId));
  if (!room) {
    return { ok: false, reason: 'room_not_found', currency: 'EUR', nights: [], originalTotal: 0, discountTotal: 0, finalTotal: 0, appliedPromotions: [], blockedDates: [] };
  }

  const blocked = blockedNights({ record, roomId, nights });
  const todayKey = today || todayIn();
  const promotions = promotionsOf(record);

  const priced = [];
  const missingRate = [];
  const appliedById = new Map();
  const promotionsById = new Map(promotions.map((promo) => [String(promo.id || ''), promo]));

  for (const night of nights) {
    const nightPriced = priceOneNight({
      record, room, roomId, night, nights, occupancy: occ, promotions, today: todayKey,
    });

    if (!(nightPriced.baseRate > 0)) missingRate.push(night);

    for (const promo of nightPriced.promotions) {
      const seen = appliedById.get(promo.id);
      if (seen) {
        seen.amount = round2(seen.amount + promo.amount);
        seen.nights.push(night);
      } else {
        const source = promotionsById.get(promo.id) || {};
        appliedById.set(promo.id, {
          id: promo.id,
          name: promo.name,
          type: promo.type,
          value: promo.value,
          scope: String(source.scope || 'hotel'),
          roomId: source.roomId ? String(source.roomId) : null,
          amount: promo.amount,
          nights: [night],
        });
      }
    }

    priced.push({
      ...nightPriced,
      blocked: blocked.some((block) => block.date === night),
    });
  }

  const originalTotal = round2(priced.reduce((sum, night) => sum + night.baseRate, 0));
  const discountTotal = round2(priced.reduce((sum, night) => sum + night.discount, 0));
  const finalTotal = round2(Math.max(0, originalTotal - discountTotal));

  const result = {
    ok: blocked.length === 0 && missingRate.length === 0,
    reason: blocked.length ? 'stop_sale' : (missingRate.length ? 'no_rate' : null),
    currency: 'EUR',
    roomId: String(room.id),
    roomName: room.nameEn || room.name || room.nameAr || 'Room',
    occupancy: occ,
    checkIn: nights[0],
    checkOut: numberToDay(dayToNumber(nights[nights.length - 1]) + DAY_MS),
    nightCount: nights.length,
    nights: priced,
    originalTotal,
    discountTotal,
    finalTotal,
    appliedPromotions: [...appliedById.values()].sort((a, b) => b.amount - a.amount),
    blockedDates: blocked,
    missingRateDates: missingRate,
  };
  return result;
}

/**
 * The cheapest night this room can be sold at, for a card's "from" price.
 *
 * Every rate the room can carry is probed on a date it really applies: its own
 * default rate today, and each enabled pricing period on its first date that is
 * still ahead (a period that has already ended cannot be sold, so it is not
 * counted). Each probe goes through the same promotions as a real booking, so a
 * card never advertises a price the checkout would refuse.
 *
 * A minimum-nights offer is not counted here, because a "from" price has to be
 * a price one night can be booked at. A stop sale is ignored on purpose: it is
 * temporary, and hiding a hotel from its card for two weeks would cost more
 * than a from-price that is briefly unavailable at that price.
 *
 * @param {Object} input
 * @param {Object} input.record
 * @param {string} input.roomId
 * @param {string} [input.occupancy]
 * @param {string} [input.today]
 * @returns {number} the lowest nightly price after promotions, or 0
 */
export function lowestNightlyPrice({ record, roomId, occupancy = 'double', today } = {}) {
  const room = roomsOf(record).find((r) => String(r.id) === String(roomId));
  if (!room) return 0;

  const occ = normaliseOccupancy(occupancy);
  const todayKey = today || todayIn();
  const todayDay = dayToNumber(todayKey);
  const promotions = promotionsOf(record);

  const probes = [];
  const roomRate = rateOf(room, occ);
  if (roomRate > 0) probes.push({ rate: roomRate, night: todayKey });

  for (const period of periodsForRoom(record, roomId)) {
    const rate = rateOf(period, occ);
    if (!(rate > 0)) continue;
    const from = dayToNumber(period.from);
    const to = dayToNumber(period.to);
    if (from === null || to === null) continue;
    const start = todayDay === null ? from : Math.max(from, todayDay);
    if (start > to) continue; // already over: nothing left to sell in it
    probes.push({ rate, night: numberToDay(start) });
  }

  let lowest = 0;
  for (const probe of probes) {
    const applicable = promotions.filter((promo) => promotionCoversNight(promo, {
      night: probe.night, nights: [probe.night], roomId, today: todayKey,
    }));
    const { price } = promotionsForNight({ baseRate: probe.rate, applicable });
    if (price > 0 && (lowest === 0 || price < lowest)) lowest = price;
  }
  return round2(lowest);
}

// ---------------------------------------------------------------------------
// Validation: what the admin screen will call before it saves
// ---------------------------------------------------------------------------

const error = (code, field, message) => ({ code, field, message });

/**
 * Validate a pricing period.
 * @param {Object} period {roomId, from, to, priceSingle, priceDouble, priceTriple}
 * @param {Object} [context] {periods, roomIds, ignoreId}
 * @returns {{ok: boolean, errors: Array<{code: string, field: string, message: string}>}}
 */
export function validatePeriod(period, { periods = [], roomIds = null, ignoreId = null } = {}) {
  const errors = [];
  if (!period || typeof period !== 'object') return { ok: false, errors: [error('missing_period', '', 'No period was given.')] };

  const roomId = String(period.roomId ?? '').trim();
  if (!roomId) errors.push(error('missing_room', 'roomId', 'Choose the room category this period prices.'));
  else if (Array.isArray(roomIds) && roomIds.length && !roomIds.map(String).includes(roomId)) {
    errors.push(error('unknown_room', 'roomId', 'That room category does not belong to this hotel.'));
  }

  const from = dayToNumber(period.from);
  const to = dayToNumber(period.to);
  if (from === null || to === null) errors.push(error('invalid_range', 'from', 'Both dates are required, as YYYY-MM-DD.'));
  else if (to < from) errors.push(error('invalid_range', 'to', 'The end date cannot be before the start date.'));

  const rates = ['priceSingle', 'priceDouble', 'priceTriple'].map((field) => Number(period[field]));
  if (rates.some((n) => Number.isFinite(n) && n < 0)) {
    errors.push(error('invalid_rate', 'price', 'A nightly rate cannot be negative.'));
  }
  if (!rates.some((n) => Number.isFinite(n) && n > 0)) {
    errors.push(error('invalid_rate', 'price', 'Give at least one nightly rate for this period.'));
  }

  if (from !== null && to !== null && to >= from) {
    const clash = periods.find((other) => {
      if (!other || other.enabled === false) return false;
      if (ignoreId !== null && String(other.id) === String(ignoreId)) return false;
      if (String(other.roomId ?? '') !== roomId) return false;
      const otherFrom = dayToNumber(other.from);
      const otherTo = dayToNumber(other.to);
      if (otherFrom === null || otherTo === null) return false;
      return from <= otherTo && to >= otherFrom;
    });
    if (clash) {
      errors.push(error(
        'overlap',
        'from',
        `This period overlaps "${clash.label || clash.id || 'another period'}" (${clash.from} to ${clash.to}).`,
      ));
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Validate a promotion.
 *
 * A promotion must end. "No end" is the one shape that quietly discounts a
 * hotel forever, so it is refused unless the caller explicitly allows it for a
 * record that predates this rule.
 *
 * @param {Object} promo
 * @param {Object} [context] {roomIds, allowOpenEnded}
 */
export function validatePromotion(promo, { roomIds = null, allowOpenEnded = false } = {}) {
  const errors = [];
  if (!promo || typeof promo !== 'object') return { ok: false, errors: [error('missing_promotion', '', 'No promotion was given.')] };

  const scope = String(promo.scope || '');
  if (scope !== 'hotel' && scope !== 'room') {
    errors.push(error('missing_scope', 'scope', 'Choose whether the offer is for the whole hotel or one room category.'));
  }
  if (scope === 'room') {
    const roomId = String(promo.roomId ?? '').trim();
    if (!roomId) errors.push(error('missing_room', 'roomId', 'Choose the room category this offer applies to.'));
    else if (Array.isArray(roomIds) && roomIds.length && !roomIds.map(String).includes(roomId)) {
      errors.push(error('unknown_room', 'roomId', 'That room category does not belong to this hotel.'));
    }
  }

  const type = String(promo.type || '');
  if (type !== 'percent' && type !== 'fixed') {
    errors.push(error('invalid_type', 'type', 'Choose a percentage or a fixed amount.'));
  }

  const value = Number(promo.value);
  if (!Number.isFinite(value) || value <= 0) {
    errors.push(error('invalid_value', 'value', 'The discount must be more than zero.'));
  } else if (type === 'percent' && value > 100) {
    errors.push(error('invalid_value', 'value', 'A percentage cannot be more than 100.'));
  }

  const validFrom = dayToNumber(promo.validFrom);
  const validTo = dayToNumber(promo.validTo);
  const stayFrom = dayToNumber(promo.stayFrom);
  const stayTo = dayToNumber(promo.stayTo);
  const dates = (Array.isArray(promo.dates) ? promo.dates : []).map(dayToNumber).filter((n) => n !== null);

  if (promo.validFrom && validFrom === null) errors.push(error('invalid_date', 'validFrom', 'That is not a valid date.'));
  if (promo.validTo && validTo === null) errors.push(error('invalid_date', 'validTo', 'That is not a valid date.'));
  if (promo.stayFrom && stayFrom === null) errors.push(error('invalid_date', 'stayFrom', 'That is not a valid date.'));
  if (promo.stayTo && stayTo === null) errors.push(error('invalid_date', 'stayTo', 'That is not a valid date.'));

  if (validFrom !== null && validTo !== null && validTo < validFrom) {
    errors.push(error('invalid_window', 'validTo', 'The offer cannot end before it starts.'));
  }
  if (stayFrom !== null && stayTo !== null && stayTo < stayFrom) {
    errors.push(error('invalid_window', 'stayTo', 'The stay window cannot end before it starts.'));
  }

  const hasEnd = validTo !== null || stayTo !== null || dates.length > 0;
  if (!hasEnd && !allowOpenEnded) {
    errors.push(error('no_end', 'validTo', 'Give the offer an end: a last sale date, a last stay date, or the exact dates it covers.'));
  }

  const minNights = Number(promo.minNights);
  if (promo.minNights !== undefined && promo.minNights !== null && promo.minNights !== '') {
    if (!Number.isFinite(minNights) || minNights < 0 || Math.floor(minNights) !== minNights) {
      errors.push(error('min_nights_invalid', 'minNights', 'The minimum number of nights must be a whole number.'));
    } else if (minNights > 0) {
      const window = stayFrom !== null && stayTo !== null
        ? Math.round((stayTo - stayFrom) / DAY_MS) + 1
        : (dates.length ? dates.length : null);
      if (window !== null && minNights > window) {
        errors.push(error('min_nights_exceeds_window', 'minNights', `The offer asks for ${minNights} nights but its window only holds ${window}.`));
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Validate a stop sale. Dates are required: an open-ended stop sale is what the
 * `enabled` switch is for, so an accidental empty range cannot close a hotel.
 */
export function validateStopSale(sale, { roomIds = null } = {}) {
  const errors = [];
  if (!sale || typeof sale !== 'object') return { ok: false, errors: [error('missing_stop_sale', '', 'No stop sale was given.')] };

  const scope = String(sale.scope || '');
  if (scope !== 'hotel' && scope !== 'room') {
    errors.push(error('missing_scope', 'scope', 'Choose the whole hotel or one room category.'));
  }
  if (scope === 'room') {
    const roomId = String(sale.roomId ?? '').trim();
    if (!roomId) errors.push(error('missing_room', 'roomId', 'Choose the room category to stop selling.'));
    else if (Array.isArray(roomIds) && roomIds.length && !roomIds.map(String).includes(roomId)) {
      errors.push(error('unknown_room', 'roomId', 'That room category does not belong to this hotel.'));
    }
  }

  const from = dayToNumber(sale.from);
  const to = dayToNumber(sale.to);
  if (from === null || to === null) errors.push(error('invalid_range', 'from', 'Both dates are required, as YYYY-MM-DD.'));
  else if (to < from) errors.push(error('invalid_range', 'to', 'The end date cannot be before the start date.'));

  return { ok: errors.length === 0, errors };
}
