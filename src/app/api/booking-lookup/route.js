import { NextResponse } from 'next/server';
import { getBookings } from '@/lib/db.admin';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';
import { isAdminRequest } from '@/lib/auth';
import { noStoreJson } from '@/lib/apiHeaders';

export const dynamic = 'force-dynamic';

const digits = (v) => String(v || '').replace(/\D/g, '');
const phoneMatches = (a, b) => {
  const da = digits(a), db = digits(b);
  if (!da || !db) return false;
  if (da === db) return true;
  // tolerate country-code differences: match on the last 9 digits when both are long enough
  if (da.length >= 9 && db.length >= 9) return da.slice(-9) === db.slice(-9);
  return false;
};

const contactMatches = (booking, contact) => {
  const c = String(contact || '').trim();
  if (!c) return false;
  const emails = [booking.email, booking.customerEmail].map(v => String(v || '').trim().toLowerCase()).filter(Boolean);
  if (emails.includes(c.toLowerCase())) return true;
  const phones = [booking.phone, booking.whatsapp].filter(Boolean);
  return phones.some(p => phoneMatches(p, c));
};

/**
 * Public booking lookup by reference number.
 * Requires the booking's email or phone as proof of ownership.
 * No auth required — exact reference match only, rate limited,
 * returns only the ticket fields the confirmation page needs.
 * GET /api/booking-lookup?ref=CASH-TX-1784&contact=guest@example.com
 */
export async function GET(request) {
  try {
    const ip = getClientIp(request);
    const rateCheck = await checkRateLimit(ip, 'booking_lookup', 10, 10 * 60 * 1000);
    if (!rateCheck.allowed) {
      return noStoreJson(
        { error: `Too many attempts. Please try again in ${rateCheck.retryAfter} seconds.` },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfter) } }
      );
    }

    const { searchParams } = new URL(request.url);
    const ref = (searchParams.get('ref') || '').trim().replace(/^#/, '').toUpperCase();
    const contact = (searchParams.get('contact') || searchParams.get('email') || searchParams.get('phone') || '').trim();
    // Opaque view token issued at booking creation — proves ownership of the
    // just-completed checkout without exposing email/phone in the URL.
    const viewToken = (searchParams.get('token') || '').trim();

    if (!ref || ref.length < 6) {
      return noStoreJson({ error: 'Please provide a valid booking reference.' }, { status: 400 });
    }
    if (!contact && !viewToken && !isAdminRequest(request)) {
      return noStoreJson({ error: 'Please enter the email or phone number used for this booking.' }, { status: 400 });
    }

    // Per-reference throttle as well: many visitors share one IP,
    // and one ref should not be guessable repeatedly.
    const refCheck = await checkRateLimit(`ref:${ref}`, 'booking_lookup_ref', 5, 10 * 60 * 1000);
    if (!refCheck.allowed) {
      return noStoreJson(
        { error: 'Too many attempts for this reference. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(refCheck.retryAfter) } }
      );
    }

    const bookings = await getBookings();

    const found = bookings.find(b => {
      const candidates = [b.txId, b.id, b.bookingRefCode]
        .filter(Boolean)
        .map(v => String(v).trim().toUpperCase());
      return candidates.includes(ref);
    });

    if (!found) {
      return noStoreJson({ error: 'No booking found with this reference number.' }, { status: 404 });
    }

    const tokenOk = viewToken && String(found.viewToken || '') === viewToken;
    if (!isAdminRequest(request) && !tokenOk && !contactMatches(found, contact)) {
      return noStoreJson({ error: 'The email or phone does not match this booking.' }, { status: 403 });
    }

    const custName = typeof found.customer === 'string'
      ? found.customer
      : (found.customer?.name || found.customerName || '');

    return noStoreJson({
      ref: (found.txId || found.id || '').toUpperCase(),
      txId: found.txId || '',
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
      receiptUrl: found.receiptUrl || '',
      receiptBankName: found.receiptBankName || found.bankName || '',
      bankName: found.bankName || found.receiptBankName || '',
      additionalPersonPrice: Number(found.additionalPersonPrice) || 0,
      // The lines the booking was charged on, so the invoice can show each
      // person's own price instead of an average.
      priceBreakdown: found.priceBreakdown && typeof found.priceBreakdown === 'object' ? found.priceBreakdown : null,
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
    return noStoreJson({ error: 'Lookup failed. Please try again.' }, { status: 500 });
  }
}
