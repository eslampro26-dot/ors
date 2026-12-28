// Paying after the admin accepts a request.
//
// Never charge before the answer. When a service is set to collect after the
// answer, accepting the request moves the booking to awaiting payment, freezes
// the amount that was quoted, and sends the customer a link that pays that
// booking and nothing else. The webhook confirms it when the money lands; if it
// never does, the booking simply waits — nothing cancels it on its own.
//
// Pure module: no imports, so the rules can be tested on their own.

export const AWAITING_PAYMENT = 'pending_payment';

/** Does this booking pay after the answer? */
export function paysAfterAccept(booking) {
  return String(booking?.collectPayment || 'before') === 'after';
}

/**
 * What accepting a request does: a pay-after booking waits for payment, every
 * other request is confirmed straight away.
 */
export function acceptOutcome(booking) {
  return paysAfterAccept(booking) ? AWAITING_PAYMENT : 'confirmed';
}

/**
 * The amount frozen at acceptance. A later edit to the service, the promo code
 * or the exchange rate cannot move it.
 */
export function frozenAmountOf(booking) {
  if (!booking) return { eur: 0, egp: 0 };
  const eur = Number(booking.frozenTotalEur ?? booking.finalAmount);
  const egp = Number(booking.frozenEgp ?? booking.final_egp_amount);
  return {
    eur: Number.isFinite(eur) && eur > 0 ? Math.round(eur * 100) / 100 : 0,
    egp: Number.isFinite(egp) && egp > 0 ? Math.round(egp * 100) / 100 : 0,
  };
}

/** The fields written onto the booking when the request is accepted. */
export function acceptanceFields(booking, at = new Date().toISOString()) {
  const amount = frozenAmountOf(booking);
  return {
    acceptedAt: at,
    frozenTotalEur: amount.eur,
    frozenEgp: amount.egp,
    paymentDueAt: paysAfterAccept(booking) ? at : null,
  };
}

const PAYABLE_FROM = ['requested', 'pending_payment'];

/**
 * Can this booking still be paid? A confirmed, completed, cancelled or declined
 * booking is not payable again, and a link cannot pay the same booking twice.
 */
export function canPayBooking(booking) {
  if (!booking) return { ok: false, reason: 'not-found' };
  const status = String(booking.statusCode || '').toLowerCase();
  if (['confirmed', 'completed', 'cancelled', 'declined'].includes(status)) {
    return { ok: false, reason: 'already-settled' };
  }
  if (String(booking.paymentStatus || '').toLowerCase() === 'paid') {
    return { ok: false, reason: 'already-paid' };
  }
  if (status && !PAYABLE_FROM.includes(status)) {
    return { ok: false, reason: 'not-payable' };
  }
  return { ok: true };
}

/** The link the customer receives once the request is accepted. */
export function payLinkFor(booking, siteUrl = 'https://www.orluxus.com') {
  const ref = encodeURIComponent(String(booking?.txId || booking?.id || '').trim());
  const base = String(siteUrl || '').replace(/\/+$/, '');
  return `${base}/booking-confirmation?ref=${ref}&pay=1`;
}

/** How long a booking has been waiting for its payment, in hours. */
export function waitingHours(booking, now = Date.now()) {
  const from = Date.parse(String(booking?.acceptedAt || booking?.paymentDueAt || ''));
  if (!Number.isFinite(from)) return null;
  return Math.max(0, Math.round(((now - from) / 3600000) * 10) / 10);
}
