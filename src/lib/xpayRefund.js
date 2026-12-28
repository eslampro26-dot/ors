import { getXPayKey } from './xpay';

// Refunds through xPay.
//
// Only xPay captures real money on this site today, so it is the only gateway
// with an automatic refund. The rule the admin asked for: an on-request booking
// that was paid up front and is then marked unavailable is refunded in full,
// once, and the result is written onto the booking. A refusal or an error is
// reported back, never retried in a loop.

const XPAY_API_BASE = 'https://api.xpay.app';

/**
 * Refund a captured xPay payment in full.
 *
 * @param {Object} input
 * @param {string} input.paymentIntentId the pi_… stored when the payment was confirmed
 * @param {number} input.amountEgp the amount to refund, in EGP
 * @param {string} [input.reason]
 * @returns {Promise<{ok:boolean, refundId?:string, status?:string, error?:string, skipped?:string}>}
 */
export async function refundXPayPayment({ paymentIntentId, amountEgp, reason = 'requested_by_customer' }) {
  const id = String(paymentIntentId || '').trim();
  if (!id) {
    return { ok: false, skipped: 'no-payment-intent', error: 'No xPay payment reference is stored on this booking' };
  }
  const amount = Number(amountEgp);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, skipped: 'no-amount', error: 'The booking has no captured amount to refund' };
  }

  let apiKey = '';
  try {
    apiKey = await getXPayKey();
  } catch {
    apiKey = process.env.XPAY_API_KEY || '';
  }
  if (!apiKey) {
    return { ok: false, error: 'xPay is not configured' };
  }

  try {
    const res = await fetch(`${XPAY_API_BASE}/refunds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({
        paymentIntentId: id,
        // xPay refunds in the smallest unit, like the charge it reverses.
        amount: Math.round(amount * 100),
        reason,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = data?.error?.message || data?.message || `xPay refused the refund (HTTP ${res.status})`;
      return { ok: false, error: String(message).slice(0, 400) };
    }

    const status = String(data?.status || 'pending');
    return {
      ok: true,
      refundId: String(data?.id || ''),
      status,
    };
  } catch (e) {
    return { ok: false, error: String(e?.message || 'The refund call failed').slice(0, 400) };
  }
}

/** The amount actually captured for a booking, in EGP. */
export function capturedEgpOf(booking) {
  if (!booking) return 0;
  const direct = Number(booking.final_egp_amount ?? booking.finalEgpAmount ?? booking.egpAmount);
  if (Number.isFinite(direct) && direct > 0) return direct;
  return 0;
}
