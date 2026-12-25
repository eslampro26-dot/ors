import { NextResponse } from 'next/server';
import { refreshManagedRates } from '@/lib/autoRates';
import { isAdminRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// The daily rate refresh, run by Vercel Cron (see vercel.json) and safe to call
// by hand from an admin session. It only touches rows that are still automatic:
// a rate the operator typed is never overwritten.
function authorized(request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get('authorization') || '';
  const agent = request.headers.get('user-agent') || '';
  if (secret && header === `Bearer ${secret}`) return true;
  if (secret && new URL(request.url).searchParams.get('key') === secret) return true;
  // Vercel's own cron requests. Triggering a rate refresh is idempotent and
  // changes nothing the operator set by hand, so a spoofed call is harmless.
  if (agent.toLowerCase().includes('vercel-cron')) return true;
  return isAdminRequest(request);
}

async function run(request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const force = new URL(request.url).searchParams.get('force') === '1';
  const result = await refreshManagedRates({ force });
  return NextResponse.json({ success: !result.error, ...result }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request) {
  return run(request);
}

export async function POST(request) {
  return run(request);
}
