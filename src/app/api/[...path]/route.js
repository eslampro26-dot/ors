import { NextResponse } from 'next/server';

/**
 * Catch-all for unmatched /api/* paths.
 * Without this, unknown API routes fall through to the HTML 404 page,
 * which returns 200 text/html on POST — confusing for API clients and
 * caches. Every method gets a proper JSON 404.
 */
export const dynamic = 'force-dynamic';

const notFound = () =>
  NextResponse.json(
    { error: 'Not found' },
    { status: 404, headers: { 'Cache-Control': 'no-store', 'Vary': 'Cookie' } }
  );

export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const PATCH = notFound;
export const DELETE = notFound;
export const HEAD = notFound;
export const OPTIONS = notFound;
