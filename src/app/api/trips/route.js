import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { addTrip, updateTrip, deleteTrip, readBackTripDoc, fieldsNotStored } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';
import { PUBLIC_CATALOGUE_HEADERS } from '@/lib/apiHeaders';
import { getTripsCached, getPackagesCached, withFallback, unavailableResponse, CACHE_TAGS } from '@/lib/data-cache';
import { enrichRecord, summarizeReport } from '@/lib/contentTranslation';

export const dynamic = 'force-dynamic';
// A save now translates the record's text into the other site languages, which
// is several provider calls. The default function limit is shorter than that.
export const maxDuration = 60;

// What the panel gets back about the translation work, so it can say which
// languages were generated and which are still open.
const translationReport = (report) => ({
  summary: summarizeReport(report),
  locales: report.locales,
  failed: report.failed.slice(0, 12),
  pending: report.pending.slice(0, 12),
});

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
  'childPrice', 'infantPrice', 'additionalPersonPrice', 'extraPersonTiers',
  'economyChildPrice', 'economyInfantPrice', 'economyAdditionalPersonPrice',
  'businessChildPrice', 'businessInfantPrice', 'businessAdditionalPersonPrice',
  'vipChildPrice', 'vipInfantPrice', 'vipAdditionalPersonPrice',
  'economyExtraPersonPrices', 'businessExtraPersonPrices', 'vipExtraPersonPrices',
  'enableTiers', 'displayPrice', 'confirmationType', 'collectPayment',
  'image', 'images', 'duration', 'locationUrl', 'rating', 'reviews',
  // The per-service choices the booking form needs: which extras this service
  // offers and which weekdays it runs on.
  'specialRequests', 'allowedAddons', 'availableDays', 'availableDates', 'stopSale',
  'deleted'
];

// Fields that must never reach public catalog responses: agent commission
// internals and Firestore bookkeeping ids/timestamps.
const INTERNAL_FIELDS = ['commissionTier1', 'commissionTier2', 'commissionTier3', 'commissionTier4', 'commissionByTier', 'firestoreDocId', 'createdAt', 'translationMeta'];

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
    const noStore = { 'Cache-Control': 'no-store', 'Netlify-CDN-Cache-Control': 'no-store' };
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
  // The data cache already collapses Firestore reads. Category lists are the
  // same body for every visitor, so they are shared at the edge; a single trip
  // by id is read by the checkout page, so it stays uncacheable - a guest must
  // never see a price from a stored copy.
  const publicHeaders = id
    ? { 'Cache-Control': 'no-store', 'Netlify-CDN-Cache-Control': 'no-store' }
    : { ...PUBLIC_CATALOGUE_HEADERS };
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
    // Translate the content into the other site languages before it is stored,
    // so no public page ever waits on a translation provider. A provider that
    // fails leaves the field empty and records the failure; it never blocks the
    // save and never writes English into another language.
    const resetFields = Array.isArray(tripData.resetTranslations) ? tripData.resetTranslations : [];
    const { doc: tripToStore, report } = await enrichRecord({ kind: 'trip', incoming: tripData, stored: {}, reset: resetFields });
    // A request-only instruction, never a field on the record.
    delete tripToStore.resetTranslations;
    const result = await addTrip(slug, category, tripToStore);
    if (!result) {
      return NextResponse.json({ error: 'write_failed', message: 'فشل إضافة الرحلة: تعذّر الوصول إلى قاعدة البيانات.' }, { status: 500 });
    }
    // Same rule as update: the new record has to read back with the values that
    // were sent before the add is reported as done.
    const addReadBack = await readBackTripDoc(result.id, slug, category);
    if (!addReadBack.found) {
      return NextResponse.json({
        error: 'write_not_confirmed',
        message: 'تم إرسال الإضافة لكن تعذّر التأكد منها: لم نتمكن من قراءة السجل الجديد.',
        reason: addReadBack.error || 'not_found',
      }, { status: addReadBack.error ? 503 : 500 });
    }
    const addNotStored = fieldsNotStored(tripToStore, addReadBack.data);
    if (addNotStored.length > 0) {
      return NextResponse.json({
        error: 'write_not_confirmed',
        message: 'تم إرسال الإضافة لكن القيم المخزّنة لا تطابق ما تم إرساله.',
        fields: addNotStored,
      }, { status: 500 });
    }
    // Ping Search Engines dynamically
    try {
      const { notifySearchEngines } = await import('@/lib/indexing');
      notifySearchEngines({ url: `/city/${slug}/${category}` });
    } catch (err) {
      console.warn('[trips API] Failed to trigger indexing notification:', err.message);
    }
    revalidateTag(CACHE_TAGS.trips);
    return NextResponse.json({ ...result, translations: translationReport(report), message: 'تمت إضافة الرحلة بنجاح!' }, { status: 201 });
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
    // The stored copy is what the translation merge compares against: it knows
    // which languages a person already edited by hand and which this system
    // generated from the previous English text.
    const before = await readBackTripDoc(id, slug || body.city, category || body.category);
    const resetFields = Array.isArray(body.resetTranslations) ? body.resetTranslations : [];
    const { doc: tripToStore, report } = await enrichRecord({
      kind: 'trip',
      incoming: body,
      stored: before.found ? before.data : {},
      reset: resetFields,
    });
    // "Reset to auto" is an instruction for this save, not a stored field.
    delete tripToStore.resetTranslations;
    const result = await updateTrip(id, tripToStore);
    if (!result) {
      // updateTrip only returns false when the write itself threw, so this is a
      // storage failure. It used to be reported as 404 "not found", which hid the
      // real cause, and a write that never landed must never be reported as saved.
      return NextResponse.json({
        error: 'write_failed',
        message: 'لم يتم حفظ التغييرات: تعذّر الوصول إلى قاعدة البيانات. حاول مرة أخرى.',
      }, { status: 500 });
    }

    // Read the exact document back and compare the fields that were sent before
    // anything is reported as saved.
    const readBack = await readBackTripDoc(id, slug || body.city, category || body.category);
    if (!readBack.found) {
      return NextResponse.json({
        error: 'write_not_confirmed',
        message: 'تم إرسال الحفظ لكن تعذّر التأكد منه: لم نتمكن من قراءة السجل بعد الحفظ.',
        reason: readBack.error || 'not_found',
      }, { status: readBack.error ? 503 : 500 });
    }
    const notStored = fieldsNotStored(tripToStore, readBack.data);
    if (notStored.length > 0) {
      return NextResponse.json({
        error: 'write_not_confirmed',
        message: 'تم إرسال الحفظ لكن القيم المخزّنة لا تطابق ما تم إرساله.',
        fields: notStored,
      }, { status: 500 });
    }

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
    return NextResponse.json({ success: true, verified: true, translations: translationReport(report), message: 'تم تحديث الرحلة بنجاح!' });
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
    // A delete is a write: it is reported from what the store says afterwards, not
    // from the fact that the delete call resolved.
    const before = await readBackTripDoc(id, slug, category);
    if (before.error) {
      return NextResponse.json({
        error: 'delete_not_confirmed',
        message: 'تعذّر التحقق من السجل قبل الحذف: قاعدة البيانات غير متاحة.',
        reason: before.error,
      }, { status: 503 });
    }

    const result = await deleteTrip(slug, category, id);
    const after = await readBackTripDoc(id, slug, category);

    if (after.error) {
      return NextResponse.json({
        error: 'delete_not_confirmed',
        message: 'تم إرسال الحذف لكن تعذّر التأكد منه: لم نتمكن من قراءة السجل بعد الحذف.',
        reason: after.error,
      }, { status: 503 });
    }

    if (after.found) {
      // Still there. Either the write never reached storage, or it claimed to
      // succeed and did not. Both are failures the panel has to show.
      return NextResponse.json({
        error: result ? 'delete_not_confirmed' : 'delete_failed',
        message: result
          ? 'أبلغ النظام عن نجاح الحذف لكن السجل ما زال موجوداً. لم يتم حذف أي شيء.'
          : 'تعذّر الوصول إلى قاعدة البيانات. لم يتم حذف أي شيء.',
      }, { status: 500 });
    }

    revalidateTag(CACHE_TAGS.trips);
    if (!before.found) {
      return NextResponse.json({ success: true, already_absent: true, message: 'السجل غير موجود بالفعل.' });
    }
    return NextResponse.json({
      success: true,
      removed: true,
      // deleteTrip also writes a tombstone that hides static sample trips. If that
      // part failed the documents are gone but the sample may come back.
      tombstone: !!result,
      message: result ? 'تم حذف الرحلة بنجاح!' : 'تم حذف السجل، لكن تعذّر تسجيل علامة الحذف.',
    });
  } catch (e) {
    console.error('API Error deleting trip:', e);
    return NextResponse.json({ error: 'فشل حذف الرحلة' }, { status: 500 });
  }
}
