import crypto from 'crypto';
import { verifyPaytabsPayment } from '@/lib/paytabs';
import { updateBookingStatus, getBookings, getSettings } from '@/lib/db.admin';
import { sendBookingEmailServer } from '@/lib/serverEmail';
import { noStoreJson } from '@/lib/apiHeaders';
import { logPaymentEvent } from '@/lib/paymentLog';

const json = (body, init) => noStoreJson(body, init);

// PayTabs documents an HMAC-SHA256 response signature over tran_ref keyed by
// the profile server key. Verified only when the field is present — the
// server-to-server /payment/query below remains the authoritative check.
const verifyPaytabsSignature = (callbackData, serverKey) => {
  const signature = String(callbackData?.signature || '').trim();
  const tranRef = String(callbackData?.tran_ref || '').trim();
  if (!signature || !tranRef || !serverKey) return { checked: false, ok: true };
  const expected = crypto.createHmac('sha256', serverKey).update(tranRef).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature.toLowerCase(), 'utf8');
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  return { checked: true, ok };
};

// Compare the gateway-reported amount to the booking total in the BOOKING's
// settlement currency: EGP charges vs final_egp_amount, other currencies vs
// finalAmount when it matches the booking currency.
const amountMatchesBooking = (verification, booking) => {
  if (!booking) return { ok: true, expected: null, expectedCurrency: null };
  const paidAmount = Number(verification.amount);
  const paidCurrency = String(verification.currency || '').toUpperCase();
  const expectedEgp = Number(booking.final_egp_amount ?? booking.finalEgpAmount);
  const bookingCurrency = String(booking.currency || booking.priceCurrency || '').toUpperCase();
  const expectedBooking = Number(booking.finalAmount ?? booking.final_amount);

  if (paidCurrency === 'EGP' || (!paidCurrency && Number.isFinite(expectedEgp))) {
    if (!Number.isFinite(expectedEgp) || expectedEgp <= 0) return { ok: true, expected: null, expectedCurrency: 'EGP' };
    return {
      ok: Number.isFinite(paidAmount) && Math.abs(paidAmount - expectedEgp) <= 1,
      expected: expectedEgp,
      expectedCurrency: 'EGP',
    };
  }
  if (bookingCurrency && paidCurrency === bookingCurrency) {
    if (!Number.isFinite(expectedBooking) || expectedBooking <= 0) return { ok: true, expected: null, expectedCurrency: bookingCurrency };
    return {
      ok: Number.isFinite(paidAmount) && Math.abs(paidAmount - expectedBooking) <= 1,
      expected: expectedBooking,
      expectedCurrency: bookingCurrency,
    };
  }
  return { ok: false, expected: null, expectedCurrency: bookingCurrency || paidCurrency || null };
};

export async function POST(request) {
  try {
    const callbackData = await request.json();

    // Resolve gateway credentials server-side (env first, settings doc fallback)
    const settings = await getSettings().catch(() => null);
    const creds = {
      serverKey: process.env.PAYTABS_SERVER_KEY || settings?.paytabsServerKey || '',
      profileId: process.env.PAYTABS_PROFILE_ID || settings?.paytabsProfileId || '',
      apiUrl: process.env.PAYTABS_API_URL || settings?.paytabsApiUrl || '',
    };

    const tranRef = callbackData?.tran_ref || null;
    const cartId = callbackData?.cart_id || null;

    // Reject a bad gateway signature before touching the payment query.
    const sig = verifyPaytabsSignature(callbackData, creds.serverKey);
    if (sig.checked && !sig.ok) {
      await logPaymentEvent({
        gateway: 'paytabs', outcome: 'rejected', reason: 'signature_mismatch',
        tranRef, orderId: cartId,
      });
      return json({ success: true, result: 'rejected', reason: 'signature_mismatch' }, { status: 400 });
    }

    // Verify the payment with Paytabs
    const verification = await verifyPaytabsPayment(callbackData, creds);

    if (!verification.success) {
      await logPaymentEvent({
        gateway: 'paytabs', outcome: 'rejected', reason: 'verification_failed',
        tranRef, orderId: cartId, detail: verification.error || null,
      });
      return json({ error: 'Payment verification failed' }, { status: 400 });
    }

    if (verification.paid) {
      const bookingId = cartId || tranRef;

      // Fetch booking first — the charged amount must match the booking's
      // server-computed total in the booking currency before we confirm.
      const allBookings = await getBookings().catch(() => []);
      const matchedBooking = (allBookings || []).find(b =>
        b.id === bookingId ||
        b.id === cartId ||
        b.txId === tranRef ||
        (b.id && cartId && b.id.includes(cartId))
      );

      const amountCheck = amountMatchesBooking(verification, matchedBooking);
      if (matchedBooking && !amountCheck.ok) {
        console.error('[PayTabs Callback] Amount mismatch — refusing to confirm.', {
          tranRef, cartId, paidAmount: verification.amount,
          paidCurrency: verification.currency, expected: amountCheck.expected,
          expectedCurrency: amountCheck.expectedCurrency,
        });
        await logPaymentEvent({
          gateway: 'paytabs', outcome: 'rejected', reason: 'amount_mismatch',
          tranRef, orderId: cartId, bookingId: matchedBooking.id,
          amount: Number(verification.amount), currency: verification.currency || null,
          expectedAmount: amountCheck.expected, expectedCurrency: amountCheck.expectedCurrency,
        });
        return json({ success: true, result: 'rejected', reason: 'amount_mismatch', paid: true });
      }

      // 1. Update booking status to Confirmed in database
      await updateBookingStatus(bookingId, 'Confirmed');

      // 2. Dispatch confirmed ticket email
      try {
        if (matchedBooking && matchedBooking.email) {
          console.log('[PayTabs Callback] Dispatching automatic confirmed email ticket to guest:', matchedBooking.email);
          await sendBookingEmailServer({
            ...matchedBooking,
            status: 'Confirmed',
            paymentType: 'paytabs',
            txId: tranRef || matchedBooking.txId,
            serviceName: matchedBooking.service || matchedBooking.serviceName,
            customerName: matchedBooking.customer || matchedBooking.customerName,
            finalAmount: matchedBooking.finalAmount
          });
        }
      } catch (emailErr) {
        console.error('[PayTabs Callback] Failed to dispatch automatic email ticket:', emailErr);
      }

      await logPaymentEvent({
        gateway: 'paytabs', outcome: 'applied', reason: 'payment_confirmed',
        tranRef, orderId: cartId, bookingId: matchedBooking?.id || null,
        amount: Number(verification.amount), currency: verification.currency || null,
        expectedAmount: amountCheck.expected, expectedCurrency: amountCheck.expectedCurrency,
      });

      return json({
        success: true,
        result: 'applied',
        paid: true,
        amount: verification.amount,
        currency: verification.currency,
        tranRef: verification.tranRef
      });
    } else {
      await logPaymentEvent({
        gateway: 'paytabs', outcome: 'ignored', reason: 'unpaid',
        tranRef, orderId: cartId,
        detail: `status=${verification.status}`,
      });
      return json({
        success: true,
        result: 'ignored',
        paid: false,
        status: verification.status
      });
    }
  } catch (error) {
    console.error('Paytabs callback error:', error);
    return json({ error: error.message }, { status: 500 });
  }
}
