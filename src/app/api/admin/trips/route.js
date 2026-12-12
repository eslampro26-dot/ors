import { NextResponse } from 'next/server';
import { isAdminRequest } from '@/lib/auth';
import { getTripsCached, getPackagesCached, unavailableResponse } from '@/lib/data-cache';
import { readBackTripDoc } from '@/lib/db.admin';

export const dynamic = 'force-dynamic';

// Admin-only read path for trips.
//
// Same reason as /api/admin/packages: the public /api/trips response is shared
// cached under one key that does not vary by cookie, so a panel read of that URL
// can be answered by the copy taken before the save. This path is separate, so
// it cannot be served from that entry, and middleware gives every non-public
// /api route "no-store, no-cache, must-revalidate" plus "Vary: Cookie".
//
// Filtering matches the public route exactly (id, all=true, slug+category) so
// the panel sees the same items, and the documents are returned whole: the panel
// needs the internal fields the public route strips. There is no snapshot
// fallback here on purpose, so an unavailable read can never look like a durable
// read-back of a save.
export async function GET(request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug');
  const category = searchParams.get('category');
  const all = searchParams.get('all');
  const id = searchParams.get('id');

  const noStore = { 'Cache-Control': 'private, no-store, max-age=0' };

  try {
    if (id) {
      // Single-record confirmation read. It goes straight to the document with the
      // admin SDK instead of the tagged list cache: a warm list entry can still
      // hold the pre-save copy, and answering a save confirmation from it would
      // compare old values against old values and call the edit confirmed.
      const direct = await readBackTripDoc(id, slug, category);
      if (direct.error) {
        return NextResponse.json(
          { found: false, error: 'read_unavailable', message: direct.error },
          { status: 503, headers: noStore }
        );
      }
      if (!direct.found) {
        return NextResponse.json({ found: false }, { status: 404, headers: noStore });
      }
      return NextResponse.json(
        { found: true, docId: direct.docId, item: { ...direct.data, id: direct.data?.id || id } },
        { headers: noStore }
      );
    }
    if (all === 'true') {
      const trips = await getTripsCached();
      return NextResponse.json(trips || [], { headers: noStore });
    }
    if (slug && category) {
      const cleanSlug = String(slug).toLowerCase();
      const cleanCat = String(category).toLowerCase();
      const trips = await getTripsCached();
      const matches = (trips || []).filter(t =>
        t && !t.deleted &&
        String(t.slug || '').toLowerCase() === cleanSlug &&
        String(t.category || '').toLowerCase() === cleanCat
      );
      return NextResponse.json(matches, { headers: noStore });
    }
    return NextResponse.json({ error: 'Missing slug or category' }, { status: 400, headers: noStore });
  } catch (e) {
    console.error('[api/admin/trips] read failed:', e?.message);
    return unavailableResponse('The trip catalogue is temporarily unavailable. Please try again shortly.');
  }
}
