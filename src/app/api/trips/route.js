import { NextResponse } from 'next/server';
import { getTrips, getAllTrips, getAllPackages, addTrip, updateTrip, deleteTrip } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Fields needed by catalog listings and global search. The full documents carry
// ~800KB each (10-language descriptions, videos, galleries) — far more than any
// list view needs.
const LIST_FIELDS = [
  'id', 'slug', 'category', 'city',
  'title', 'titles',
  'titleAr', 'titleEn', 'titleDe', 'titleFr', 'titleEs', 'titleIt', 'titleRu', 'titleTr', 'titleZh', 'titleJa',
  'description', 'descriptionAr', 'descriptionEn',
  'price',
  'economyPrice', 'businessPrice', 'vipPrice',
  'childPrice', 'infantPrice', 'additionalPersonPrice',
  'economyChildPrice', 'economyInfantPrice', 'economyAdditionalPersonPrice',
  'businessChildPrice', 'businessInfantPrice', 'businessAdditionalPersonPrice',
  'vipChildPrice', 'vipInfantPrice', 'vipAdditionalPersonPrice',
  'enableTiers', 'displayPrice',
  'image', 'images', 'duration', 'locationUrl', 'rating', 'reviews',
  'deleted'
];

// Fields that must never reach public catalog responses: agent commission
// internals and Firestore bookkeeping ids/timestamps.
const INTERNAL_FIELDS = ['commissionTier1', 'commissionTier2', 'commissionTier3', 'commissionTier4', 'firestoreDocId', 'createdAt', 'specialRequests'];

const stripInternalFields = (t) => {
  if (!t || typeof t !== 'object') return t;
  const out = { ...t };
  for (const k of INTERNAL_FIELDS) delete out[k];
  return out;
};

// API routes must never emit data: URIs — they are megabytes of base64.
// Post-migration these fields hold /api/trip-image URLs; anything still
// embedded is dropped so clients fall back to placeholders.
const stripDataUriImages = (t) => {
  if (!t || typeof t !== 'object') return t;
  const out = { ...t };
  if (typeof out.image === 'string' && out.image.startsWith('data:')) delete out.image;
  if (Array.isArray(out.images)) {
    const urls = out.images.filter(i => typeof i === 'string' && !i.startsWith('data:'));
    if (urls.length) out.images = urls; else delete out.images;
  }
  return out;
};

const slimTrip = (t) => {
  const out = {};
  for (const k of LIST_FIELDS) if (t[k] !== undefined) out[k] = t[k];
  // Base64 data-URI images are megabytes per document — listings fall back to
  // a placeholder thumbnail; full images remain available on the detail routes.
  if (typeof out.image === 'string' && out.image.startsWith('data:')) delete out.image;
  if (Array.isArray(out.images)) {
    const urls = out.images.filter(i => typeof i === 'string' && !i.startsWith('data:'));
    if (urls.length) out.images = urls.slice(0, 4); else delete out.images;
  }
  return out;
};

// Short-lived in-memory cache: the catalog changes rarely and this endpoint is
// unauthenticated, so repeated hits should not re-read all of Firestore.
let allTripsCache = { at: 0, data: null };
const ALL_TRIPS_TTL_MS = 60 * 1000;

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get('slug');
    const category = searchParams.get('category');
    const all = searchParams.get('all');
    const id = searchParams.get('id');
    // Admin sessions get the full documents (commission tiers, firestore ids);
    // public callers get the stripped projection.
    const isAdmin = isAdminRequest(request);
    const adminHeaders = { 'Cache-Control': 'no-store' };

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
      return NextResponse.json(isAdmin ? match : stripDataUriImages(stripInternalFields(match)), {
        headers: isAdmin
          ? adminHeaders
          : { 'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=30, stale-while-revalidate=120' }
      });
    }

    if (all === 'true') {
      if (isAdmin) {
        const allTrips = await getAllTrips();
        return NextResponse.json(allTrips || [], { headers: adminHeaders });
      }
      if (!allTripsCache.data || Date.now() - allTripsCache.at > ALL_TRIPS_TTL_MS) {
        const allTrips = await getAllTrips();
        allTripsCache = { at: Date.now(), data: (allTrips || []).map(slimTrip) };
      }
      return NextResponse.json(allTripsCache.data, {
        headers: {
          'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=60, stale-while-revalidate=120',
        }
      });
    }

    if (slug && category) {
      const trips = await getTrips(slug, category);
      return NextResponse.json(isAdmin ? (trips || []) : (trips || []).map(t => stripDataUriImages(stripInternalFields(t))), {
        headers: isAdmin
          ? adminHeaders
          : {
              'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=30, stale-while-revalidate=120',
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
