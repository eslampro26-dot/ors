import { NextResponse } from 'next/server';
import { getManagedRates } from '@/lib/serverRates';
import { adminRateRows } from '@/lib/rates';
import { getExchangeRates } from '@/lib/fx-rate';
import { getCookieFromRequest, verifyAdminToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// The currency table the storefront shows prices from.
//
// These are the admin's own rates (Settings > Currency), not a live market feed:
// the same EGP rate here is the rate a booking is charged at, so a guest who
// picks EGP sees the amount that will be taken from their card. Each row carries
// the date it was last changed, and a row the admin has never set is reported as
// coming from the built-in default, so the page never implies a freshness it
// does not have.
//
// ?market=1 is admin-only and adds a live market suggestion next to each rate.
// It is a suggestion for the settings form; it is never what a guest is shown
// and never what is charged.
export async function GET(request) {
  const table = await getManagedRates();
  const wantsMarket = request?.nextUrl?.searchParams?.get('market') === '1';
  const isAdmin = request ? verifyAdminToken(getCookieFromRequest(request, 'admin_session')) : false;

  const body = {
    success: true,
    base: 'EUR',
    settlement: table.settlement,
    rates: table.rates,
    updatedAt: table.updatedAt,
    source: table.source,
    ageDays: table.ageDays,
    stale: table.stale,
  };

  if (wantsMarket && isAdmin) {
    try {
      const market = await getExchangeRates();
      body.market = {
        rates: market.rates,
        source: market.source,
        fetchedAt: market.fetchedAt,
        stale: market.stale,
      };
      body.rows = adminRateRows(table);
    } catch (e) {
      body.market = null;
    }
  }

  return NextResponse.json(body, {
    headers: {
      'Cache-Control': wantsMarket ? 'no-store' : 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
      ...(wantsMarket ? { Vary: 'Cookie' } : {}),
    },
  });
}
