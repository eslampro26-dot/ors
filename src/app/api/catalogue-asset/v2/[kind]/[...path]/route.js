import { get } from '@vercel/blob';
import { catalogueBlobPath } from '@/lib/catalogue-asset';

export const dynamic = 'force-dynamic';

const errorResponse = (status, error) => Response.json({ error }, {
  status,
  headers: { 'Cache-Control': 'no-store', 'Netlify-CDN-Cache-Control': 'no-store' },
});

export async function GET(_request, { params }) {
  const { kind, path } = await params;
  const blobPath = catalogueBlobPath(kind, path);
  if (!blobPath) return errorResponse(400, 'Invalid path');
  try {
    const result = await get(blobPath, { access: 'private', token: process.env.BLOB_READ_WRITE_TOKEN });
    if (result?.statusCode !== 200 || !result.stream) return errorResponse(404, 'Not found');
    return new Response(result.stream, {
      headers: {
        'Content-Type': result.blob?.contentType || 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('[catalogue-asset] failed to read blob:', error.message);
    return errorResponse(500, 'Failed to load media');
  }
}
