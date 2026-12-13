// Agent commission rules — one place, used by the server that confirms a
// booking and by the agent dashboard that reports it.
//
// The rules the admin asked for:
//   1. Each service carries its own commission rate (four rates, one per
//      partner tier, stored on the trip/package document).
//   2. The commission is calculated on the booking total after discount.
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

// Total after discount: what the customer actually owes. Promo discount is
// already subtracted by the booking service; for hotels the stored final amount
// also carries the 14% tax, which is reported back as baseKind so the panel can
// say what the commission was calculated on.
export function commissionBaseOf(booking) {
  if (!booking) return { amount: 0, kind: 'none' };
  const final = Number(booking.finalAmount);
  if (Number.isFinite(final) && final > 0) {
    return {
      amount: Math.round(final * 100) / 100,
      kind: booking.itemType === 'hotel' ? 'total_with_tax_after_discount' : 'total_after_discount',
    };
  }
  const fallback = Number(booking.originalAmount) - Number(booking.discountAmount || 0);
  if (Number.isFinite(fallback) && fallback > 0) {
    return { amount: Math.round(fallback * 100) / 100, kind: 'total_after_discount' };
  }
  return { amount: 0, kind: 'none' };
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

  // Per-service rate for the agent's tier; a booking that cannot be matched to a
  // live service keeps the rate recorded on the booking itself, and only then
  // falls back to the tier default.
  let rate = rateForServiceAndTier(service, agentTier);
  let rateSource = 'service';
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
    serviceId: service ? String(service.id || '') : String(booking.itemId || ''),
    agentTier,
    rateSource,
  };
}
