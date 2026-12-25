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

const emailsOf = (booking) => [booking.email, booking.customerEmail]
  .map(v => String(v || '').trim().toLowerCase())
  .filter(Boolean);

const contactMatches = (booking, contact) => {
  const c = String(contact || '').trim();
  if (!c) return false;
  if (emailsOf(booking).includes(c.toLowerCase())) return true;
  const phones = [booking.phone, booking.whatsapp].filter(Boolean);
  return phones.some(p => phoneMatches(p, c));
};

/** The reference a booking is looked up and printed by. */
const refOf = (booking) => String(booking.txId || booking.id || booking.bookingRefCode || '').trim().toUpperCase();

/** What one row of a contact-only result shows: enough to recognise the
 *  booking, nothing that would expose a stranger's details. */
const matchRow = (booking) => ({
  ref: refOf(booking),
  service: booking.service || booking.serviceName || '',
  city: booking.city || '',
  date: booking.date || booking.bookingDate || '',
  travelers: Number(booking.travelers) || 1,
  amount: Number(booking.finalAmount || booking.amount) || 0,
  currency: booking.currency || '€',
  status: booking.status || 'pending',
});

const custNameOf = (booking) => (typeof booking.customer === 'string'
  ? booking.customer
  : (booking.customer?.name || booking.customerName || ''));

/** The full ticket the confirmation page renders. */
function ticketOf(found) {
  const custName = custNameOf(found);
  return {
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
  };
}

/**
 * Public booking lookup.
 *
 * Three ways in, all of them the guest's own:
 *   ?ref=CASH-TX-1784                       the reference alone
 *   ?ref=CASH-TX-1784&contact=guest@mail    the reference plus its contact
 *   ?contact=guest@mail                     the email or phone alone, which
 *                                           answers with the bookings that
 *                                           contact made (or the single one)
 * ?token=<view token> still proves a booking made in this session.
 *
 * Rate limited per IP, and per reference when one is given. A contact-only
 * search is limited harder: it is the one query that can be walked.
 * GET /api/booking-lookup?ref=CASH-TX-1784
 */
export async function GET(request) {
  try {
    const ip = getClientIp(request);
    const { searchParams } = new URL(request.url);
    const ref = (searchParams.get('ref') || '').trim().replace(/^#/, '').toUpperCase();
    const contact = (searchParams.get('contact') || searchParams.get('email') || searchParams.get('phone') || '').trim();
    // Opaque view token issued at booking creation — proves ownership of the
    // just-completed checkout without exposing email/phone in the URL.
    const viewToken = (searchParams.get('token') || '').trim();
    const admin = isAdminRequest(request);

    if (!ref && !contact) {
      return noStoreJson({ error: 'Please enter a booking reference, or the email or phone number used for the booking.' }, { status: 400 });
    }
    if (ref && ref.length < 6) {
      return noStoreJson({ error: 'Please provide a valid booking reference.' }, { status: 400 });
    }

    const ipCheck = await checkRateLimit(ip, 'booking_lookup', 20, 10 * 60 * 1000);
    if (!ipCheck.allowed) {
      return noStoreJson(
        { error: `Too many attempts. Please try again in ${ipCheck.retryAfter} seconds.` },
        { status: 429, headers: { 'Retry-After': String(ipCheck.retryAfter) } }
      );
    }

    const bookings = await getBookings();

    if (!ref) {
      // Email or phone alone: answer with the bookings that contact made.
      const contactCheck = await checkRateLimit(`contact:${String(contact).toLowerCase()}`, 'booking_lookup_contact', 5, 10 * 60 * 1000);
      if (!contactCheck.allowed) {
        return noStoreJson(
          { error: `Too many attempts for this contact. Please try again in ${contactCheck.retryAfter} seconds.` },
          { status: 429, headers: { 'Retry-After': String(contactCheck.retryAfter) } }
        );
      }
      const matches = bookings
        .filter((booking) => contactMatches(booking, contact))
        .map(matchRow)
        .filter((row) => row.ref);
      if (!matches.length) {
        return noStoreJson({ error: 'No booking found with this email or phone number.' }, { status: 404 });
      }
      if (matches.length === 1) {
        const only = bookings.find((booking) => refOf(booking) === matches[0].ref);
        return noStoreJson(ticketOf(only));
      }
      // Most recent first: the booking a guest is looking for is usually the
      // last one they made.
      matches.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      return noStoreJson({ matches, contactOnly: true });
    }

    // Per-reference throttle as well: many visitors share one IP,
    // and one ref should not be guessable repeatedly.
    const refCheck = await checkRateLimit(`ref:${ref}`, 'booking_lookup_ref', 8, 10 * 60 * 1000);
    if (!refCheck.allowed) {
      return noStoreJson(
        { error: 'Too many attempts for this reference. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(refCheck.retryAfter) } }
      );
    }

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
    // The reference alone is enough, as the owner asked: a reference is a long
    // unguessable code, and the per-reference throttle above stops a walk.
    // A contact that is given must still match, so a wrong email is answered
    // with an error instead of the booking.
    if (!admin && !tokenOk && contact && !contactMatches(found, contact)) {
      return noStoreJson({ error: 'The email or phone does not match this booking.' }, { status: 403 });
    }

    return noStoreJson(ticketOf(found));

  } catch (e) {
    console.error('Booking lookup error:', e);
    return noStoreJson({ error: 'Lookup failed. Please try again.' }, { status: 500 });
  }
}
