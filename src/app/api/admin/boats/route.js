import { NextResponse } from 'next/server';
import { isAdminRequest } from '@/lib/auth';
import { getBoats, addBoat, updateBoat, deleteBoat, getAllPackages, getAllTrips } from '@/lib/db.admin';
import { normalizeBoat, validateBoat, slugTaken, boatCounts, canDeleteBoat } from '@/lib/boats';

export const dynamic = 'force-dynamic';

// The boat sections: the liveaboard fleet and the Nile cruise ships. Admin only
// — the public site reads them through the catalogue, not through this route.

export async function GET(request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const boats = await getBoats();
    return NextResponse.json(
      { success: true, boats, counts: boatCounts(boats) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    return NextResponse.json({ success: false, error: 'Could not read the boats' }, { status: 500 });
  }
}

export async function POST(request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
  }

  const action = String(body?.action || 'create');
  const id = String(body?.id || '').trim();

  try {
    if (action === 'delete') {
      if (!id) return NextResponse.json({ success: false, error: 'Missing boat' }, { status: 400 });

      // A boat that trips still sail on cannot be deleted: the trips would be
      // left selling a vessel that no longer exists. Hiding is the way to take a
      // boat off the site; deleting is only for a boat nothing points at.
      const [packages, trips] = await Promise.all([
        getAllPackages().catch(() => []),
        getAllTrips().catch(() => []),
      ]);
      const guard = canDeleteBoat(id, { packages, trips });
      if (!guard.ok) {
        return NextResponse.json(
          {
            success: false,
            error: 'This boat is used by trips. Hide it instead of deleting it.',
            code: 'boat-in-use',
            references: guard.references,
          },
          { status: 409 }
        );
      }

      const ok = await deleteBoat(id);
      return NextResponse.json({ success: ok });
    }

    const check = validateBoat(body?.boat || {});
    if (!check.ok) {
      return NextResponse.json({ success: false, errors: check.errors, error: check.errors[0] }, { status: 400 });
    }

    const boats = await getBoats();
    if (slugTaken(boats, check.boat.slug, id || null)) {
      return NextResponse.json(
        { success: false, error: 'Another boat already uses this link. Change the name or the slug.' },
        { status: 409 }
      );
    }

    const boat = normalizeBoat({ ...check.boat, active: body?.boat?.active !== false });

    if (action === 'update') {
      if (!id) return NextResponse.json({ success: false, error: 'Missing boat' }, { status: 400 });
      const ok = await updateBoat(id, boat);
      return NextResponse.json({ success: ok, boat: ok ? { id, ...boat } : null });
    }

    const created = await addBoat(boat);
    if (!created) return NextResponse.json({ success: false, error: 'Could not save the boat' }, { status: 500 });
    return NextResponse.json({ success: true, boat: created });
  } catch (e) {
    console.error('[api/admin/boats] failed:', e?.message);
    return NextResponse.json({ success: false, error: 'Request failed' }, { status: 500 });
  }
}
