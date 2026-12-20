import { NextResponse } from 'next/server';
import { get } from '@vercel/blob';

export const dynamic = 'force-dynamic';

/**
 * GET /api/trip-image?path=trips/<file>.webp
 * Public read-only proxy for trip images stored as PRIVATE Vercel Blobs.
 * Trip images are public catalog content — only the `trips/` prefix is
 * servable; receipts/ and anything else stays admin-gated.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get('path') || '';

  if (!path.startsWith('trips/') || path.includes('..') || !/\.(webp|jpe?g|png)$/i.test(path)) {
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
        'Content-Type': result.blob?.contentType || 'image/webp',
        'Cache-Control': 'no-store',
        'Netlify-CDN-Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    console.error('[trip-image] failed to read blob:', e.message);
    return NextResponse.json({ error: 'Failed to load image' }, { status: 500 });
  }
}
