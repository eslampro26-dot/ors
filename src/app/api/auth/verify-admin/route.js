import { NextResponse } from 'next/server';
import { getCookieFromRequest, verifyAdminToken } from '@/lib/auth';

/**
 * GET /api/auth/verify-admin
 * Verifies that the request carries a valid signed admin_session cookie.
 * Returns 401 for missing, forged, or expired sessions.
 */
export const dynamic = 'force-dynamic';
export async function GET(request) {
  const token = getCookieFromRequest(request, 'admin_session');
  if (!verifyAdminToken(token)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}
