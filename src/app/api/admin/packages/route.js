import { NextResponse } from 'next/server';
import { isAdminRequest } from '@/lib/auth';
import { getPackagesCached, unavailableResponse } from '@/lib/data-cache';
import { readBackPackageDoc } from '@/lib/db.admin';

export const dynamic = 'force-dynamic';

// Admin-only read path for packages.
//
// It is a separate URL on purpose. The public /api/packages response is shared
// cached (s-maxage=60, stale-while-revalidate=300) under one cache key that does
// not vary by cookie, so a panel read of that URL can be answered by the copy
// taken before the save. A distinct path cannot be served from that entry, and
// middleware already gives every non-public /api route "no-store, no-cache,
// must-revalidate" plus "Vary: Cookie".
export async function GET(request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const pkgId = searchParams.get('pkgId') || searchParams.get('type');
  const id = searchParams.get('id');
  const noStore = { 'Cache-Control': 'private, no-store, max-age=0' };

  if (id) {
    // Same single-record confirmation read as trips: the document itself, never
    // the tagged list cache.
    const direct = await readBackPackageDoc(pkgId, id);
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

  if (!pkgId) {
    return NextResponse.json({ error: 'Missing pkgId' }, { status: 400 });
  }

  try {
    // No snapshot fallback here on purpose. The panel is checking whether a save
    // landed; answering with the deployment snapshot would look like a durable
    // read-back that silently reverted the edit. If the authoritative read is
    // unavailable the panel is told so.
    const packages = await getPackagesCached();
    // A copy seeded out of a city trip is a city service, not a package; the
    // panel must not count it as one.
    const filtered = (packages || []).filter(
      p => String(p.pkgId) === String(pkgId) && !p.deleted && !p.seededFromTrip
    );
    return NextResponse.json(filtered, {
      headers: { 'Cache-Control': 'private, no-store, max-age=0' },
    });
  } catch (e) {
    console.error('[api/admin/packages] read failed:', e?.message);
    return unavailableResponse('The package catalogue is temporarily unavailable. Please try again shortly.');
  }
}
