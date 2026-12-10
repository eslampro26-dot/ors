import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

// Public events feed. Documents live in the `events` Firestore collection;
// only non-deleted docs are returned. Field shape is forgiving — the page
// renders whatever localized title/description/date fields exist.
export async function GET() {
  try {
    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json([], {
        headers: { 'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=30, stale-while-revalidate=120' },
      });
    }
    const snap = await adminDb.collection('events').get();
    const events = [];
    snap.forEach(docSnap => {
      const d = docSnap.data() || {};
      if (d.deleted || docSnap.id.startsWith('del_')) return;
      events.push({ id: docSnap.id, ...d });
    });
    events.sort((a, b) => String(a.date || a.startDate || '').localeCompare(String(b.date || b.startDate || '')));
    return NextResponse.json(events, {
      headers: { 'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=30, stale-while-revalidate=120' },
    });
  } catch (e) {
    console.error('API Error fetching events:', e);
    return NextResponse.json([], { status: 200 });
  }
}
