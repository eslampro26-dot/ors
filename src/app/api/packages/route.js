import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getPackages, addPackage, deletePackage, updatePackage, readBackPackageDoc, fieldsNotStored } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';
import { getPackagesCached, withFallback, unavailableResponse, CACHE_TAGS } from '@/lib/data-cache';
import { PUBLIC_CATALOGUE_HEADERS } from '@/lib/apiHeaders';
import { enrichRecord, summarizeReport } from '@/lib/contentTranslation';

export const dynamic = 'force-dynamic';
// A save translates the package's title, description and every room name and
// description into the other site languages, which is several provider calls.
export const maxDuration = 60;

const translationReport = (report) => ({
  summary: summarizeReport(report),
  locales: report.locales,
  failed: report.failed.slice(0, 12),
  pending: report.pending.slice(0, 12),
});

// Fields that must never reach a public catalogue response: the agent commission
// rates, the internal offer field, and Firestore bookkeeping. This is the same
// list /api/trips uses, so every public surface behaves identically.
const INTERNAL_FIELDS = [
  'commissionTier1',
  'commissionTier2',
  'commissionTier3',
  'commissionTier4',
  'commissionByTier',
  'boatId',
  'displayPrice',
  'firestoreDocId',
  'createdAt',
  'specialRequests',
  // Where each stored translation came from. Bookkeeping for the admin panel,
  // never part of a public catalogue response.
  'translationMeta',
];

const stripInternalFields = (item) => {
  if (!item || typeof item !== 'object') return item;
  const out = { ...item };
  for (const key of INTERNAL_FIELDS) delete out[key];
  return out;
};

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  // pkgId is the package TYPE (e.g. 'relaxation'), not a document id —
  // 'type' is accepted as an explicit alias for the same filter.
  const pkgId = searchParams.get('pkgId') || searchParams.get('type');

  if (!pkgId) {
    return NextResponse.json({ error: 'Missing pkgId' }, { status: 400 });
  }

  // A package type list is the same body for every visitor, so it is shared at
  // the edge instead of re-running a function per page view. Prices here are
  // display only; the charge is computed server-side by /api/booking-quote.
  // The admin panel reads this same route after saving a package, and it must
  // see its own write at once, so an admin session is never served from the
  // shared copy.
  const publicHeaders = isAdminRequest(request)
    ? { 'Cache-Control': 'no-store', 'Netlify-CDN-Cache-Control': 'no-store', Vary: 'Cookie' }
    : { ...PUBLIC_CATALOGUE_HEADERS };

  try {
    const { data: packages, stale } = await withFallback('packages', getPackagesCached);
    if (stale) publicHeaders['X-Data-Stale'] = '1';
    // An empty type is a valid state (nothing published yet) — 200 with an
    // empty list. A read failure is not: it returns 503 from the catch below.
    // seededFromTrip marks a document scripts/seed-packages.mjs copied out of a
    // city trip. Those are city services, not packages: the package pages and
    // the sitemap already skip them, so the API must not hand them out either.
    const filtered = packages
      .filter(p => String(p.pkgId) === String(pkgId) && !p.deleted && !p.seededFromTrip)
      .map(stripInternalFields);
    return NextResponse.json(filtered, { headers: publicHeaders });
  } catch (e) {
    console.error('[api/packages] read failed:', e?.message);
    return unavailableResponse('The package catalogue is temporarily unavailable. Please try again shortly.');
  }
}

export async function POST(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { pkgId, ...packageData } = await request.json();
    if (!pkgId) {
      return NextResponse.json({ error: 'Missing pkgId' }, { status: 400 });
    }
    // Translate before storing, so the public package pages render per locale
    // from the document itself. Failures are recorded, never fatal.
    const resetFields = Array.isArray(packageData.resetTranslations) ? packageData.resetTranslations : [];
    const { doc: packageToStore, report } = await enrichRecord({ kind: 'package', incoming: packageData, stored: {}, reset: resetFields });
    delete packageToStore.resetTranslations;
    const result = await addPackage(pkgId, packageToStore);
    if (!result) {
      return NextResponse.json({ error: 'write_failed', message: 'فشل إضافة الباقة: تعذّر الوصول إلى قاعدة البيانات.' }, { status: 500 });
    }
    const addReadBack = await readBackPackageDoc(pkgId, result.id);
    if (!addReadBack.found) {
      return NextResponse.json({
        error: 'write_not_confirmed',
        message: 'تم إرسال الإضافة لكن تعذّر التأكد منها: لم نتمكن من قراءة السجل الجديد.',
        reason: addReadBack.error || 'not_found',
      }, { status: addReadBack.error ? 503 : 500 });
    }
    const addNotStored = fieldsNotStored(packageToStore, addReadBack.data);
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
      notifySearchEngines({ url: `/packages/${pkgId}` });
    } catch (err) {
      console.warn('[packages API] Failed to trigger indexing notification:', err.message);
    }
    revalidateTag(CACHE_TAGS.packages);
    return NextResponse.json({ ...result, translations: translationReport(report), message: 'تمت إضافة الباقة بنجاح!' }, { status: 201 });
  } catch (e) {
    console.error('API Error adding package:', e);
    return NextResponse.json({ error: 'فشل إضافة الباقة' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { pkgId, id, ...packageData } = await request.json();
    if (!pkgId || !id) {
      return NextResponse.json({ error: 'Missing pkgId or id' }, { status: 400 });
    }
    // Compare against the stored document so a language a person edited by hand
    // is kept, and only text this system generated is regenerated.
    const before = await readBackPackageDoc(pkgId, id);
    const resetFields = Array.isArray(packageData.resetTranslations) ? packageData.resetTranslations : [];
    const { doc: packageToStore, report } = await enrichRecord({
      kind: 'package',
      incoming: { ...packageData, pkgId: String(pkgId) },
      stored: before.found ? before.data : {},
      reset: resetFields,
    });
    // "Reset to auto" is an instruction for this save, not a stored field.
    delete packageToStore.resetTranslations;
    const sentPackage = packageToStore;
    const result = await updatePackage(pkgId, id, sentPackage);
    if (!result) {
      // Storage failure, not a missing record: the update path upserts, so a
      // false here can only come from the write throwing.
      return NextResponse.json({
        error: 'write_failed',
        message: 'لم يتم حفظ التغييرات: تعذّر الوصول إلى قاعدة البيانات. حاول مرة أخرى.',
      }, { status: 500 });
    }

    const readBack = await readBackPackageDoc(pkgId, id);
    if (!readBack.found) {
      return NextResponse.json({
        error: 'write_not_confirmed',
        message: 'تم إرسال الحفظ لكن تعذّر التأكد منه: لم نتمكن من قراءة السجل بعد الحفظ.',
        reason: readBack.error || 'not_found',
      }, { status: readBack.error ? 503 : 500 });
    }
    const notStored = fieldsNotStored(sentPackage, readBack.data);
    if (notStored.length > 0) {
      return NextResponse.json({
        error: 'write_not_confirmed',
        message: 'تم إرسال الحفظ لكن القيم المخزّنة لا تطابق ما تم إرساله.',
        fields: notStored,
      }, { status: 500 });
    }

    // Ping Search Engines dynamically
    try {
      const { notifySearchEngines } = await import('@/lib/indexing');
      notifySearchEngines({ url: `/packages/${pkgId}` });
    } catch (err) {
      console.warn('[packages API] Failed to trigger indexing notification on update:', err.message);
    }
    revalidateTag(CACHE_TAGS.packages);
    return NextResponse.json({ success: true, verified: true, translations: translationReport(report), message: 'تم تحديث الباقة بنجاح!' });
  } catch (e) {
    console.error('API Error updating package:', e);
    return NextResponse.json({ error: 'فشل تحديث الباقة' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { pkgId, id } = await request.json();
    if (!pkgId || !id) {
      return NextResponse.json({ error: 'Missing pkgId or id' }, { status: 400 });
    }
    // Same rule as trips: report the delete from the state of the store after it.
    const before = await readBackPackageDoc(pkgId, id);
    if (before.error) {
      return NextResponse.json({
        error: 'delete_not_confirmed',
        message: 'تعذّر التحقق من السجل قبل الحذف: قاعدة البيانات غير متاحة.',
        reason: before.error,
      }, { status: 503 });
    }

    const result = await deletePackage(pkgId, id);
    const after = await readBackPackageDoc(pkgId, id);

    if (after.error) {
      return NextResponse.json({
        error: 'delete_not_confirmed',
        message: 'تم إرسال الحذف لكن تعذّر التأكد منه: لم نتمكن من قراءة السجل بعد الحذف.',
        reason: after.error,
      }, { status: 503 });
    }

    if (after.found) {
      return NextResponse.json({
        error: result ? 'delete_not_confirmed' : 'delete_failed',
        message: result
          ? 'أبلغ النظام عن نجاح الحذف لكن السجل ما زال موجوداً. لم يتم حذف أي شيء.'
          : 'تعذّر الوصول إلى قاعدة البيانات. لم يتم حذف أي شيء.',
      }, { status: 500 });
    }

    revalidateTag(CACHE_TAGS.packages);
    if (!before.found) {
      return NextResponse.json({ success: true, already_absent: true, message: 'السجل غير موجود بالفعل.' });
    }
    return NextResponse.json({
      success: true,
      removed: true,
      tombstone: !!result,
      message: result ? 'تم حذف الباقة بنجاح!' : 'تم حذف السجل، لكن تعذّر تسجيل علامة الحذف.',
    });
  } catch (e) {
    console.error('API Error deleting package:', e);
    return NextResponse.json({ error: 'فشل حذف الباقة' }, { status: 500 });
  }
}
