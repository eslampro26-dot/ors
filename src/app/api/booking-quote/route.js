import { NextResponse } from 'next/server';
import { computeBookingQuote, computeBookingTotals, computeEgpSettlement, checkBookingDate } from '@/lib/serverPricing';
import { getManagedRates } from '@/lib/serverRates';
import { ratesOf, RATE_CURRENCIES, SETTLEMENT_CURRENCY } from '@/lib/rates';
import { convertFromEur } from '@/lib/currency';
// The Admin SDK validator, not the browser one: the client SDK has no
// credentials on the server, so every code would come back as 'error validating'.
import { validatePromoCode } from '@/lib/db.admin';
import { promoReasonCode } from '@/lib/promoReasons';
import { noStoreJson } from '@/lib/apiHeaders';

export const dynamic = 'force-dynamic';

// Read-only price quote. The checkout page uses this to show the catalogue
// price instead of the price in the URL, so the number on screen is the number
// the server will charge. It writes nothing.
//
// It also returns the money the guest is asked to pay in the currency they
// picked, and the EGP amount that will actually be charged: both come from the
// same code the bookings route runs, so the panel cannot show a total the
// server would refuse.
export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false, error: 'Invalid quote request.' }, { status: 400 });
    }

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
      travelers: body.travelers,
      children: body.children,
      infants: body.infants,
      extrasDetails: body.extrasDetails,
    });

    if (!quote.ok) {
      return noStoreJson({ ok: false, error: quote.error || 'Unable to verify price.' }, { status: 400 });
    }

    // The days the operator set for this service. A closed day is refused here as
    // well as at the booking itself, so the panel never shows a price for a date
    // the server would turn away.
    const dateCheck = await checkBookingDate({
      itemId: body.itemId || body.tripId,
      itemType: body.itemType || body.type,
      date: body.date || body.bookingDate,
    });
    if (!dateCheck.ok) {
      return noStoreJson({ ok: false, error: dateCheck.reason, code: dateCheck.code }, { status: 400 });
    }

    // A promo code is re-validated here exactly as the bookings route does. A
    // code that no longer works is reported, not silently dropped, so the panel
    // can tell the guest instead of quietly charging more.
    const promoCode = String(body.promoCode || '').trim().toUpperCase();
    let discountValue = 0;
    let discountType = 'fixed';
    let promoError = '';
    let promoErrorCode = '';
    if (promoCode) {
      const val = await validatePromoCode(promoCode);
      if (!val || !val.isValid) {
        promoError = val?.reason || 'This discount code is not valid.';
        promoErrorCode = promoReasonCode(val?.reason);
      } else {
        discountValue = Number(val.discountValue) > 0 ? Number(val.discountValue) : 0;
        discountType = val.discountType === 'percentage' ? 'percentage' : 'fixed';
      }
    }

    const totals = computeBookingTotals({
      originalAmount: quote.originalAmount,
      isHotel: quote.isHotel,
      discountValue,
      discountType,
      travelers: quote.breakdown?.travelers || body.travelers || 1,
      promotionDiscount: quote.promotionDiscount || 0,
    });

    const rateTable = await getManagedRates();
    const rates = ratesOf(rateTable);
    const settlement = computeEgpSettlement(totals.finalAmount, rates);

    const requested = String(body.currency || '').trim().toUpperCase();
    const displayCurrency = RATE_CURRENCIES.includes(requested) ? requested : 'EUR';

    return noStoreJson({
      ok: true,
      currency: 'EUR',
      isHotel: quote.isHotel,
      confirmationType: quote.confirmationType || 'instant',
      originalAmount: totals.originalAmount,
      promotionDiscount: totals.promotionDiscount,
      appliedPromotions: quote.appliedPromotions || [],
      stay: quote.stay || null,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      finalAmount: totals.finalAmount,
      basePrice: quote.basePrice,
      unit: quote.unit || null,
      lines: quote.lines || [],
      breakdown: quote.breakdown,
      promo: { code: promoCode, applied: Boolean(promoCode) && !promoError, error: promoError, errorCode: promoErrorCode },
      // What the gateway will be asked for. Never a converted figure.
      settlement: {
        currency: SETTLEMENT_CURRENCY,
        amount: settlement.egpAmount,
        rate: rates[SETTLEMENT_CURRENCY],
        rateUpdatedAt: rateTable.updatedAt?.[SETTLEMENT_CURRENCY] || null,
        rateSource: rateTable.source?.[SETTLEMENT_CURRENCY] || 'default',
      },
      // The same total in the currency the guest picked, for display only.
      display: {
        currency: displayCurrency,
        amount: convertFromEur(totals.finalAmount, displayCurrency, rates),
        rate: rates[displayCurrency] || 1,
        rateUpdatedAt: rateTable.updatedAt?.[displayCurrency] || null,
      },
      ratesUpdatedAt: rateTable.updatedAt || null,
    });
  } catch (e) {
    console.error('[api/booking-quote] quote failed:', e?.message);
    return NextResponse.json({ ok: false, error: 'Quote failed.' }, { status: 500 });
  }
}
