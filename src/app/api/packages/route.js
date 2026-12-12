import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getPackages, addPackage, deletePackage, updatePackage } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';
import { getPackagesCached, withFallback, unavailableResponse, CACHE_TAGS } from '@/lib/data-cache';


export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  // pkgId is the package TYPE (e.g. 'relaxation'), not a document id —
  // 'type' is accepted as an explicit alias for the same filter.
  const pkgId = searchParams.get('pkgId') || searchParams.get('type');

  if (!pkgId) {
    return NextResponse.json({ error: 'Missing pkgId' }, { status: 400 });
  }

  const publicHeaders = {
    'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=60, stale-while-revalidate=300',
  };

  try {
    const { data: packages, stale } = await withFallback('packages', getPackagesCached);
    if (stale) publicHeaders['X-Data-Stale'] = '1';
    // An empty type is a valid state (nothing published yet) — 200 with an
    // empty list. A read failure is not: it returns 503 from the catch below.
    const filtered = packages.filter(p => String(p.pkgId) === String(pkgId) && !p.deleted);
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
    const result = await addPackage(pkgId, packageData);
    if (!result) {
      return NextResponse.json({ error: 'فشل إضافة الباقة' }, { status: 500 });
    }
    // Ping Search Engines dynamically
    try {
      const { notifySearchEngines } = await import('@/lib/indexing');
      notifySearchEngines({ url: `/packages/${pkgId}` });
    } catch (err) {
      console.warn('[packages API] Failed to trigger indexing notification:', err.message);
    }
    revalidateTag(CACHE_TAGS.packages);
    return NextResponse.json({ ...result, message: 'تمت إضافة الباقة بنجاح!' }, { status: 201 });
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
    const result = await updatePackage(pkgId, id, { ...packageData, pkgId: String(pkgId) });
    if (result) {
      // Ping Search Engines dynamically
      try {
        const { notifySearchEngines } = await import('@/lib/indexing');
        notifySearchEngines({ url: `/packages/${pkgId}` });
      } catch (err) {
        console.warn('[packages API] Failed to trigger indexing notification on update:', err.message);
      }
      revalidateTag(CACHE_TAGS.packages);
      return NextResponse.json({ success: true, message: 'تم تحديث الباقة بنجاح!' });
    } else {
      return NextResponse.json({ error: 'لم يتم العثور على الباقة أو فشل التحديث' }, { status: 404 });
    }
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
    const result = await deletePackage(pkgId, id);
    if (result) {
      revalidateTag(CACHE_TAGS.packages);
      return NextResponse.json({ success: true, message: 'تم حذف الباقة بنجاح!' });
    } else {
      return NextResponse.json({ error: 'لم يتم العثور على الباقة أو فشل الحذف' }, { status: 404 });
    }
  } catch (e) {
    console.error('API Error deleting package:', e);
    return NextResponse.json({ error: 'فشل حذف الباقة' }, { status: 500 });
  }
}
