// Which refund path a booking takes, and the amount a refund may touch.
// Pure: no imports, so the rule can be tested on its own.

// Payment methods that actually captured money through a gateway. Everything
// else (cash, pay later, bank transfer, PayPal, and the simulated card flow)
// has nothing for a gateway to reverse.
export const GATEWAY_PAYMENTS = ['xpay'];

/** The amount actually captured for a booking, in EGP. */
export function capturedEgpOf(booking) {
  if (!booking) return 0;
  const direct = Number(booking.final_egp_amount ?? booking.finalEgpAmount ?? booking.egpAmount);
  if (Number.isFinite(direct) && direct > 0) return direct;
  return 0;
}

/**
 * 'gateway' when a refund call can reverse the money, 'manual' when he sends it
 * back himself. Never a gateway call without the reference that reverses it.
 */
export function refundRouteFor(booking) {
  const paymentType = String(booking?.paymentType || '').toLowerCase();
  const captured = capturedEgpOf(booking);
  if (!GATEWAY_PAYMENTS.includes(paymentType)) return 'manual';
  if (!String(booking?.xpayPaymentIntentId || '').trim()) return 'manual';
  if (!(captured > 0)) return 'manual';
  return 'gateway';
}
