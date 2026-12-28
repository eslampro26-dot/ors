// Agent commission rules — one place, used by the server that confirms a
// booking and by the agent dashboard that reports it.
//
// The rules the admin asked for:
//   1. Each service carries its own commission rate (four rates, one per
//      partner tier, stored on the trip/package document).
//   2. The commission is calculated on the booking total after discount and
//      without the tax the checkout charged.
//   3. The rate is the one that applied when the booking was confirmed, so a
//      later tier change or a price edit cannot rewrite a settled commission.
//
// Nothing here reads the database: the caller passes the booking, the service
// catalogue and the agent, so the same maths can be tested on its own.

export const TIER_ORDER = ['bronze', 'silver', 'gold', 'platinum'];

// Used only when a service document carries no rate for that tier. They match
// the defaults the admin form fills in.
export const DEFAULT_TIER_RATES = { bronze: 10, silver: 15, gold: 20, platinum: 25 };

// A booking is "confirmed" in either language the panel writes.
export const CONFIRMED_STATUSES = ['confirmed', 'مؤكد'];

export function isConfirmedStatus(status) {
  return CONFIRMED_STATUSES.includes(String(status || '').trim().toLowerCase());
}

export function normalizeTier(raw) {
  const value = String(raw || '').trim().toLowerCase();
  if (TIER_ORDER.includes(value)) return value;
  if (value === 'ذهبي' || value === 'gold') return 'gold';
  if (value === 'فضي' || value === 'silver') return 'silver';
  if (value === 'بلاتيني' || value === 'platinum') return 'platinum';
  return 'bronze';
}

export function tierIndexOf(raw) {
  return TIER_ORDER.indexOf(normalizeTier(raw)) + 1;
}

// The service a booking belongs to: by id first, then by the stored service
// name (older bookings only carry a title).
export function resolveServiceForBooking(booking, services) {
  if (!booking) return null;
  const list = Array.isArray(services) ? services.filter(Boolean) : [];
  const ids = [booking.itemId, booking.tripId]
    .map((v) => (v === undefined || v === null ? '' : String(v).trim()))
    .filter(Boolean);
  for (const id of ids) {
    const found = list.find((s) => String(s.id) === id || (s.firestoreDocId && String(s.firestoreDocId) === id));
    if (found) return found;
  }
  const name = String(booking.service || '').trim().toLowerCase();
  if (!name) return null;
  const base = name.split(' - ')[0].trim();
  return list.find((s) => {
    const titles = [s.titleEn, s.titleAr, s.title]
      .map((t) => String(t || '').trim().toLowerCase())
      .filter(Boolean);
    return titles.some((t) => t === name || t === base || name.includes(t) || (base && t.includes(base)));
  }) || null;
}

// The hotel tax the checkout adds, as a rate of the after-discount subtotal.
// The booking route applies the same rule and stores the euro amount it charged.
export const HOTEL_TAX_RATE = 0.14;

/**
 * The tax actually charged on a booking, and where that number came from.
 * New bookings carry `taxAmount`, written by the booking route from the same
 * quote the customer paid. A booking confirmed before that field existed is
 * derived with the checkout's own rule (hotels only, 14% of the after-discount
 * subtotal) and reported as derived, so the panel can say so instead of
 * presenting a reconstructed figure as recorded.
 * @returns {{amount:number, source:'stored'|'derived_from_checkout_rule'|'none'}}
 */
export function taxAmountOf(booking) {
  if (!booking) return { amount: 0, source: 'none' };
  const stored = Number(booking.taxAmount);
  const hasStored = booking.taxAmount !== undefined && booking.taxAmount !== null && booking.taxAmount !== ''
    && Number.isFinite(stored) && stored >= 0;
  if (hasStored) return { amount: Math.round(stored * 100) / 100, source: 'stored' };

  // No stored tax: only a hotel booking carries one, at the checkout's own rate.
  // A non-hotel booking is charged no tax, so its total is already the base.
  if (booking.itemType === 'hotel') {
    const original = Number(booking.originalAmount);
    const discount = Number(booking.discountAmount || 0);
    const afterDiscount = Math.round(((Number.isFinite(original) ? original : 0) - (Number.isFinite(discount) ? discount : 0)) * 100) / 100;
    if (afterDiscount > 0) {
      return {
        amount: Math.round(afterDiscount * HOTEL_TAX_RATE * 100) / 100,
        source: 'derived_from_checkout_rule',
      };
    }
  }
  return { amount: 0, source: 'none' };
}

// The commission base: what the customer paid after discount, without the tax
// the checkout charged. Tax is collected for the state, not earned by the
// service, so it never carries commission.
export function commissionBaseOf(booking) {
  if (!booking) return { amount: 0, kind: 'none', taxAmount: 0, taxSource: 'none' };
  const tax = taxAmountOf(booking);
  const final = Number(booking.finalAmount);
  if (Number.isFinite(final) && final > 0) {
    return {
      amount: Math.max(0, Math.round((final - tax.amount) * 100) / 100),
      kind: tax.amount > 0 ? 'total_after_discount_excl_tax' : 'total_after_discount',
      taxAmount: tax.amount,
      taxSource: tax.source,
    };
  }
  const fallback = Number(booking.originalAmount) - Number(booking.discountAmount || 0);
  if (Number.isFinite(fallback) && fallback > 0) {
    return {
      amount: Math.round(fallback * 100) / 100,
      kind: 'total_after_discount',
      taxAmount: tax.amount,
      taxSource: tax.source,
    };
  }
  return { amount: 0, kind: 'none', taxAmount: tax.amount, taxSource: tax.source };
}

// The three price categories a service can sell in. A booking carries the one
// the customer picked in `tier`; older records may say "standard".
export const SERVICE_CATEGORIES = ['economy', 'business', 'vip'];

export function categoryOfBooking(booking) {
  const raw = String(booking?.tier || booking?.category || '').trim().toLowerCase();
  if (raw === 'business') return 'business';
  if (raw === 'vip') return 'vip';
  return 'economy';
}

/**
 * The rate for one category and one agent tier, when the service sells in the
 * three categories and carries a matrix for them. Returns null otherwise, so the
 * caller falls back to the single per-service rate exactly as before.
 * @returns {number|null}
 */
export function rateForServiceCategoryTier(service, tier, category) {
  if (!service || service.enableTiers !== true) return null;
  const matrix = service.commissionByTier;
  if (!matrix || typeof matrix !== 'object') return null;
  const list = matrix[category];
  if (!Array.isArray(list)) return null;
  const raw = list[tierIndexOf(tier) - 1];
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function rateForServiceAndTier(service, tier) {
  if (!service) return null;
  const index = tierIndexOf(tier);
  const key = `commissionTier${index}`;
  const raw = service[key];
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Commission for one booking.
 * @returns {null | {rate:number, amount:number, base:number, baseKind:string,
 *   serviceId:string, agentTier:string, rateSource:string}}
 */
export function computeBookingCommission({ booking, services, agent }) {
  if (!booking || !booking.agentId) return null;
  const base = commissionBaseOf(booking);
  if (!(base.amount > 0)) return null;

  const service = resolveServiceForBooking(booking, services);
  const agentTier = normalizeTier(agent?.tier);
  const category = categoryOfBooking(booking);

  // A service that sells in the three categories carries four rates per
  // category; that matrix wins for the category the customer booked. Without it
  // the single per-service rate applies, then the rate recorded on the booking,
  // then the tier default.
  let rate = rateForServiceCategoryTier(service, agentTier, category);
  let rateSource = rate === null ? 'service' : 'service-category';
  if (rate === null) {
    rate = rateForServiceAndTier(service, agentTier);
  }
  if (rate === null) {
    const stored = Number(booking.serviceCommissionRate);
    if (Number.isFinite(stored) && stored >= 0) {
      rate = stored;
      rateSource = 'booking';
    } else {
      rate = DEFAULT_TIER_RATES[agentTier];
      rateSource = 'tier-default';
    }
  }

  return {
    rate,
    amount: Math.round(base.amount * (rate / 100) * 100) / 100,
    base: base.amount,
    baseKind: base.kind,
    taxAmount: base.taxAmount,
    taxSource: base.taxSource,
    baseSource: base.taxSource,
    serviceId: service ? String(service.id || '') : String(booking.itemId || ''),
    agentTier,
    category,
    rateSource,
  };
}
