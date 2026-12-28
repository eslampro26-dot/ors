import { NextResponse } from 'next/server';
import { getBoats } from '@/lib/db.admin';
import { citiesWithBoats } from '@/lib/boatCities';

export const dynamic = 'force-dynamic';

// The cities that have a boat, so the navigation only offers a Boats branch where
// there is something behind it. Read from the boat records themselves: a port or a
// route departure port. An empty list is a real answer, not an error.
export async function GET() {
  try {
    const boats = await getBoats();
    const cities = citiesWithBoats(boats || []);
    return NextResponse.json({ success: true, cities }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[api/boats/cities] failed:', e?.message);
    return NextResponse.json({ success: false, cities: [] }, { status: 500 });
  }
}
