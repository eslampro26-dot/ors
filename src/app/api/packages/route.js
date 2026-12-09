import { NextResponse } from 'next/server';
import { getPackages, addPackage, deletePackage, updatePackage } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';


export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    // pkgId is the package TYPE (e.g. 'relaxation'), not a document id —
    // 'type' is accepted as an explicit alias for the same filter.
    const pkgId = searchParams.get('pkgId') || searchParams.get('type');

    if (pkgId) {
      const pkgs = await getPackages(pkgId);
      if (pkgs && pkgs.length > 0) {
        return NextResponse.json(pkgs, {
          headers: {
            'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=30, stale-while-revalidate=120',
          }
        });
      } else {
        return NextResponse.json({ error: 'لم يتم العثور على باقات لهذا النوع', data: [] }, { status: 404 });
      }
    }

    return NextResponse.json({ error: 'Missing pkgId' }, { status: 400 });
  } catch (e) {
    console.error('API Error fetching packages:', e);
    return NextResponse.json({ error: 'فشل جلب الباقات', data: [] }, { status: 500 });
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
    const result = await updatePackage(pkgId, id, packageData);
    if (result) {
      // Ping Search Engines dynamically
      try {
        const { notifySearchEngines } = await import('@/lib/indexing');
        notifySearchEngines({ url: `/packages/${pkgId}` });
      } catch (err) {
        console.warn('[packages API] Failed to trigger indexing notification on update:', err.message);
      }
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
      return NextResponse.json({ success: true, message: 'تم حذف الباقة بنجاح!' });
    } else {
      return NextResponse.json({ error: 'لم يتم العثور على الباقة أو فشل الحذف' }, { status: 404 });
    }
  } catch (e) {
    console.error('API Error deleting package:', e);
    return NextResponse.json({ error: 'فشل حذف الباقة' }, { status: 500 });
  }
}
