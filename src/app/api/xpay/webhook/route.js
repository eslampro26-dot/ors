import { getXPaySession } from '@/lib/xpay';
import { updateBookingStatus, getBookings } from '@/lib/db.admin';
import { sendBookingEmailServer } from '@/lib/serverEmail';
import { noStoreJson } from '@/lib/apiHeaders';

export const dynamic = 'force-dynamic';

// session.amountTotal is in piastres; booking.final_egp_amount is EGP
const amountMatchesBooking = (session, booking) => {
  if (!booking) return true; // no booking to compare against — handled by caller policy
  const expectedPiastres = Number(booking.final_egp_amount) * 100;
  const paidPiastres = Number(session.amountTotal);
  if (!Number.isFinite(expectedPiastres) || expectedPiastres <= 0) return true;
  if (!Number.isFinite(paidPiastres) || paidPiastres <= 0) return false;
  return Math.abs(paidPiastres - expectedPiastres) <= 100; // 1 EGP tolerance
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
    console.error('[XPay Webhook] Amount mismatch — refusing to confirm.', {
      sessionId, orderId,
      paidPiastres: session.amountTotal,
      expectedEgp: matchedBooking.final_egp_amount
    });
    return { confirmed: false, reason: 'amount_mismatch', matchedBooking };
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
    const body = await request.json().catch(() => ({}));
    const sessionId = extractSessionId(body);

    // Never trust the posted payload: re-fetch the session from XPay.
    if (!sessionId) {
      return noStoreJson({ received: true, result: 'ignored', reason: 'no_session_id' });
    }

    const session = await getXPaySession(sessionId);
    const paid = session.paymentStatus === 'paid' || session.status === 'completed';

    if (paid) {
      const result = await confirmPaidSession(session, sessionId);
      if (!result.confirmed) {
        return noStoreJson({ received: true, result: 'rejected', reason: result.reason }, { status: 200 });
      }
      return noStoreJson({ received: true, result: 'applied', bookingId: result.matchedBooking?.id || null });
    }

    return noStoreJson({ received: true, result: 'ignored', reason: 'unpaid', status: session.status, paymentStatus: session.paymentStatus });
  } catch (error) {
    console.error('[XPay Webhook] Error:', error);
    return noStoreJson({ error: error.message }, { status: 500 });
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
    return noStoreJson({ error: error.message }, { status: 500 });
  }
}
