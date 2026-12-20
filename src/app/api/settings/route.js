
import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getSettings, saveSettings, getSocialMedia, saveSocialMedia, clearAllData } from '@/lib/db.admin';
import { getCookieFromRequest, verifyAdminToken } from '@/lib/auth';
import { toPublicSettings, stripSecretSettings, sanitizePublicPaymentMethods } from '@/lib/settingsProjection';
import { getSettingsCached, withFallback, unavailableResponse, CACHE_TAGS } from '@/lib/data-cache';
import { PUBLIC_CATALOGUE_HEADERS } from '@/lib/apiHeaders';

export const dynamic = 'force-dynamic';

function isAdmin(request) {
  const adminToken = getCookieFromRequest(request, 'admin_session');
  return verifyAdminToken(adminToken);
}

export async function GET(request) {
  // Admin sessions get the full document so the management UI keeps working.
  // That branch is per-session: it is read uncached and never stored by a
  // shared cache.
  if (isAdmin(request)) {
    try {
      const [settings, social] = await Promise.all([getSettings(), getSocialMedia()]);
      return NextResponse.json({ ...settings, ...social }, {
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate', 'Vary': 'Cookie' },
      });
    } catch (e) {
      console.error('[api/settings] admin read failed:', e?.message);
      return NextResponse.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
  }

  // Public projection: the same allowlisted fields for every visitor, so it can
  // be cached and shared. Never gateway keys, SMTP credentials or staff data.
  try {
    const { data, stale } = await withFallback('settings', getSettingsCached);
    const publicSettings = sanitizePublicPaymentMethods({
      ...toPublicSettings(data.settings),
      ...data.social,
    });
    // One URL, one body for every visitor: shared at the edge instead of a
    // function call per page view. The admin branch above stays uncached.
    const headers = { ...PUBLIC_CATALOGUE_HEADERS };
    if (stale) headers['X-Data-Stale'] = '1';
    return NextResponse.json(publicSettings, { headers });
  } catch (e) {
    console.error('[api/settings] public read failed:', e?.message);
    return unavailableResponse('Site settings are temporarily unavailable. Please try again shortly.');
  }
}

export async function POST(request) {
  try {
    if (!isAdmin(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();

    if (body.type === 'social') {
      const result = await saveSocialMedia(body.data);
      if (result) revalidateTag(CACHE_TAGS.settings);
      return NextResponse.json({ success: result });
    }

    if (body.action === 'clearAllData') {
      const result = await clearAllData();
      return NextResponse.json(result || { success: false });
    }

    // Secrets are stripped here so they can never be written back into
    // the publicly readable settings document. They live in env vars.
    const result = await saveSettings(stripSecretSettings(body));
    if (!result) {
      return NextResponse.json({ success: false, error: 'Failed to save settings to database' }, { status: 500 });
    }
    revalidateTag(CACHE_TAGS.settings);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('API Error saving settings:', e);
    return NextResponse.json({ error: 'Failed to save settings' }, { status: 500 });
  }
}
