import { NextResponse } from 'next/server';
import { getXPaySession } from '@/lib/xpay';
import { updateBookingStatus, getBookings } from '@/lib/db';
import { sendBookingEmailServer } from '@/lib/serverEmail';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json();
    const event = body;

    // Handle webhook event
    if (event?.type === 'checkout.session.completed' || event?.object === 'checkout.session') {
      const sessionData = event.data || event;
      const sessionId = sessionData.id;
      const orderId = sessionData.metadata?.orderId;
      const paymentStatus = sessionData.paymentStatus;

      if (paymentStatus === 'paid' || sessionData.status === 'completed') {
        const bookingId = orderId || sessionId;
        await updateBookingStatus(bookingId, 'Confirmed');

        try {
          const allBookings = await getBookings();
          const matchedBooking = (allBookings || []).find(b =>
            b.id === bookingId ||
            b.id === orderId ||
            b.txId === sessionId ||
            (b.id && orderId && b.id.includes(orderId))
          );

          if (matchedBooking && matchedBooking.email) {
            await sendBookingEmailServer({
              ...matchedBooking,
              status: 'Confirmed',
              paymentType: 'xpay',
              txId: sessionId || matchedBooking.txId,
              serviceName: matchedBooking.service || matchedBooking.serviceName,
              customerName: matchedBooking.customer || matchedBooking.customerName,
              finalAmount: matchedBooking.finalAmount
            });
          }
        } catch (mailErr) {
          console.error('[XPay Webhook] Failed to send email confirmation:', mailErr);
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[XPay Webhook] Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('session_id');

    if (!sessionId) {
      return NextResponse.json({ error: 'Missing session_id' }, { status: 400 });
    }

    const session = await getXPaySession(sessionId);

    // If paid, confirm booking
    if (session.paymentStatus === 'paid') {
      const orderId = session.metadata?.orderId;
      if (orderId) {
        await updateBookingStatus(orderId, 'Confirmed');
      }
    }

    return NextResponse.json({
      success: true,
      paid: session.paymentStatus === 'paid',
      status: session.status,
      paymentStatus: session.paymentStatus,
      amountTotal: session.amountTotal,
      currency: session.currency,
      metadata: session.metadata
    });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
