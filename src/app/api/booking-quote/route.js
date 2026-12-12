import { NextResponse } from 'next/server';
import { computeBookingQuote } from '@/lib/serverPricing';
import { noStoreJson } from '@/lib/apiHeaders';

export const dynamic = 'force-dynamic';

// Read-only price quote. The checkout page uses this to show the catalogue
// price instead of the price in the URL, so the number on screen is the number
// the server will charge. It writes nothing.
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
      travelers: body.travelers,
      children: body.children,
      infants: body.infants,
      extrasDetails: body.extrasDetails,
    });

    if (!quote.ok) {
      return noStoreJson({ ok: false, error: quote.error || 'Unable to verify price.' }, { status: 400 });
    }

    return noStoreJson({
      ok: true,
      currency: 'EUR',
      originalAmount: quote.originalAmount,
      basePrice: quote.basePrice,
      isHotel: quote.isHotel,
      breakdown: quote.breakdown,
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: 'Quote failed.' }, { status: 500 });
  }
}
