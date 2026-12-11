import { NextResponse } from 'next/server';
import { getEventsCached, withFallback, unavailableResponse } from '@/lib/data-cache';

export const dynamic = 'force-dynamic';

// Public events feed, served from the data cache. Documents live in the
// `events` Firestore collection; only non-deleted docs are returned. Field
// shape is forgiving — the page renders whatever localized title/description
// fields exist.
export async function GET() {
  try {
    const { data: events, stale } = await withFallback('events', getEventsCached);
    const headers = {
      'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=60, stale-while-revalidate=300',
    };
    if (stale) headers['X-Data-Stale'] = '1';
    return NextResponse.json(events, { headers });
  } catch (e) {
    console.error('[api/events] read failed:', e?.message);
    return unavailableResponse('Events are temporarily unavailable. Please try again shortly.');
  }
}
