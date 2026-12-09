import { getAdminDb } from './firebaseAdmin';

/**
 * Persist a payment-callback outcome to Firestore (`payment_events`).
 * Best-effort: a logging failure must never break the webhook response.
 */
export async function logPaymentEvent(entry) {
  try {
    const db = getAdminDb();
    if (!db) return;
    await db.collection('payment_events').add({
      gateway: entry.gateway || 'unknown',
      outcome: entry.outcome || 'ignored', // applied | ignored | rejected
      reason: entry.reason || null,
      orderId: entry.orderId || null,
      bookingId: entry.bookingId || null,
      sessionId: entry.sessionId || null,
      tranRef: entry.tranRef || null,
      amount: entry.amount ?? null,
      currency: entry.currency || null,
      expectedAmount: entry.expectedAmount ?? null,
      expectedCurrency: entry.expectedCurrency || null,
      detail: entry.detail || null,
      at: new Date().toISOString(),
    });
  } catch (e) {
    console.warn('[paymentLog] failed to persist event:', e.message);
  }
}
