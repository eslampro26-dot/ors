import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { addTrip, updateTrip, deleteTrip } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';
import { getTripsCached, getPackagesCached, withFallback, unavailableResponse, CACHE_TAGS } from '@/lib/data-cache';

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
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug');
  const category = searchParams.get('category');
  const all = searchParams.get('all');
  const id = searchParams.get('id');

  // Admin sessions get the full documents (commission tiers, firestore ids) and
  // must never be stored by a shared cache - but they read the same tagged
  // catalogue as the public pages instead of re-reading whole collections per
  // request. An admin save calls revalidateTag, so the panel still shows its own
  // edit immediately.
  if (isAdminRequest(request)) {
    const noStore = { 'Cache-Control': 'no-store' };
    try {
      if (id) {
        const [trips, packages] = await Promise.all([getTripsCached(), getPackagesCached()]);
        const match = [...(trips || []), ...(packages || [])].find(t =>
          String(t.id) === String(id) || String(t.firestoreDocId) === String(id)
        );
        if (!match) return NextResponse.json({ error: 'Item not found' }, { status: 404, headers: noStore });
        return NextResponse.json(match, { headers: noStore });
      }
      if (all === 'true') {
        return NextResponse.json((await getTripsCached()) || [], { headers: noStore });
      }
      if (slug && category) {
        const cleanSlug = String(slug).toLowerCase();
        const cleanCat = String(category).toLowerCase();
        const trips = (await getTripsCached()) || [];
        const matches = trips.filter(t =>
          t && !t.deleted &&
          String(t.slug || '').toLowerCase() === cleanSlug &&
          String(t.category || '').toLowerCase() === cleanCat
        );
        return NextResponse.json(matches, { headers: noStore });
      }
      return NextResponse.json({ error: 'Missing slug or category' }, { status: 400, headers: noStore });
    } catch (e) {
      console.error('[api/trips] admin read failed:', e?.message);
      return NextResponse.json({ error: 'unavailable' }, { status: 503, headers: noStore });
    }
  }

  // Public path: one cached catalogue read, then filter in memory. This is the
  // difference between several whole-collection Firestore reads per page view
  // and at most one per five minutes.
  const publicHeaders = {
    'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=60, stale-while-revalidate=300',
  };
  try {
    const { data: trips, stale } = await withFallback('trips', getTripsCached);
    if (stale) publicHeaders['X-Data-Stale'] = '1';

    if (id) {
      const { data: packages } = await withFallback('packages', getPackagesCached);
      const match = [...trips, ...packages].find(t =>
        String(t.id) === String(id) || String(t.firestoreDocId) === String(id)
      );
      if (!match) return NextResponse.json({ error: 'Item not found' }, { status: 404, headers: publicHeaders });
      return NextResponse.json(stripDataUriImages(stripInternalFields(match)), { headers: publicHeaders });
    }

    if (all === 'true') {
      return NextResponse.json(trips.map(slimTrip), { headers: publicHeaders });
    }

    if (slug && category) {
      const cleanSlug = String(slug).toLowerCase();
      const cleanCat = String(category).toLowerCase();
      const matches = trips.filter(t =>
        !t.deleted &&
        String(t.slug || '').toLowerCase() === cleanSlug &&
        String(t.category || '').toLowerCase() === cleanCat
      );
      return NextResponse.json(matches.map(t => stripDataUriImages(stripInternalFields(t))), { headers: publicHeaders });
    }

    return NextResponse.json({ error: 'Missing slug or category' }, { status: 400, headers: publicHeaders });
  } catch (e) {
    console.error('[api/trips] public read failed:', e?.message);
    return unavailableResponse('The trip catalogue is temporarily unavailable. Please try again shortly.');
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
    revalidateTag(CACHE_TAGS.trips);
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
      revalidateTag(CACHE_TAGS.trips);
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
      revalidateTag(CACHE_TAGS.trips);
      return NextResponse.json({ success: true, message: 'تم حذف الرحلة بنجاح!' });
    } else {
      return NextResponse.json({ error: 'لم يتم العثور على الرحلة أو فشل الحذف' }, { status: 404 });
    }
  } catch (e) {
    console.error('API Error deleting trip:', e);
    return NextResponse.json({ error: 'فشل حذف الرحلة' }, { status: 500 });
  }
}
