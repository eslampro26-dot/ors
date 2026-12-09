import { NextResponse } from 'next/server';
import { getTrips, getAllTrips, getAllPackages, addTrip, updateTrip, deleteTrip } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get('slug');
    const category = searchParams.get('category');
    const all = searchParams.get('all');
    const id = searchParams.get('id');

    // Single-item lookup for checkout validation: resolves against both the
    // trips and packages collections server-side.
    if (id) {
      const [trips, packages] = await Promise.all([getAllTrips().catch(() => []), getAllPackages().catch(() => [])]);
      const match = [...(trips || []), ...(packages || [])].find(t =>
        String(t.id) === String(id) || String(t.firestoreDocId) === String(id)
      );
      if (!match) {
        return NextResponse.json({ error: 'Item not found' }, { status: 404 });
      }
      return NextResponse.json(match, {
        headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120' }
      });
    }

    if (all === 'true') {
      const allTrips = await getAllTrips();
      return NextResponse.json(allTrips || [], {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        }
      });
    }

    if (slug && category) {
      const trips = await getTrips(slug, category);
      return NextResponse.json(trips || [], {
        headers: {
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120',
        }
      });
    }

    return NextResponse.json({ error: 'Missing slug or category' }, { status: 400 });
  } catch (e) {
    console.error('API Error fetching trips:', e);
    return NextResponse.json([], { status: 200 });
  }
}

export async function POST(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { slug, category, ...tripData } = await request.json();
    if (!slug || !category) {
      return NextResponse.json({ error: 'Missing slug or category' }, { status: 400 });
    }
    const result = await addTrip(slug, category, tripData);
    if (!result) {
      return NextResponse.json({ error: 'فشل إضافة الرحلة' }, { status: 500 });
    }
    // Ping Search Engines dynamically
    try {
      const { notifySearchEngines } = await import('@/lib/indexing');
      notifySearchEngines({ url: `/city/${slug}/${category}` });
    } catch (err) {
      console.warn('[trips API] Failed to trigger indexing notification:', err.message);
    }
    return NextResponse.json({ ...result, message: 'تمت إضافة الرحلة بنجاح!' }, { status: 201 });
  } catch (e) {
    console.error('API Error adding trip:', e);
    return NextResponse.json({ error: 'فشل إضافة الرحلة' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    const { id, slug, category } = body;
    if (!id) {
      return NextResponse.json({ error: 'Missing trip ID' }, { status: 400 });
    }
    const result = await updateTrip(id, body);
    if (result) {
      // Ping Search Engines dynamically
      if (slug && category) {
        try {
          const { notifySearchEngines } = await import('@/lib/indexing');
          notifySearchEngines({ url: `/city/${slug}/${category}` });
        } catch (err) {
          console.warn('[trips API] Failed to trigger indexing notification on update:', err.message);
        }
      }
      return NextResponse.json({ success: true, message: 'تم تحديث الرحلة بنجاح!' });
    } else {
      return NextResponse.json({ error: 'لم يتم العثور على الرحلة أو فشل التحديث' }, { status: 404 });
    }
  } catch (e) {
    console.error('API Error updating trip:', e);
    return NextResponse.json({ error: 'فشل تحديث الرحلة' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { slug, category, id } = await request.json();
    if (!slug || !category || !id) {
      return NextResponse.json({ error: 'Missing slug, category, or trip ID' }, { status: 400 });
    }
    const result = await deleteTrip(slug, category, id);
    if (result) {
      return NextResponse.json({ success: true, message: 'تم حذف الرحلة بنجاح!' });
    } else {
      return NextResponse.json({ error: 'لم يتم العثور على الرحلة أو فشل الحذف' }, { status: 404 });
    }
  } catch (e) {
    console.error('API Error deleting trip:', e);
    return NextResponse.json({ error: 'فشل حذف الرحلة' }, { status: 500 });
  }
}
