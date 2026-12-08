import { sendBookingEmailServer } from '@/lib/serverEmail';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';
import { isAdminRequest } from '@/lib/auth';
import { getBookings } from '@/lib/db.admin';

export const dynamic = 'force-dynamic';

/**
 * POST /api/send-booking-email
 * Not an open relay: callers must be either
 *  - an authenticated admin, or
 *  - a public caller that proves ownership of a real booking by supplying
 *    a booking reference (txId / id / bookingRefCode / ref) AND the exact
 *    recipient email stored on that booking.
 */
export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rateCheck = await checkRateLimit(ip, 'send_booking_email', 10, 60 * 60 * 1000);
    if (!rateCheck.allowed) {
      return Response.json(
        { success: false, error: 'Too many requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfter) } }
      );
    }

    const data = await request.json();

    if (!isAdminRequest(request)) {
      const refs = [data.txId, data.id, data.bookingRefCode, data.ref]
        .filter(Boolean)
        .map(v => String(v).trim().toUpperCase());
      const recipient = String(data.email || data.customerEmail || '').trim().toLowerCase();

      let authorized = false;
      if (refs.length > 0 && recipient) {
        const bookings = await getBookings().catch(() => []);
        authorized = (bookings || []).some(b => {
          const bRefs = [b.txId, b.id, b.bookingRefCode]
            .filter(Boolean)
            .map(v => String(v).trim().toUpperCase());
          const bEmail = String(b.email || b.customerEmail || '').trim().toLowerCase();
          return bRefs.some(r => refs.includes(r)) && bEmail === recipient;
        });
      }

      if (!authorized) {
        return Response.json(
          { success: false, error: 'Unauthorized' },
          { status: 403 }
        );
      }
    }

    const result = await sendBookingEmailServer(data);

    if (result.success) {
      return Response.json({ success: true, message: 'Emails dispatched successfully' });
    } else {
      return Response.json({ success: false, error: result.error }, { status: 400 });
    }
  } catch (error) {
    console.error('[send-booking-email] Unexpected error:', error);
    return Response.json({ success: false, error: error.message || 'Server error' }, { status: 500 });
  }
}
