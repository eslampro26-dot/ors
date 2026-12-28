import { getXPaySession } from '@/lib/xpay';
import { updateBookingStatus, getBookings, recordXPayPaymentRef } from '@/lib/db.admin';
import { sendBookingEmailServer } from '@/lib/serverEmail';
import { noStoreJson } from '@/lib/apiHeaders';
import { logPaymentEvent } from '@/lib/paymentLog';
import { verifyXPaySignature } from '@/lib/xpaySignature';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';

export const dynamic = 'force-dynamic';

// XPay sessions are always created in EGP; amountTotal is in piastres.
// Compare in major units against the booking's stored EGP total — the
// booking's settlement currency — not just the raw piastres value.
const amountMatchesBooking = (session, booking) => {
  if (!booking) return true; // no booking to compare against — handled by caller policy
  const sessionCurrency = String(session.currency || 'EGP').toUpperCase();
  if (sessionCurrency !== 'EGP') return false; // we only ever charge EGP
  const expectedEgp = Number(booking.final_egp_amount ?? booking.finalEgpAmount);
  const paidEgp = Number(session.amountTotal) / 100;
  if (!Number.isFinite(expectedEgp) || expectedEgp <= 0) return true;
  if (!Number.isFinite(paidEgp) || paidEgp <= 0) return false;
  return Math.abs(paidEgp - expectedEgp) <= 1; // 1 EGP tolerance
};

const findBookingForSession = (bookings, session, sessionId) => {
  const orderId = session?.metadata?.orderId;
  return (bookings || []).find(b =>
    (orderId && (b.id === orderId || String(b.id).includes(orderId))) ||
    b.txId === sessionId ||
    (!orderId && (b.id === sessionId || b.txId === sessionId))
  );
};

const confirmPaidSession = async (session, sessionId) => {
  const orderId = session?.metadata?.orderId;
  const bookingId = orderId || sessionId;

  const allBookings = await getBookings();
  const matchedBooking = findBookingForSession(allBookings, session, sessionId);

  // Never confirm a payment whose charged amount does not match the booking.
  if (matchedBooking && !amountMatchesBooking(session, matchedBooking)) {
    const paidEgp = Number(session.amountTotal) / 100;
    const expectedEgp = Number(matchedBooking.final_egp_amount ?? matchedBooking.finalEgpAmount);
    console.error('[XPay Webhook] Amount mismatch — refusing to confirm.', {
      sessionId, orderId, paidEgp, expectedEgp, currency: session.currency
    });
    await logPaymentEvent({
      gateway: 'xpay', outcome: 'rejected', reason: 'amount_mismatch',
      orderId, sessionId, bookingId: matchedBooking.id,
      amount: paidEgp, currency: session.currency || 'EGP',
      expectedAmount: expectedEgp, expectedCurrency: 'EGP',
    });
    return { confirmed: false, reason: 'amount_mismatch', matchedBooking };
  }

  // The refund API reverses a payment by its payment intent, so keep it.
  const paymentIntentId = typeof session?.paymentIntent === 'string'
    ? session.paymentIntent
    : (session?.paymentIntent?.id || '');
  if (paymentIntentId) {
    await recordXPayPaymentRef(matchedBooking?.id || orderId || bookingId, paymentIntentId).catch(() => false);
  }

  if (orderId) {
    await updateBookingStatus(orderId, 'Confirmed');
  } else if (matchedBooking?.id) {
    await updateBookingStatus(matchedBooking.id, 'Confirmed');
  }

  const emailTarget = matchedBooking || {
    id: bookingId,
    customer: session.customerDetails?.name || session.metadata?.customerName || 'Valued Guest',
    customerName: session.customerDetails?.name || session.metadata?.customerName || 'Valued Guest',
    email: session.customerDetails?.email || session.metadata?.customerEmail,
    phone: session.customerDetails?.phone || session.metadata?.customerPhone,
    service: session.metadata?.productName || 'ORLUXUS Travel Excursion',
    serviceName: session.metadata?.productName || 'ORLUXUS Travel Excursion',
    status: 'Confirmed',
    paymentType: 'xpay',
    txId: sessionId,
    finalAmount: session.amountTotal ? (session.amountTotal / 100) : 0,
    currency: session.currency || 'EGP'
  };

  let emailSent = false;
  if (emailTarget.email) {
    try {
      const emailRes = await sendBookingEmailServer({
        ...emailTarget,
        status: 'Confirmed',
        paymentType: 'xpay',
        txId: sessionId || emailTarget.txId,
        serviceName: emailTarget.service || emailTarget.serviceName,
        customerName: emailTarget.customer || emailTarget.customerName,
        finalAmount: matchedBooking?.finalAmount || emailTarget.finalAmount
      });
      emailSent = !!emailRes?.success;
    } catch (mailErr) {
      console.error('[XPay Webhook] Failed to send email confirmation:', mailErr);
    }
  }

  return { confirmed: true, emailSent, matchedBooking };
};

const extractSessionId = (body) => {
  const candidates = [
    body?.id,
    body?.session_id,
    body?.data?.id,
    body?.data?.object?.id,
    body?.object?.id,
    body?.checkout?.session?.id
  ];
  return candidates.map(v => (typeof v === 'string' ? v.trim() : '')).find(v => v.startsWith('cs_')) || null;
};

export async function POST(request) {
  try {
    // Per-IP limit before any outbound gateway call — every request below
    // can trigger a server-to-server XPay API fetch.
    const ip = getClientIp(request);
    const rateCheck = await checkRateLimit(ip, 'xpay-webhook', 60, 60 * 1000);
    if (!rateCheck.allowed) {
      await logPaymentEvent({ gateway: 'xpay', outcome: 'rejected', reason: 'rate_limited' });
      return noStoreJson({ received: true, result: 'rejected', reason: 'rate_limited' }, { status: 429 });
    }

    // Read the raw body — the HMAC is computed over exact bytes.
    const rawBody = await request.text();
    let body = {};
    try { body = rawBody ? JSON.parse(rawBody) : {}; } catch { body = {}; }

    // XPay documents HMAC-SHA256 webhook signatures (XPay-Signature header,
    // secret = whsec_* from the dashboard → XPAY_WEBHOOK_SECRET). Enforced
    // when the secret is configured; otherwise the session re-query below
    // remains the authoritative check and we log the gap.
    const sigHeader = request.headers.get('xpay-signature');
    const sig = verifyXPaySignature(rawBody, sigHeader);
    if (!sig.ok && sig.reason !== 'signature_secret_missing') {
      await logPaymentEvent({
        gateway: 'xpay', outcome: 'rejected', reason: sig.reason,
        detail: 'signature verification failed before session query',
      });
      return noStoreJson({ received: true, result: 'rejected', reason: sig.reason }, { status: 400 });
    }
    if (!sig.ok) {
      console.warn('[XPay Webhook] XPAY_WEBHOOK_SECRET not set — signature not verified');
    }

    const sessionId = extractSessionId(body);

    // Never trust the posted payload: re-fetch the session from XPay.
    if (!sessionId) {
      await logPaymentEvent({ gateway: 'xpay', outcome: 'ignored', reason: 'no_session_id' });
      return noStoreJson({ received: true, result: 'ignored', reason: 'no_session_id' });
    }

    const session = await getXPaySession(sessionId);
    const orderId = session?.metadata?.orderId || null;
    const paid = session.paymentStatus === 'paid' || session.status === 'completed';

    if (paid) {
      const result = await confirmPaidSession(session, sessionId);
      if (!result.confirmed) {
        return noStoreJson({ received: true, result: 'rejected', reason: result.reason }, { status: 200 });
      }
      await logPaymentEvent({
        gateway: 'xpay', outcome: 'applied', reason: 'payment_confirmed',
        orderId, sessionId, bookingId: result.matchedBooking?.id || null,
        amount: Number(session.amountTotal) / 100, currency: session.currency || 'EGP',
      });
      return noStoreJson({ received: true, result: 'applied', bookingId: result.matchedBooking?.id || null });
    }

    await logPaymentEvent({
      gateway: 'xpay', outcome: 'ignored', reason: 'unpaid',
      orderId, sessionId,
      amount: Number(session.amountTotal) / 100, currency: session.currency || 'EGP',
      detail: `status=${session.status} paymentStatus=${session.paymentStatus}`,
    });
    return noStoreJson({ received: true, result: 'ignored', reason: 'unpaid', status: session.status, paymentStatus: session.paymentStatus });
  } catch (error) {
    console.error('[XPay Webhook] Error:', error?.message || error);
    // Never echo upstream gateway errors or caller input back to the client.
    const msg = String(error?.message || '');
    const notFound = /404|not found/i.test(msg);
    await logPaymentEvent({
      gateway: 'xpay', outcome: 'rejected',
      reason: notFound ? 'session_not_found' : 'upstream_error',
    });
    return noStoreJson(
      { received: true, result: 'rejected', reason: notFound ? 'not_found' : 'error' },
      { status: notFound ? 404 : 400 }
    );
  }
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('session_id');

    if (!sessionId) {
      return noStoreJson({ error: 'Missing session_id' }, { status: 400 });
    }

    const session = await getXPaySession(sessionId);
    const paid = session.paymentStatus === 'paid' || session.status === 'completed';

    let emailSent = false;
    if (paid) {
      const result = await confirmPaidSession(session, sessionId);
      emailSent = !!result.emailSent;
      if (!result.confirmed) {
        await logPaymentEvent({
          gateway: 'xpay', outcome: 'rejected', reason: result.reason,
          orderId: session?.metadata?.orderId || null, sessionId,
          bookingId: result.matchedBooking?.id || null,
          amount: Number(session.amountTotal) / 100, currency: session.currency || 'EGP',
        });
        return noStoreJson({
          success: true,
          result: 'rejected',
          reason: result.reason,
          paid: true,
          status: session.status,
          paymentStatus: session.paymentStatus,
          amountTotal: session.amountTotal,
          currency: session.currency
        });
      }
      await logPaymentEvent({
        gateway: 'xpay', outcome: 'applied', reason: 'payment_confirmed',
        orderId: session?.metadata?.orderId || null, sessionId,
        bookingId: result.matchedBooking?.id || null,
        amount: Number(session.amountTotal) / 100, currency: session.currency || 'EGP',
      });
    } else {
      await logPaymentEvent({
        gateway: 'xpay', outcome: 'ignored', reason: 'unpaid', sessionId,
        amount: Number(session.amountTotal) / 100, currency: session.currency || 'EGP',
        detail: `status=${session.status} paymentStatus=${session.paymentStatus}`,
      });
    }

    return noStoreJson({
      success: true,
      result: paid ? 'applied' : 'ignored',
      paid,
      status: session.status,
      paymentStatus: session.paymentStatus,
      amountTotal: session.amountTotal,
      currency: session.currency,
      metadata: session.metadata
    });
  } catch (error) {
    console.error('[XPay Webhook GET] Error:', error?.message || error);
    return noStoreJson({ received: true, result: 'rejected', reason: 'error' }, { status: 400 });
  }
}
