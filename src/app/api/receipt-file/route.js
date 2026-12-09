import { NextResponse } from 'next/server';
import { get } from '@vercel/blob';
import { isAdminRequest } from '@/lib/auth';
import { noStoreJson } from '@/lib/apiHeaders';

export const dynamic = 'force-dynamic';

/**
 * GET /api/receipt-file?path=<blob pathname>
 * Admin-gated proxy for private Vercel Blob receipt files.
 * Receipts contain payment proofs — they must never be public.
 */
export async function GET(request) {
  if (!isAdminRequest(request)) {
    return noStoreJson({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const path = searchParams.get('path') || '';

  // Only serve files from the receipts prefix — nothing else lives in the store.
  if (!path.startsWith('receipts/') || path.includes('..')) {
    return noStoreJson({ error: 'Invalid path' }, { status: 400 });
  }

  try {
    const result = await get(path, {
      access: 'private',
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    if (result.statusCode !== 200 || !result.stream) {
      return noStoreJson({ error: 'File not found' }, { status: 404 });
    }
    return new Response(result.stream, {
      headers: {
        'Content-Type': result.blob?.contentType || 'application/octet-stream',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    console.error('[receipt-file] failed to read blob:', e.message);
    return noStoreJson({ error: 'Failed to load receipt' }, { status: 500 });
  }
}
