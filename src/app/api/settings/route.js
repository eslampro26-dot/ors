
import { NextResponse } from 'next/server';
import { getSettings, saveSettings, getSocialMedia, saveSocialMedia, clearAllData } from '@/lib/db.admin';
import { getCookieFromRequest, verifyAdminToken } from '@/lib/auth';
import { toPublicSettings, stripSecretSettings, sanitizePublicPaymentMethods } from '@/lib/settingsProjection';

export const dynamic = 'force-dynamic';

function isAdmin(request) {
  const adminToken = getCookieFromRequest(request, 'admin_session');
  return verifyAdminToken(adminToken);
}

export async function GET(request) {
  try {
    const [settings, social] = await Promise.all([getSettings(), getSocialMedia()]);

    // Admins get the full document so the management UI keeps working.
    // Everyone else gets the explicit public allowlist only — never
    // gateway keys, SMTP credentials, or staff/commission data.
    const merged = isAdmin(request)
      ? { ...settings, ...social }
      : sanitizePublicPaymentMethods({ ...toPublicSettings(settings), ...social });

    return NextResponse.json(merged, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0',
      }
    });
  } catch (e) {
    console.error('API Error fetching settings:', e);
    return NextResponse.json({}, { status: 500 });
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
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('API Error saving settings:', e);
    return NextResponse.json({ error: 'Failed to save settings' }, { status: 500 });
  }
}
