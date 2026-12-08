import { NextResponse } from 'next/server';
import { createXPayCheckoutSession } from '@/lib/xpay';
import { getSettings, getBookings } from '@/lib/db.admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request) {
  try {
    const paymentData = await request.json();
    const settings = await getSettings();

    const xpayEnabled = settings?.xpayEnabled !== false && settings?.xpayEnabled !== 'false';

    if (!xpayEnabled) {
      return NextResponse.json({
        success: false,
        error: 'XPay gateway is currently disabled in Admin Settings'
      }, { status: 400 });
    }

    const origin = request.nextUrl.origin || 'https://www.orluxus.com';
    const orderId = String(paymentData.orderId || '').trim();
    if (!orderId) {
      return NextResponse.json({ success: false, error: 'Missing order reference.' }, { status: 400 });
    }

    // --- Bind the charge to a server-created booking; client amounts are never trusted ---
    const bookings = await getBookings().catch(() => []);
    const booking = (bookings || []).find(b => String(b.id) === orderId || String(b.txId) === orderId);
    if (!booking) {
      return NextResponse.json({ success: false, error: 'Booking not found for this order.' }, { status: 400 });
    }

    const finalEur = Number(booking.finalAmount);
    const finalEgp = Number(booking.final_egp_amount);
    if ((!Number.isFinite(finalEur) || finalEur <= 0) && (!Number.isFinite(finalEgp) || finalEgp <= 0)) {
      return NextResponse.json({ success: false, error: 'Booking has no payable amount.' }, { status: 400 });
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

    return NextResponse.json({
      success: true,
      paymentUrl: session.paymentUrl,
      sessionId: session.sessionId,
      clientSecret: session.clientSecret
    });
  } catch (error) {
    console.error('[XPay API] Create session error:', error);
    return NextResponse.json({
      success: false,
      error: error.message || 'Failed to initiate XPay checkout session'
    }, { status: 500 });
  }
}
