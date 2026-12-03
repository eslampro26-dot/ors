import { NextResponse } from 'next/server';
import { createXPayCheckoutSession } from '@/lib/xpay';
import { getSettings } from '@/lib/db';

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
    const orderId = paymentData.orderId || `BK-${Date.now()}`;

    const successUrl = paymentData.successUrl || `${origin}/booking-confirmation?status=success&paymentType=xpay&orderId=${orderId}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = paymentData.cancelUrl || `${origin}/checkout?status=cancelled&orderId=${orderId}`;

    const session = await createXPayCheckoutSession({
      amount: paymentData.amount,
      currency: paymentData.currency || 'EUR',
      finalEgpAmount: paymentData.finalEgpAmount,
      appliedExchangeRate: paymentData.appliedExchangeRate,
      customerName: paymentData.customerName,
      customerEmail: paymentData.customerEmail,
      customerPhone: paymentData.customerPhone,
      productName: paymentData.productName || 'ORLUXUS Travel Excursion',
      orderId: orderId,
      paymentMethod: paymentData.paymentMethod || 'card',
      paymentMethodConfigurationId: paymentData.paymentMethod === 'apple_pay' ? (settings?.applePayConfigId || undefined) : undefined,
      successUrl: successUrl,
      cancelUrl: cancelUrl,
      metadata: {
        orderId: orderId,
        customerName: paymentData.customerName || '',
        customerEmail: paymentData.customerEmail || '',
        customerPhone: paymentData.customerPhone || ''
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
