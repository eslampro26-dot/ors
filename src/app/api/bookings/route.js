import { NextResponse } from 'next/server';
import { getBookings, addBooking, updateBookingStatus, deleteBooking, validatePromoCode } from '@/lib/db.admin';
import { updateBookingCommissionPayout } from '@/lib/db.admin';
import { getCookieFromRequest, verifyAgentToken, isAdminRequest } from '@/lib/auth';
import { sendBookingEmailServer } from '@/lib/serverEmail';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';
import { computeBookingQuote, computeEgpSettlement, computeBookingTotals, checkBookingDate } from '@/lib/serverPricing';
import { getManagedRates } from '@/lib/serverRates';
import { ratesOf } from '@/lib/rates';
import { noStoreJson } from '@/lib/apiHeaders';
import { revalidateTag } from 'next/cache';
import { getBookingsCached, ADMIN_TAGS } from '@/lib/admin-cache';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Cached for 30 seconds: opening the dashboard twice must not be two full
    // collection reads. Every write below invalidates this tag.
    const bookings = await getBookingsCached();
    return noStoreJson(bookings);
  } catch (e) {
    return NextResponse.json([], { status: 500 });
  }
}

const round2 = (n) => Math.round(n * 100) / 100;
const toNonNeg = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
const toCount = (v, fallback = 0, max = 50) => {
  const n = Math.floor(toNonNeg(v, fallback));
  return Math.min(n, max);
};

// Fields a public caller must never control — recomputed or stripped server-side
const STRIP_FIELDS = [
  'commissionAmount', 'serviceCommissionAmount', 'commissionPayoutStatus',
  'agentId', 'agentName', 'discountAmount', 'finalAmount', 'originalAmount',
  'totalPrice', 'amount', 'status', 'paymentStatus', 'approved', 'role', 'isAdmin',
  // client-computed settlement/currency fields — recomputed below
  'original_amount', 'final_egp_amount', 'applied_exchange_rate',
  'original_currency', 'settlement_currency', 'convertedTotal', 'egpAmount',
];

export async function POST(request) {
  try {
    // Rate limit: booking creation is the money path — 10/hour per IP
    const ip = getClientIp(request);
    const rateCheck = await checkRateLimit(ip, 'create_booking', 10, 60 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many booking attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfter) } }
      );
    }

    const body = await request.json();
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid booking data.' }, { status: 400 });
    }

    if (!body.customer || !body.service) {
      return NextResponse.json({ error: 'بيانات الحجز ناقصة.' }, { status: 400 });
    }

    // Require a reachable contact
    const email = String(body.email || body.customerEmail || '').trim();
    const phone = String(body.phone || '').trim();
    if (!email && !phone) {
      return NextResponse.json({ error: 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف.' }, { status: 400 });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email address.' }, { status: 400 });
    }
    if (phone) {
      const phoneDigits = phone.replace(/\D/g, '');
      if (phoneDigits.length < 8 || phoneDigits.length > 15 || !/^\+?[0-9\s\-()]+$/.test(phone)) {
        return NextResponse.json({ error: 'Invalid phone number.' }, { status: 400 });
      }
    }
    const customerName = String(body.customer || body.customerName || '').trim();
    if (customerName.length < 3 || !/[a-zA-Z\u0600-\u06FF]/.test(customerName)) {
      return NextResponse.json({ error: 'Please enter a valid customer name.' }, { status: 400 });
    }

    // --- Server-side catalog price recomputation (client amounts ignored) ---
    const travelers = Math.max(1, toCount(body.travelers ?? body.adults, 1));
    const children = toCount(body.children, 0);
    const infants = toCount(body.infants, 0);

    const quote = await computeBookingQuote({
      itemId: body.itemId || body.tripId,
      itemType: body.itemType || body.type,
      tier: body.tier,
      itemTier: body.itemTier,
      category: body.category,
      occupancy: body.occupancy,
      nights: body.nights,
      checkIn: body.checkIn,
      checkOut: body.checkOut,
      travelers,
      children,
      infants,
      extrasDetails: body.extrasDetails,
    });

    if (!quote.ok) {
      return NextResponse.json({ error: quote.error || 'Unable to verify booking price.' }, { status: 400 });
    }

    // Only the days the operator chose for this service may be booked. This runs
    // before anything is written, so a closed day cannot become a booking however
    // the request was made.
    const dateCheck = await checkBookingDate({
      itemId: body.itemId || body.tripId,
      itemType: body.itemType || body.type,
      date: body.date || body.bookingDate,
    });
    if (!dateCheck.ok) {
      return NextResponse.json({ error: dateCheck.reason, code: dateCheck.code }, { status: 400 });
    }

    // Canonical pre-discount amount in EUR — never the client-supplied value
    const originalAmount = quote.originalAmount;
    const isHotel = quote.isHotel;

    // Promo code: re-validate server-side and recompute the discount
    let promoAgentId = null;
    let promoAgentName = null;
    let discountValue = 0;
    let discountType = 'fixed';
    const promoCode = String(body.promoCode || '').trim().toUpperCase();
    if (promoCode) {
      const val = await validatePromoCode(promoCode);
      if (!val || !val.isValid) {
        return NextResponse.json({ error: val?.reason || 'كود الخصم غير صحيح!' }, { status: 400 });
      }
      discountValue = toNonNeg(val.discountValue, 0);
      discountType = val.discountType === 'percentage' ? 'percentage' : 'fixed';
      promoAgentId = val.agentId || null;
      promoAgentName = val.agentName || null;
    }

    // finalAmount is always computed here in EUR, by the same function the
    // checkout quote used, so the number the guest saw is the number stored.
    // The 14% hotel-tax variant is applied for verified hotel bookings; the
    // client figure is never trusted.
    const totals = computeBookingTotals({
      originalAmount,
      isHotel,
      discountValue,
      discountType,
      travelers,
      promotionDiscount: quote.promotionDiscount || 0,
    });
    const { discountAmount, finalAmount, taxAmount } = totals;

    // Reject in either direction so the shown total and the persisted total agree.
    const clientTotalEur = toNonNeg(body.clientTotalEur);
    // A zero/missing client total means the checkout could not price the item —
    // never let it slip past the overcharge guard below.
    if (clientTotalEur <= 0) {
      return NextResponse.json({
        error: 'Unable to verify the booking total. Please reload the item and try again.',
        code: 'PRICE_CHANGED',
      }, { status: 409 });
    }
    if (Math.abs(finalAmount - clientTotalEur) > 0.02) {
      return NextResponse.json({
        error: `The price has changed to €${finalAmount.toFixed(2)}. Please review the new total and try again.`,
        code: 'PRICE_CHANGED',
        newTotal: finalAmount,
        currency: 'EUR',
      }, { status: 409 });
    }

    // --- Agent attribution: session cookie or resolved promo only, never client-supplied ---
    let agentId = null;
    let agentName = null;
    const token = getCookieFromRequest(request, 'agent_session');
    if (token) {
      const agentPayload = verifyAgentToken(token);
      if (agentPayload) {
        agentId = agentPayload.id;
        agentName = agentPayload.name || agentPayload.username || null;
      }
    }
    if (!agentId && promoAgentId) {
      agentId = promoAgentId;
      agentName = promoAgentName;
    }

    // --- Rebuild a clean booking object ---
    const clean = {};
    for (const [k, v] of Object.entries(body)) {
      if (!STRIP_FIELDS.includes(k)) clean[k] = v;
    }
    clean.customer = customerName.slice(0, 200);
    clean.email = email.slice(0, 200);
    clean.phone = phone.slice(0, 50);
    clean.service = String(body.service).slice(0, 300);
    clean.travelers = travelers;
    clean.children = children;
    clean.infants = infants;
    clean.originalAmount = originalAmount;
    clean.discountAmount = discountAmount;
    clean.finalAmount = finalAmount;
    clean.taxAmount = taxAmount;
    clean.taxRate = isHotel ? 0.14 : 0;
    clean.taxSource = 'checkout';
    // The hotel's own offers, as they applied to the nights of this stay, and
    // the dates they applied to. Stored with the booking so a later price or
    // offer edit cannot rewrite what this guest was charged.
    clean.promotionDiscount = totals.promotionDiscount || 0;
    clean.appliedPromotions = quote.appliedPromotions || [];
    clean.checkIn = quote.stay?.checkIn || String(body.checkIn || '');
    clean.checkOut = quote.stay?.checkOut || String(body.checkOut || '');
    clean.nights = quote.stay?.nightCount || quote.breakdown?.nights || null;
    clean.promoCode = promoCode || '';
    clean.agentId = agentId;
    clean.agentName = agentName || '';
    // Status is NEVER client-controlled. New bookings always start pending;
    // only an admin or a verified payment callback may confirm them.
    const payType = String(body.paymentType || '').toLowerCase();
    // A service that takes bookings as requests starts as a request the admin
    // answers; everything else keeps the old pending status.
    const onRequest = String(quote.confirmationType || 'instant') === 'on-request';
    clean.confirmationType = onRequest ? 'on-request' : 'instant';
    // Pay after the answer only exists on a request; anything else pays at checkout.
    clean.collectPayment = onRequest && String(quote.collectPayment || 'before') === 'after' ? 'after' : 'before';
    clean.status = onRequest
      ? 'بانتظار التوافر'
      : (payType === 'bank_transfer' ? 'في انتظار تأكيد الدفع' : 'قيد الانتظار');

    // Canonical currency fields — EUR base, EGP settlement computed server-side
    // from the admin-managed currency table (the same one the checkout showed).
    const rateTable = await getManagedRates();
    const settlement = computeEgpSettlement(finalAmount, ratesOf(rateTable));
    clean.originalAmount = originalAmount;
    clean.discountAmount = discountAmount;
    clean.finalAmount = finalAmount;
    clean.currency = 'EUR';
    clean.priceCurrency = 'EUR';
    clean.original_currency = 'EUR';
    clean.original_amount = originalAmount;
    clean.settlement_currency = 'EGP';
    clean.final_egp_amount = settlement.egpAmount;
    clean.applied_exchange_rate = settlement.appliedRate;
    clean.itemId = String(body.itemId || body.tripId || '');
    clean.itemType = quote.isHotel ? 'hotel' : (body.itemType || 'trip');
    clean.tier = body.tier ? String(body.tier) : '';
    clean.category = body.category ? String(body.category) : '';
    clean.priceBreakdown = {
      ...(quote.breakdown || {}),
      stay: quote.stay || null,
      promotionDiscount: totals.promotionDiscount || 0,
      appliedPromotions: quote.appliedPromotions || [],
      lines: quote.lines || [],
    };
    clean.adultPrice = (quote.basePrice + (quote.breakdown?.adultsExtraTotal || 0)) / travelers;
    clean.childPrice = children > 0 ? quote.breakdown.childrenTotal / children : (quote.breakdown?.childPrice || 0);
    clean.infantPrice = quote.breakdown?.infantPrice || 0;

    // Opaque single-use-style view token: the success page resolves the
    // booking by ref+token so customer PII never travels in the URL.
    clean.viewToken = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 18)}`;
    clean.createdAt = clean.createdAt || new Date().toISOString();

    // --- Dry run: price and shape a booking without writing one ---
    //
    // Built for verifying the payment step without creating a record. Three
    // guards, because the failure that matters is a guest's booking being
    // reported as created while nothing was written:
    //   1. the caller must explicitly ask for it (body.dryRun === true);
    //   2. the caller must hold a valid admin session - a guest can never reach
    //      this branch, whatever the client sends;
    //   3. a production deployment refuses it outright unless the operator has
    //      opted in with ORLUXUS_PAYMENT_DRY_RUN=1, and says so loudly.
    // The object returned is the same `clean` object the real path writes and
    // returns, so the checkout cannot tell the two apart.
    if (body.dryRun === true) {
      if (!isAdminRequest(request)) {
        return NextResponse.json(
          { error: 'A dry run requires an admin session. Nothing was created.' },
          { status: 403 }
        );
      }
      const optedIn = process.env.ORLUXUS_PAYMENT_DRY_RUN === '1';
      if (process.env.NODE_ENV === 'production' && !optedIn) {
        console.error(
          '[bookings] DRY RUN REFUSED: requested on a production deployment without ORLUXUS_PAYMENT_DRY_RUN=1. No booking was written.'
        );
        return NextResponse.json(
          { error: 'Dry run is refused on this deployment. Nothing was created.' },
          { status: 403 }
        );
      }
      console.warn('[bookings] DRY RUN: priced and shaped a booking, nothing written.', {
        itemId: clean.itemId,
        finalAmount: clean.finalAmount,
        final_egp_amount: clean.final_egp_amount,
      });
      return NextResponse.json({ ...clean, dryRun: true }, { status: 200 });
    }

    // Reject client-chosen IDs that would overwrite an existing booking
    if (clean.id) {
      const existing = await getBookings().catch(() => []);
      if ((existing || []).some(b => String(b.id) === String(clean.id))) {
        return NextResponse.json({ error: 'Booking reference already exists.' }, { status: 409 });
      }
    }

    const result = await addBooking(clean);
    if (!result) {
      return NextResponse.json({ error: 'Failed to add booking' }, { status: 500 });
    }
    // A request waits for the admin; tell him it arrived. A mail failure never
    // fails the booking.
    if (onRequest) {
      const { sendBookingRequestNotice } = await import('@/lib/serverEmail');
      sendBookingRequestNotice({ ...clean, id: result.id || clean.id }).catch(() => {});
    }
    revalidateTag(ADMIN_TAGS.bookings);
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    console.error('API Error adding booking:', e);
    return NextResponse.json({ error: 'Failed to add booking' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id, status, sendEmail, commissionPayoutStatus } = await request.json();
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

    if (commissionPayoutStatus !== undefined) {
      const payoutRes = await updateBookingCommissionPayout(id, commissionPayoutStatus);
      if (!status) {
        if (payoutRes) revalidateTag(ADMIN_TAGS.bookings);
        return NextResponse.json({ success: !!payoutRes });
      }
    }

    if (!status) return NextResponse.json({ error: 'Missing id or status' }, { status: 400 });
    
    const result = await updateBookingStatus(id, status);
    
    // If status is updated to Confirmed or sendEmail is requested, dispatch confirmed ticket email
    if (result && (status === 'Confirmed' || status === 'مؤكد' || sendEmail === true)) {
      try {
        const allBookings = await getBookings();
        const booking = (allBookings || []).find(b => String(b.id) === String(id));
        if (booking && booking.email) {
          console.log('[Bookings API] Sending confirmation email for booking:', id, 'to:', booking.email);
          await sendBookingEmailServer({
            ...booking,
            status: 'Confirmed',
            serviceName: booking.service || booking.serviceName,
            customerName: booking.customer || booking.customerName,
            txId: booking.txId || booking.id
          });
        }
      } catch (emailErr) {
        console.warn('[Bookings API] Failed to send email on status update:', emailErr);
      }
    }

    if (result) revalidateTag(ADMIN_TAGS.bookings);
    return NextResponse.json({ success: !!result });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to update booking' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await request.json();
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    const result = await deleteBooking(id);
    if (result) revalidateTag(ADMIN_TAGS.bookings);
    return NextResponse.json({ success: !!result });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to delete booking' }, { status: 500 });
  }
}
