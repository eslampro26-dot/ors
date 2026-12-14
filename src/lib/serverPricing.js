// Server-side price computation for bookings.
// Server-only: never import this from client components.
// Replicates the checkout pricing formula against canonical catalog data
// (trip/package documents + settings), so client-supplied amounts are never trusted.

import { getTripById, getPackageById, getSettings } from '@/lib/db.admin';
import { getTripTiers } from '@/lib/data';
import { calculateEgpSettlement } from '@/lib/currency';
import { unitPriceFor } from '@/lib/pricing';

const toNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const round2 = (n) => Math.round(n * 100) / 100;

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

  const [{ item, collection }, settings] = await Promise.all([
    resolveItem(itemId),
    getSettings(),
  ]);

  if (!item) {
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

  if (isHotel) {
    // ---- Hotel: the room's own stored nightly rate x nights ----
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

    const discountPercent = toNum(item.hotelDiscount);
    const discountedNightly = discountPercent > 0
      ? Math.round(unit.price * (1 - discountPercent / 100))
      : unit.price;
    basePrice = discountedNightly * nights;
    lines.push({
      kind: 'base',
      label: unit.label,
      unit: 'night',
      qty: nights,
      unitPrice: round2(discountedNightly),
      total: round2(basePrice),
    });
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

    const extraPersonTiers = Array.isArray(item.extraPersonTiers)
      ? item.extraPersonTiers.map(toNum).filter(n => n >= 0)
      : [];

    for (let p = 2; p <= travelers; p++) {
      let personRate;
      if (p === 2) {
        personRate = appPrice;
      } else {
        const tierIdx = p - 3;
        personRate = extraPersonTiers[tierIdx] !== undefined
          ? extraPersonTiers[tierIdx]
          : (extraPersonTiers.length > 0 ? extraPersonTiers[extraPersonTiers.length - 1] : appPrice);
      }
      adultsExtraTotal += personRate;
      lines.push({
        kind: 'person',
        label: unit?.label || 'Standard',
        unit: 'person',
        qty: 1,
        unitPrice: round2(personRate),
        total: round2(personRate),
      });
    }
  }

  const originalAmount = isHotel
    ? basePrice + childrenTotal + infantsTotal + extrasTotal
    : (travelers <= 1
        ? basePrice + childrenTotal + infantsTotal + extrasTotal
        : basePrice + adultsExtraTotal + childrenTotal + infantsTotal + extrasTotal);

  if (!Number.isFinite(originalAmount) || originalAmount <= 0) {
    return { ok: false, error: 'Could not compute a valid price for this item.' };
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
    originalAmount: round2(originalAmount),
    basePrice: round2(basePrice),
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

/**
 * The money a booking totals to, from the canonical pre-discount EUR amount.
 *
 * One implementation, used by the checkout quote and by the bookings route, so
 * the total shown on screen is the total persisted and charged. A promo code is
 * applied per room for a hotel and per traveller otherwise; a hotel booking then
 * carries 14% VAT.
 *
 * @param {Object} input
 * @param {number} input.originalAmount  pre-discount EUR total from computeBookingQuote
 * @param {boolean} input.isHotel
 * @param {number} [input.discountValue] validated promo value (percent or fixed)
 * @param {string} [input.discountType]  'percentage' | anything else for a fixed amount
 * @param {number} [input.travelers]
 * @returns {{originalAmount: number, discountAmount: number, afterDiscount: number, taxAmount: number, finalAmount: number, taxRate: number}}
 */
export function computeBookingTotals({ originalAmount, isHotel, discountValue = 0, discountType = 'fixed', travelers = 1 } = {}) {
  const original = round2(Math.max(0, toNum(originalAmount)));
  const value = toNum(discountValue);

  let discountAmount = 0;
  if (value > 0) {
    discountAmount = discountType === 'percentage'
      ? original * (value / 100)
      : value * (isHotel ? 1 : Math.max(1, toNum(travelers)));
    discountAmount = round2(Math.min(original, Math.max(0, discountAmount)));
  }

  const afterDiscount = round2(original - discountAmount);
  const taxRate = isHotel ? 0.14 : 0;
  const finalAmount = round2(afterDiscount * (1 + taxRate));
  const taxAmount = round2(finalAmount - afterDiscount);

  return { originalAmount: original, discountAmount, afterDiscount, taxAmount, finalAmount, taxRate };
}
