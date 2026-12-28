import { createXPayCheckoutSession } from '@/lib/xpay';
import { getSettings, getBookings } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';
import { noStoreJson } from '@/lib/apiHeaders';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request) {
  try {
    const paymentData = await request.json();
    const settings = await getSettings();

    const xpayEnabled = settings?.xpayEnabled !== false && settings?.xpayEnabled !== 'false';

    if (!xpayEnabled) {
      return noStoreJson({
        success: false,
        error: 'XPay gateway is currently disabled in Admin Settings'
      }, { status: 400 });
    }

    const origin = request.nextUrl.origin || 'https://www.orluxus.com';
    const orderId = String(paymentData.orderId || '').trim();
    if (!orderId) {
      return noStoreJson({ success: false, error: 'Missing order reference.' }, { status: 400 });
    }

    // The amount is ALWAYS derived from the booking server-side. Reject any
    // client-supplied money field outright — silently ignoring it invites abuse.
    const MONEY_FIELDS = ['amount', 'currency', 'finalAmount', 'finalEgpAmount', 'egpAmount', 'total', 'totalPrice', 'price', 'originalAmount', 'discountAmount', 'appliedExchangeRate'];
    if (MONEY_FIELDS.some(k => paymentData[k] !== undefined)) {
      return noStoreJson({ success: false, error: 'Client-supplied amounts are not accepted.' }, { status: 400 });
    }

    // --- Bind the charge to a server-created booking ---
    const bookings = await getBookings().catch(() => []);
    const booking = (bookings || []).find(b => String(b.id) === orderId || String(b.txId) === orderId);
    if (!booking) {
      return noStoreJson({ success: false, error: 'Booking not found for this order.' }, { status: 400 });
    }

    // Ownership: the caller must prove they own the booking (matching contact
    // email) or hold an admin session. Prevents charging sessions on others' bookings.
    if (!isAdminRequest(request)) {
      const callerEmail = String(paymentData.customerEmail || '').trim().toLowerCase();
      const bookingEmail = String(booking.email || booking.customerEmail || '').trim().toLowerCase();
      if (!callerEmail || !bookingEmail || callerEmail !== bookingEmail) {
        return noStoreJson({ success: false, error: 'Booking ownership could not be verified.' }, { status: 403 });
      }
    }

    // A pay-after booking may only be paid once, and only at the amount frozen
    // when the request was accepted.
    const { canPayBooking, frozenAmountOf } = await import('@/lib/payAfterAccept');
    const payable = canPayBooking(booking);
    if (!payable.ok) {
      return noStoreJson({ success: false, error: 'This booking is not payable any more.', reason: payable.reason }, { status: 409 });
    }
    const frozen = frozenAmountOf(booking);
    const finalEur = frozen.eur || Number(booking.finalAmount);
    const finalEgp = frozen.egp || Number(booking.final_egp_amount);
    if ((!Number.isFinite(finalEur) || finalEur <= 0) && (!Number.isFinite(finalEgp) || finalEgp <= 0)) {
      return noStoreJson({ success: false, error: 'Booking has no payable amount.' }, { status: 400 });
    }

    // Constrain redirect targets to this origin (no open redirects)
    const safeUrl = (u, fallback) => (typeof u === 'string' && u.startsWith(origin)) ? u : fallback;
    const successUrl = safeUrl(paymentData.successUrl, `${origin}/booking-confirmation?status=success&paymentType=xpay&orderId=${orderId}&session_id={CHECKOUT_SESSION_ID}`);
    const cancelUrl = safeUrl(paymentData.cancelUrl, `${origin}/checkout?status=cancelled&orderId=${orderId}`);

    const session = await createXPayCheckoutSession({
      amount: Number.isFinite(finalEur) && finalEur > 0 ? finalEur : undefined,
      currency: 'EUR',
      finalEgpAmount: Number.isFinite(finalEgp) && finalEgp > 0 ? finalEgp : undefined,
      appliedExchangeRate: Number(booking.applied_exchange_rate) || undefined,
      customerName: booking.customer || paymentData.customerName,
      customerEmail: booking.email || paymentData.customerEmail,
      customerPhone: booking.phone || paymentData.customerPhone,
      productName: paymentData.productName || booking.service || 'ORLUXUS Travel Excursion',
      orderId: orderId,
      paymentMethod: paymentData.paymentMethod || 'card',
      paymentMethodConfigurationId: paymentData.paymentMethod === 'apple_pay' ? (settings?.applePayConfigId || undefined) : undefined,
      successUrl: successUrl,
      cancelUrl: cancelUrl,
      metadata: {
        orderId: orderId,
        customerName: booking.customer || '',
        customerEmail: booking.email || '',
        customerPhone: booking.phone || ''
      }
    });

    return noStoreJson({
      success: true,
      paymentUrl: session.paymentUrl,
      sessionId: session.sessionId,
      clientSecret: session.clientSecret
    });
  } catch (error) {
    console.error('[XPay API] Create session error:', error);
    return noStoreJson({
      success: false,
      error: error.message || 'Failed to initiate XPay checkout session'
    }, { status: 500 });
  }
}
