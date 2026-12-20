import { NextResponse } from 'next/server';
import { get } from '@vercel/blob';

export const dynamic = 'force-dynamic';

/**
 * GET /api/media?path=uploads/<file> or settings/<file>
 * Public read-only proxy for admin-uploaded media stored as PRIVATE Vercel
 * Blobs (settings images, partner images, trip gallery uploads). Only the
 * `uploads/` and `settings/` prefixes are servable — receipts/ stays
 * admin-gated via /api/receipt-file.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get('path') || '';

  if ((!path.startsWith('uploads/') && !path.startsWith('settings/')) || path.includes('..')) {
    return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
  }

  try {
    const result = await get(path, {
      access: 'private',
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    if (result.statusCode !== 200 || !result.stream) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    return new Response(result.stream, {
      headers: {
        'Content-Type': result.blob?.contentType || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Netlify-CDN-Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    console.error('[media] failed to read blob:', e.message);
    return NextResponse.json({ error: 'Failed to load media' }, { status: 500 });
  }
}
