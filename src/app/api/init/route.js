
import { NextResponse } from 'next/server';
import { initializeDB } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';

/**
 * GET /api/init
 * Admin-only — seeds the database only if it's not already initialized.
 * Safe to call multiple times (idempotent).
 */
export const dynamic = 'force-dynamic';
export async function GET(request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await initializeDB();
    return NextResponse.json({ success: true, message: 'Database ready' });
  } catch (e) {
    console.error('Init error:', e);
    return NextResponse.json({ error: 'Failed to initialize database', details: e.message }, { status: 500 });
  }
}

/**
 * POST /api/init
 * Admin-only database initialization.
 */
export async function POST(request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await initializeDB();
    return NextResponse.json({ success: true, message: 'Database initialized successfully' });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to initialize database' }, { status: 500 });
  }
}
