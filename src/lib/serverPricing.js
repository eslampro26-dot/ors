import { normalizeGroupPricing, quoteGroup, validateGroupQuote } from '@/lib/groupPricing';
// Server-side price computation for bookings.
// Server-only: never import this from client components.
// Replicates the checkout pricing formula against canonical catalog data
// (trip/package documents + settings), so client-supplied amounts are never trusted.

import { getTripById, getPackageById, getSettings, getBoats } from '@/lib/db.admin';
import { boatPriceFor } from '@/lib/boats';
import { checkBookableDate } from '@/lib/availability';
import { getTripTiers } from '@/lib/data';
import { calculateEgpSettlement } from '@/lib/currency';
import { unitPriceFor } from '@/lib/pricing';
import { extraPersonPrices, personPricesFor } from '@/lib/personPricing';
import { priceStay, todayIn } from '@/lib/hotelPricing';

const toNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const round2 = (n) => Math.round(n * 100) / 100;

const DAY_MS = 24 * 60 * 60 * 1000;

function addDays(day, count) {
  const ts = Date.parse(`${day}T00:00:00Z`);
  return new Date(ts + count * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The dates a hotel stay is priced for.
 *
 * A hotel is priced by its calendar, so the stay dates are what the price is
 * computed from. Callers that only send a night count (an older link, an
 * internal caller) still get a priced stay: the count is laid out from today,
 * which is what the night count meant before dates existed.
 */
function resolveStayDates({ checkIn, checkOut, nights }) {
  const ci = String(checkIn || '').trim();
  const co = String(checkOut || '').trim();
  if (ci && co) return { checkIn: ci, checkOut: co };
  const start = ci || todayIn();
  return { checkIn: start, checkOut: addDays(start, Math.max(1, Math.floor(Number(nights) || 1))) };
}

/** Consecutive nights at one rate, so the checkout itemises periods, not nights. */
function groupNights(nights) {
  const groups = [];
  for (const night of nights || []) {
    const last = groups[groups.length - 1];
    if (last && last.rate === night.baseRate && last.periodId === night.periodId) last.qty += 1;
    else groups.push({ rate: night.baseRate, periodId: night.periodId, qty: 1 });
  }
  return groups;
}

// Mirrors the fallback addon catalog in checkout/page.js
const DEFAULT_CHECKOUT_ADDONS = [
  { id: 'guide', price: 25, unit: 'booking' },
  { id: 'lunch', price: 15, unit: 'person' },
  { id: 'transfer', price: 30, unit: 'booking' },
  { id: 'photos', price: 20, unit: 'booking' },
  { id: 'vip', price: 55, unit: 'booking' },
];

function isPerPersonAddon(addon) {
  const isTransfer = addon.id === 'transfer'
    || String(addon.nameEn || '').toLowerCase().includes('transfer')
    || String(addon.nameAr || '').includes('انتقال');
  if (isTransfer) return false;
  return addon.unit === 'person'
    || String(addon.nameEn || '').toLowerCase().includes('/ person')
    || String(addon.nameAr || '').includes('للفرد')
    || addon.id === 'lunch';
}

function computeExtras(extrasDetails, addons, travelers) {
  if (!Array.isArray(extrasDetails)) return [];
  const lines = [];
  for (const detail of extrasDetails) {
    const addon = addons.find(a => String(a.id) === String(detail?.id));
    if (!addon) continue; // unknown addon ids contribute nothing — cannot inflate price
    // Add-on prices are stored in euros - the number the admin typed is what
    // the customer pays. No conversion.
    const rate = toNum(addon.price);
    const perPerson = isPerPersonAddon(addon);
    const qty = perPerson ? travelers : 1;
    lines.push({
      id: String(addon.id),
      name: addon.nameEn || addon.nameAr || String(addon.id),
      unit: perPerson ? 'person' : 'booking',
      qty,
      rate: round2(rate),
      total: round2(rate * qty),
    });
  }
  return lines;
}

/**
 * Resolve a catalog item (trip or package/hotel) by its public id.
 * @returns {Promise<{item: object|null, collection: 'trips'|'packages'|null}>}
 */
async function resolveItem(itemId) {
  const idStr = String(itemId || '');
  if (!idStr) return { item: null, collection: null };

  // Read the one item that was asked for. The old version read the whole trips
  // and packages collections on every quote, which is what drained the daily
  // read quota; the resolved document is the same one, so pricing is unchanged.
  const trip = await getTripById(idStr);
  if (trip) return { item: trip, collection: 'trips' };

  const pkg = await getPackageById(idStr);
  if (pkg) return { item: pkg, collection: 'packages' };

  return { item: null, collection: null };
}

/**
 * May this item be booked on this date?
 *
 * One rule for the quote and the booking, so the price on screen and the record
 * that gets written can never disagree. Hotels are left alone: they have their own
 * check-in, check-out and stop-sale handling. A record with no availability set is
 * bookable every day, exactly as before.
 */
export async function checkBookingDate({ itemId, itemType, date } = {}) {
  const type = String(itemType || '').toLowerCase();
  if (type === 'hotel') return { ok: true, skipped: 'hotel' };
  if (!date) return { ok: true, skipped: 'no-date' };

  try {
    if (type === 'boat') {
      const boats = await getBoats();
      const boat = (boats || []).find((b) => String(b.id) === String(itemId) || String(b.slug) === String(itemId)) || null;
      if (!boat) return { ok: false, code: 'item-missing', reason: 'This boat is not available.' };
      return checkBookableDate(boat, date);
    }

    const { item } = await resolveItem(itemId);
    if (!item) return { ok: false, code: 'item-missing', reason: 'Booking item not found.' };
    return checkBookableDate(item, date);
  } catch (e) {
    // A read that fails must not open the door, but it must not close a service
    // that has no rules either: only refuse when the record cannot be read at all.
    return { ok: false, code: 'availability-unreadable', reason: 'The date could not be checked. Try again.' };
  }
}

/**
 * Price a boat on its own.
 *
 * The same rules apply whether the guest came through a departure or straight
 * from the boat's page: the boat carries the price, children and infants use the
 * boat's own prices, and a boat with no price is refused rather than sold at zero.
 */
export function boatQuote({
  boat,
  travelers = 1,
  children = 0,
  infants = 0,
  nights = 1,
  extrasLines = [],
  extrasTotal = 0,
  confirmationType = 'instant',
  collectPayment = 'before',
  boatId = '',
} = {}) {
  const priced = boatPriceFor({ boat, travelers, children, infants, nights });
  if (!priced.ok) {
    return { ok: false, code: priced.reason, error: 'This boat has no price yet. Set the price on the boat.' };
  }
  const lines = [{
    kind: 'adults',
    label: 'Adults',
    unit: 'person',
    qty: travelers,
    unitPrice: round2(priced.perPerson),
    total: round2(priced.adultsTotal),
  }];
  if (priced.childrenTotal > 0) {
    lines.push({ kind: 'children', label: 'Children', unit: 'person', qty: children, unitPrice: round2(toNum(boat.childPrice)), total: round2(priced.childrenTotal) });
  }
  if (priced.infantsTotal > 0) {
    lines.push({ kind: 'infants', label: 'Infants', unit: 'person', qty: infants, unitPrice: round2(toNum(boat.infantPrice)), total: round2(priced.infantsTotal) });
  }
  for (const extra of extrasLines) {
    lines.push({ kind: 'extra', id: extra.id, label: extra.name, unit: extra.unit, qty: extra.qty, unitPrice: extra.rate, total: extra.total });
  }
  const originalAmount = round2(priced.total + extrasTotal);
  if (!(originalAmount > 0)) {
    return { ok: false, code: 'boat-price-missing', error: 'This boat has no price yet.' };
  }
  return {
    ok: true,
    isHotel: false,
    pricingMode: 'boat',
    boatId,
    boatName: boat?.nameEn || boat?.nameAr || '',
    confirmationType,
    collectPayment,
    originalAmount,
    basePrice: round2(priced.adultsTotal),
    promotionDiscount: 0,
    appliedPromotions: [],
    stay: null,
    lines,
    unit: null,
    breakdown: {
      travelers, children, infants, nights: priced.nights,
      childPrice: round2(toNum(boat?.childPrice)), childPrice2: round2(toNum(boat?.childPrice)),
      infantPrice: round2(toNum(boat?.infantPrice)), extrasTotal: round2(extrasTotal),
      childrenTotal: round2(priced.childrenTotal), infantsTotal: round2(priced.infantsTotal), extrasLines,
      adultsExtraTotal: 0,
    },
  };
}

/**
 * Compute the canonical pre-discount amount (EUR) for a booking.
 *
 * @param {object} input
 * @param {string} input.itemId        - trip id or package/hotel item id (required)
 * @param {string} [input.itemType]    - 'trip' | 'hotel' | 'package'
 * @param {string} [input.tier]        - tier id for trips, room id for hotels
 * @param {string} [input.itemTier]    - package tier id for hotels (economy/business/vip)
 * @param {string} [input.category]    - catalog category for settings price lookups
 * @param {string} [input.occupancy]   - hotel: single|double|triple
 * @param {number} [input.nights]      - hotel: number of nights
 * @param {number} [input.travelers]
 * @param {number} [input.children]
 * @param {number} [input.infants]
 * @param {Array}  [input.extrasDetails]- [{id}] selected add-ons
 * @returns {Promise<{ok: boolean, error?: string, isHotel?: boolean,
 *   originalAmount?: number, basePrice?: number, breakdown?: object}>}
 */
export async function computeBookingQuote(input = {}) {
  const itemId = String(input.itemId || '').trim();
  if (!itemId) {
    return { ok: false, error: 'Missing item reference for price verification.' };
  }

  // A boat booked on its own has no package behind it, so it is resolved from the
  // boats rather than from the catalogue. Everything else resolves as before.
  const itemTypeIn = String(input.itemType || input.type || '').toLowerCase();
  const isBoatBooking = itemTypeIn === 'boat';

  const [{ item, collection }, settings] = isBoatBooking
    ? [{ item: null, collection: null }, await getSettings()]
    : await Promise.all([resolveItem(itemId), getSettings()]);

  if (!isBoatBooking && !item) {
    return { ok: false, error: 'Booking item not found.' };
  }

  const travelers = Math.max(1, Math.floor(toNum(input.travelers)) || 1);
  const children = Math.max(0, Math.floor(toNum(input.children)));
  const infants = Math.max(0, Math.floor(toNum(input.infants)));
  const tierId = String(input.tier || 'economy');
  const itemTierId = String(input.itemTier || tierId);
  const category = String(input.category || '');
  const occupancy = String(input.occupancy || 'double').toLowerCase();
  const nightsInput = toNum(input.nights);
  const nights = Math.max(1, Math.floor(nightsInput) || 1);

  const addons = (settings?.checkoutAddons?.length ? settings.checkoutAddons : DEFAULT_CHECKOUT_ADDONS);
  const extrasLines = computeExtras(input.extrasDetails, addons, travelers);
  const extrasTotal = extrasLines.reduce((sum, line) => sum + line.total, 0);

  // ---- A boat sold on its own, straight from its page ----
  if (isBoatBooking) {
    let boat = null;
    try {
      const boats = await getBoats();
      boat = (boats || []).find((x) => String(x.id) === itemId || String(x.slug) === itemId) || null;
    } catch (e) {
      return { ok: false, code: 'boat-unavailable', error: 'The boat could not be read.' };
    }
    if (!boat || boat.active === false) {
      return { ok: false, code: 'boat-unavailable', error: 'This boat is not available.' };
    }
    return boatQuote({
      boat,
      travelers,
      children,
      infants,
      nights,
      extrasLines,
      extrasTotal,
      boatId: String(boat.id || itemId),
    });
  }

  // Room rows may describe accommodation included in a package. Respect an
  // explicit catalog flag; keep legacy inference only for older records.
  const packageType = String(item.pkgId || '');
  const isNonHotelPackage = collection === 'packages' && (
    item.isHotel === false || packageType === 'nile-cruise' || packageType === 'beach'
  );
  const isHotel = !isNonHotelPackage && (input.itemType === 'hotel'
    || category === 'hotels'
    || (collection === 'packages' && (
      item.isHotel === true
      || (Array.isArray(item.hotelRooms) && item.hotelRooms.length > 0)
      || toNum(item.hotelDiscount) > 0
      || toNum(item.pricePerNight) > 0
    )));

  const resolvedCategory = category || (collection === 'packages' ? 'packages' : '');

  // ---- A departure that sails on a boat takes the boat's price ----
  // The boat carries the price (per person per trip, or per person per night).
  // A departure with no boat keeps its own price exactly as before. A linked
  // departure whose boat is missing, hidden or unpriced is refused here rather
  // than quietly falling back to the package price the customer never saw.
  const boatId = String(item.boatId || '').trim();
  if (boatId) {
    let boat = null;
    try {
      const boats = await getBoats();
      boat = (boats || []).find((x) => String(x.id) === boatId || String(x.slug) === boatId) || null;
    } catch (e) {
      return { ok: false, code: 'boat-unavailable', error: 'The boat for this departure could not be read.' };
    }
    if (!boat || boat.active === false) {
      return { ok: false, code: 'boat-unavailable', error: 'The boat for this departure is not available.' };
    }
    const nightsForBoat = Math.max(1, Math.floor(toNum(input.nights)) || toNum(item.nights) || 1);
    const quoted = boatQuote({
      boat,
      travelers,
      children,
      infants,
      nights: nightsForBoat,
      extrasLines,
      extrasTotal,
      confirmationType: String(item.confirmationType || 'instant'),
      collectPayment: String(item.collectPayment || 'before'),
      boatId,
    });
    if (!quoted.ok) {
      return { ...quoted, error: quoted.code === 'boat-unavailable' ? quoted.error : 'This departure has no boat price yet. Set the price on the boat.' };
    }
    return quoted;
  }

  // ---- Group-based per-person pricing (point 3) ----
  // A service with the switch on prices the whole party from its own table: one
  // rate per person for the band, decided by the party size in that band. Hotels
  // keep their room pricing, and a service without the switch falls through to
  // the per-person ladder below exactly as before.
  const groupConfig = isHotel ? null : normalizeGroupPricing(item, itemTierId);
  if (groupConfig) {
    const check = validateGroupQuote({ record: item, adults: travelers, children, infants, category: itemTierId });
    if (!check.ok) {
      return { ok: false, error: check.error, code: check.code };
    }
    const gq = quoteGroup({ record: item, adults: travelers, children, infants, category: itemTierId });
    const adultBand = gq.bands.find(b => b.key === 'adult');
    const childBand = gq.bands.find(b => b.key === 'child');
    const infantBand = gq.bands.find(b => b.key === 'infant');
    const groupBase = round2(adultBand.total);
    const groupChildrenTotal = round2(childBand.total);
    const groupInfantsTotal = round2(infantBand.total);
    const groupOriginal = round2(groupBase + groupChildrenTotal + groupInfantsTotal + extrasTotal);
    // A group table that prices this party at zero is not a refusal. The party
    // falls through to the normal per-person ladder below, exactly as the site
    // priced bookings before group pricing existed: a missing or half-filled
    // table must never make a service unbookable.
    if (Number.isFinite(groupOriginal) && groupOriginal > 0) {
      const groupLines = [{
        kind: 'adults',
        label: 'Adults',
        unit: 'person',
        qty: travelers,
        unitPrice: round2(adultBand.rate),
        total: groupBase,
      }];
      if (groupChildrenTotal > 0) {
        groupLines.push({
          kind: 'children',
          label: 'Children',
          unit: 'person',
          qty: children,
          unitPrice: round2(childBand.rate),
          total: groupChildrenTotal,
        });
      }
      if (groupInfantsTotal > 0) {
        groupLines.push({
          kind: 'infants',
          label: 'Infants',
          unit: 'person',
          qty: infants,
          unitPrice: round2(infantBand.rate),
          total: groupInfantsTotal,
        });
      }
      for (const extra of extrasLines) {
        groupLines.push({
          kind: 'extra',
          id: extra.id,
          label: extra.name,
          unit: extra.unit,
          qty: extra.qty,
          unitPrice: extra.rate,
          total: extra.total,
        });
      }
      return {
        ok: true,
        isHotel: false,
        pricingMode: 'group',
        confirmationType: String(item.confirmationType || 'instant'),
        collectPayment: String(item.collectPayment || 'before'),
        originalAmount: groupOriginal,
        basePrice: groupBase,
        promotionDiscount: 0,
        appliedPromotions: [],
        stay: null,
        lines: groupLines,
        unit: null,
        groupPricing: {
          passengers: gq.passengers,
          maxPerBooking: gq.maxPerBooking,
          capacityLeft: gq.capacityLeft,
          overCapacity: gq.overCapacity,
          bands: gq.bands,
        },
        breakdown: {
          travelers, children, infants, tierId, itemTierId, occupancy, nights,
          childPrice: round2(childBand.rate), childPrice2: round2(childBand.rate),
          infantPrice: round2(infantBand.rate), extrasTotal: round2(extrasTotal),
          childrenTotal: groupChildrenTotal, infantsTotal: groupInfantsTotal, extrasLines,
          adultsExtraTotal: 0,
        },
      };
    }
  }


  // ---- Per-person / child / infant prices (mirrors checkout/page.js) ----
  const tiers = getTripTiers(item);
  const activeTier = tiers.find(t => t.id === itemTierId) || tiers.find(t => t.id === tierId) || tiers[0];

  let childPrice = toNum(activeTier?.childPrice ?? item.childPrice);
  if (!childPrice && settings?.childPrices?.[resolvedCategory]?.[isHotel ? tierId : itemTierId] !== undefined) {
    childPrice = toNum(settings.childPrices[resolvedCategory][isHotel ? tierId : itemTierId]);
  }
  let childPrice2 = toNum(activeTier?.childPrice2 ?? item.childPrice2);
  if (!childPrice2) childPrice2 = childPrice;
  let infantPrice = toNum(activeTier?.infantPrice ?? item.infantPrice);
  if (!infantPrice && settings?.infantPrices?.[resolvedCategory]?.[isHotel ? tierId : itemTierId] !== undefined) {
    infantPrice = toNum(settings.infantPrices[resolvedCategory][isHotel ? tierId : itemTierId]);
  }

  const childrenTotal = children <= 0
    ? 0
    : (children === 1 ? childPrice : childPrice + (childPrice2 * (children - 1)));
  const infantsTotal = infantPrice * infants;

  // The unit price comes from lib/pricing, the same helper the card's from-price
  // and the detail page read. A card advertising "from 26" and a checkout line
  // at 26 therefore read one number from one place.
  // A hotel is priced by its rooms, never by the package-level tier price, so
  // the tier list is not offered to the helper for a hotel.
  const unit = unitPriceFor({
    tiers: isHotel ? null : tiers,
    record: item,
    optionId: tierId,
    fallbackId: itemTierId,
    occupancy,
  });

  let basePrice = 0;
  let adultsExtraTotal = 0;
  // Itemised lines for the checkout: what was bought, in what unit, at what
  // price. The totals below are sums of these lines, so the panel can show the
  // same arithmetic the server charged.
  const lines = [];

  let promotionDiscount = 0;
  let appliedPromotions = [];
  let stay = null;

  if (isHotel) {
    // ---- Hotel: the stay priced night by night by lib/hotelPricing ----
    // One engine prices every surface: the hotel page, the listing cards and
    // this quote. Each night takes its own pricing period's rate, a night
    // outside every period falls back to the room's own rate, and promotions
    // apply to the nights they cover.
    //
    // No invented room and no fallback to the package price: a room with no rate
    // for the chosen occupancy is rejected here rather than priced from
    // something else. Trips and packages keep their existing rule.
    if (!unit || unit.kind !== 'room' || !(unit.price > 0)) {
      return { ok: false, error: 'This room has no nightly rate for the selected occupancy.' };
    }

    // An explicit non-positive night count is a bad date range, not a one-night
    // stay. Reject it instead of silently charging one night.
    if (input.nights !== undefined && input.nights !== null && Math.floor(nightsInput) < 1) {
      return { ok: false, error: 'Check-out must be after check-in.' };
    }

    const dates = resolveStayDates({ checkIn: input.checkIn, checkOut: input.checkOut, nights });
    const priced = priceStay({
      record: item,
      roomId: unit.id,
      checkIn: dates.checkIn,
      checkOut: dates.checkOut,
      occupancy,
    });

    if (!priced.ok) {
      if (priced.reason === 'stop_sale') {
        const blocked = priced.blockedDates.map((b) => b.date).join(', ');
        return {
          ok: false,
          code: 'STOP_SALE',
          error: `These dates are not on sale for this room (${blocked}).`,
          blockedDates: priced.blockedDates,
        };
      }
      if (priced.reason === 'invalid_dates') {
        return { ok: false, error: 'Check-out must be after check-in.' };
      }
      return { ok: false, error: 'This room has no nightly rate for the selected occupancy.' };
    }

    promotionDiscount = priced.discountTotal;
    appliedPromotions = priced.appliedPromotions;
    stay = { checkIn: priced.checkIn, checkOut: priced.checkOut, nightCount: priced.nightCount };
    basePrice = priced.finalTotal;

    // One line per distinct rate, so a stay across two periods shows both
    // prices rather than an invented average.
    for (const group of groupNights(priced.nights)) {
      lines.push({
        kind: 'base',
        label: unit.label,
        unit: 'night',
        qty: group.qty,
        unitPrice: round2(group.rate),
        total: round2(group.rate * group.qty),
        periodId: group.periodId || null,
      });
    }
  } else {
    // ---- Trip / package item: tiered per-person pricing ----
    basePrice = toNum(unit?.price ?? item.price);
    // The stored displayPrice is not a discount. Separate promo codes are
    // applied to the canonical total by the booking service.
    if (basePrice <= 0) {
      return { ok: false, error: 'Item has no configured price.' };
    }
    lines.push({
      kind: 'base',
      label: unit?.label || 'Standard',
      names: unit?.names || null,
      unit: 'person',
      qty: 1,
      unitPrice: round2(basePrice),
      total: round2(basePrice),
    });

    const appParam = toNum(activeTier?.additionalPersonPrice ?? item.additionalPersonPrice);
    const additionalPersonPrice = appParam > 0 ? appParam : basePrice;

    // Settings fallback only when the tier/item carries no value at all
    let appPrice = additionalPersonPrice;
    if (appParam <= 0 && settings?.additionalPrices?.[resolvedCategory]?.[itemTierId] !== undefined) {
      const configured = toNum(settings.additionalPrices[resolvedCategory][itemTierId]);
      if (configured > 0) appPrice = configured;
    }

    // Every person in the party, each at the price their category gives that
    // person: 1st at the category price, 2nd at the category's extra-person
    // price, 3rd and beyond at the category's own list (falling back to the
    // record's shared list, then to the 2nd person's price). lib/personPricing
    // owns that order; this loop only turns the result into checkout lines.
    const personPrices = personPricesFor({
      travelers,
      basePrice,
      secondPersonPrice: appPrice,
      extraPrices: extraPersonPrices({ tier: activeTier, record: item }),
    });

    for (const { person, rate } of personPrices) {
      if (person === 1) continue; // the first person is the base line above
      adultsExtraTotal += rate;
      lines.push({
        kind: 'person',
        personNumber: person,
        label: unit?.label || 'Standard',
        unit: 'person',
        qty: 1,
        unitPrice: round2(rate),
        total: round2(rate),
      });
    }
  }

  const originalAmount = isHotel
    ? round2(basePrice + promotionDiscount + childrenTotal + infantsTotal + extrasTotal)
    : (travelers <= 1
        ? basePrice + childrenTotal + infantsTotal + extrasTotal
        : basePrice + adultsExtraTotal + childrenTotal + infantsTotal + extrasTotal);

  // Say what actually went wrong. A zero total means the catalogue holds no
  // price for this service in this category, so the guest is told that instead
  // of a vague failure they cannot act on.
  if (!Number.isFinite(originalAmount) || originalAmount <= 0) {
    const tierLabel = activeTier?.names?.en || activeTier?.id || itemTierId || 'this category';
    return {
      ok: false,
      code: 'no-price',
      error: basePrice > 0
        ? `The total for this booking works out at zero. Check the prices set for ${tierLabel} on this service.`
        : `This service has no price set for ${tierLabel} yet.`,
    };
  }

  if (childrenTotal > 0) {
    lines.push({
      kind: 'children',
      label: 'Children',
      unit: 'person',
      qty: children,
      unitPrice: round2(childrenTotal / children),
      total: round2(childrenTotal),
    });
  }
  if (infantsTotal > 0) {
    lines.push({
      kind: 'infants',
      label: 'Infants',
      unit: 'person',
      qty: infants,
      unitPrice: round2(infantPrice),
      total: round2(infantsTotal),
    });
  }
  for (const extra of extrasLines) {
    lines.push({
      kind: 'extra',
      id: extra.id,
      label: extra.name,
      unit: extra.unit,
      qty: extra.qty,
      unitPrice: extra.rate,
      total: extra.total,
    });
  }

  return {
    ok: true,
    isHotel,
    confirmationType: String(item.confirmationType || 'instant'),
    collectPayment: String(item.collectPayment || 'before'),
    originalAmount: round2(originalAmount),
    basePrice: round2(basePrice),
    promotionDiscount: round2(promotionDiscount),
    appliedPromotions,
    stay,
    lines,
    unit: unit ? { kind: unit.kind, id: unit.id, label: unit.label, unit: unit.unit, occupancy: unit.occupancy || null } : null,
    breakdown: {
      travelers, children, infants, tierId, itemTierId, occupancy, nights,
      childPrice: round2(childPrice), childPrice2: round2(childPrice2),
      infantPrice: round2(infantPrice), extrasTotal: round2(extrasTotal),
      childrenTotal: round2(childrenTotal), infantsTotal: round2(infantsTotal), extrasLines,
      adultsExtraTotal: round2(adultsExtraTotal),
    },
  };
}

/**
 * Compute the EGP settlement for a canonical EUR amount.
 *
 * The rate is the EGP row of the admin-managed currency table (lib/rates.js), so
 * the amount the checkout shows the guest is the amount the gateway is asked
 * for. Callers that already hold the table pass it in; otherwise the built-in
 * rates apply.
 *
 * @param {number} amountEur
 * @param {Object} [rates] { EUR, USD, EGP } map
 */
export function computeEgpSettlement(amountEur, rates) {
  return calculateEgpSettlement(toNum(amountEur), 'EUR', rates);
}

// The money a booking totals to now lives in lib/bookingTotals.js, a pure
// module with no imports, so it can be unit-tested on its own. Re-exported here
// because every caller already imports it from this module.
export { computeBookingTotals } from './bookingTotals.js';
