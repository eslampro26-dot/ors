import { NextResponse } from 'next/server';
import { getExchangeRates } from '@/lib/fx-rate';

export const dynamic = 'force-dynamic';

// Display rates for the "approx N EGP" line. The rate is refreshed once a day
// and kept as the last known value, so a dead FX provider never breaks a page.
// Booking prices and charges are computed in EUR elsewhere and do not use this.
export async function GET() {
  const { rates, source, fetchedAt, stale } = await getExchangeRates();
  return NextResponse.json(
    {
      success: true,
      base: 'EUR',
      rates,
      source,
      lastUpdated: fetchedAt,
      ...(stale ? { stale: true } : {}),
    },
    { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400' } }
  );
}
