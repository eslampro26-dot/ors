import { NextResponse } from 'next/server';
import { getBookings } from '@/lib/db.admin';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';

export const dynamic = 'force-dynamic';

/**
 * Public booking lookup by reference number.
 * No auth required — exact reference match only, rate limited,
 * returns only the ticket fields the confirmation page needs.
 * GET /api/booking-lookup?ref=CASH-TX-1784
 */
export async function GET(request) {
  try {
    // Rate limit: 10 lookups per 10 minutes per IP
    const ip = getClientIp(request);
    const rateCheck = await checkRateLimit(ip, 'booking_lookup', 10, 10 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: `Too many attempts. Please try again in ${rateCheck.retryAfter} seconds.` },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfter) } }
      );
    }

    const { searchParams } = new URL(request.url);
    // Normalize: strip leading # and whitespace, uppercase
    const ref = (searchParams.get('ref') || '').trim().replace(/^#/, '').toUpperCase();

    if (!ref || ref.length < 6) {
      return NextResponse.json({ error: 'Please provide a valid booking reference.' }, { status: 400 });
    }

    // Per-reference throttle as well: many visitors share one IP,
    // and one ref should not be guessable repeatedly.
    const refCheck = await checkRateLimit(`ref:${ref}`, 'booking_lookup_ref', 5, 10 * 60 * 1000);
    if (!refCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many attempts for this reference. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(refCheck.retryAfter) } }
      );
    }

    const bookings = await getBookings();

    // Exact match only — no substring/suffix matching, so refs cannot be enumerated
    const found = bookings.find(b => {
      const candidates = [b.txId, b.id, b.bookingRefCode]
        .filter(Boolean)
        .map(v => String(v).trim().toUpperCase());
      return candidates.includes(ref);
    });

    if (!found) {
      return NextResponse.json({ error: 'No booking found with this reference number.' }, { status: 404 });
    }

    // Return complete booking fields for public ticket & contract verification
    const custName = typeof found.customer === 'string'
      ? found.customer
      : (found.customer?.name || found.customerName || '');

    return NextResponse.json({
      ref: (found.txId || found.id || '').toUpperCase(),
      bookingRefCode: found.bookingRefCode || '',
      customerName: custName,
      email: found.email || found.customerEmail || '',
      phone: found.phone || '',
      whatsapp: found.whatsapp || found.phone || '',
      service: found.service || found.serviceName || '',
      city: found.city || '',
      date: found.date || found.bookingDate || '',
      travelers: Number(found.travelers) || 1,
      children: Number(found.children) || 0,
      infants: Number(found.infants) || 0,
      adultPrice: Number(found.adultPrice) || 0,
      childPrice: Number(found.childPrice) || 0,
      infantPrice: Number(found.infantPrice) || 0,
      originalAmount: Number(found.originalAmount || found.amount || found.finalAmount || 0),
      discountAmount: Number(found.discountAmount) || 0,
      finalAmount: Number(found.finalAmount || found.amount || 0),
      amount: Number(found.finalAmount || found.amount || 0),
      currency: found.currency || '€',
      status: found.status || 'pending',
      paymentType: found.paymentType || '',
      agentName: found.agentName || '',
      agentId: found.agentId || '',
      promoCode: found.promoCode || '',
      pickup: found.pickupLocation || found.pickup || '',
      pickupLocation: found.pickupLocation || found.pickup || '',
      extras: found.extras || '',
      extrasDetails: found.extrasDetails || [],
      specialRequests: found.specialRequests || found.comments || '',
      createdAt: found.createdAt || '',
      electronicSignature: found.electronicSignature || {
        name: custName,
        email: found.email || '',
        phone: found.phone || '',
        timestamp: found.createdAt || new Date().toISOString()
      },
      signatureTimestamp: found.signatureTimestamp || found.createdAt || ''
    });

  } catch (e) {
    console.error('Booking lookup error:', e);
    return NextResponse.json({ error: 'Lookup failed. Please try again.' }, { status: 500 });
  }
}
