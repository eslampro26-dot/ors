import { verifyPaytabsPayment } from '@/lib/paytabs';
import { updateBookingStatus, getBookings, getSettings } from '@/lib/db.admin';
import { sendBookingEmailServer } from '@/lib/serverEmail';
import { noStoreJson } from '@/lib/apiHeaders';

const json = (body, init) => noStoreJson(body, init);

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

    // Verify the payment with Paytabs
    const verification = await verifyPaytabsPayment(callbackData, creds);
    
    if (!verification.success) {
      return json({ error: 'Payment verification failed' }, { status: 400 });
    }

    if (verification.paid) {
      const tranRef = callbackData.tran_ref;
      const cartId = callbackData.cart_id;
      const bookingId = cartId || tranRef;

      // Fetch booking first — the charged amount must match the booking's
      // server-computed EGP total before we confirm anything.
      const allBookings = await getBookings().catch(() => []);
      const matchedBooking = (allBookings || []).find(b =>
        b.id === bookingId ||
        b.id === cartId ||
        b.txId === tranRef ||
        (b.id && cartId && b.id.includes(cartId))
      );

      if (matchedBooking) {
        const expectedEgp = Number(matchedBooking.final_egp_amount);
        const paidAmount = Number(verification.amount);
        if (Number.isFinite(expectedEgp) && expectedEgp > 0 &&
            (!Number.isFinite(paidAmount) || Math.abs(paidAmount - expectedEgp) > 1)) {
          console.error('[PayTabs Callback] Amount mismatch — refusing to confirm.', {
            tranRef, cartId, paidAmount, expectedEgp
          });
          return json({ success: true, result: 'rejected', reason: 'amount_mismatch', paid: true });
        }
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
      
      return json({ 
        success: true,
        result: 'applied',
        paid: true, 
        amount: verification.amount,
        currency: verification.currency,
        tranRef: verification.tranRef
      });
    } else {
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
