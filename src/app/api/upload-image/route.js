import { currentCatalogueAssetUrl } from '@/lib/catalogue-asset';
import { NextResponse } from 'next/server';
import { put } from '@vercel/blob';
import sharp from 'sharp';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

export async function POST(request) {
  try {
    // Public endpoint (reviews + admin) — throttle uploads per IP
    const ip = getClientIp(request);
    const rateCheck = await checkRateLimit(ip, 'upload_image', 30, 60 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many uploads. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfter) } }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');
    // scope=trip routes catalog images under trips/<city>/ so they are served
    // by the public /api/trip-image proxy; everything else stays under uploads/.
    const scope = String(formData.get('scope') || '');
    const city = String(formData.get('city') || 'general')
      .toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'general';

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const allowedTypes = [...IMAGE_TYPES, ...VIDEO_TYPES];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ error: `Unsupported file type "${file.type}". Allowed: ${allowedTypes.join(', ')}` }, { status: 400 });
    }

    const MAX_SIZE = 50 * 1024 * 1024; // 50MB max (supports video and high-res images)
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: `File too large (${Math.round(file.size / 1024 / 1024)}MB). Max 50MB allowed.` }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).substring(2, 8);
    const isVideo = VIDEO_TYPES.includes(file.type);
    const isTripScope = scope === 'trip' && !isVideo;

    let body;
    let contentType;
    let ext;

    if (isVideo) {
      ext = file.type === 'video/quicktime' ? 'mov' : file.type.split('/')[1];
      body = buffer;
      contentType = file.type;
    } else {
      // Normalize every uploaded image to a resized WebP — keeps Firestore
      // documents small and gives one consistent format for <img>/CSS.
      const resized = await sharp(buffer)
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      body = resized;
      contentType = 'image/webp';
      ext = 'webp';
    }

    const pathname = isTripScope
      ? `trips/${city}/${timestamp}_${randomStr}.${ext}`
      : `uploads/${timestamp}_${randomStr}.${ext}`;
    const blob = await put(pathname, body, {
      access: 'private',
      token: process.env.BLOB_READ_WRITE_TOKEN,
      contentType,
    });

    // Private blob store — trip images go through /api/trip-image (trips/
    // prefix only), everything else through the /api/media proxy.
    const url = isTripScope
      ? `/api/trip-image?path=${encodeURIComponent(pathname)}`
      : `/api/media?path=${encodeURIComponent(blob.pathname)}`;
    return NextResponse.json({ url: currentCatalogueAssetUrl(url), path: blob.pathname });
  } catch (err) {
    console.error('Image upload error:', err);
    return NextResponse.json({ error: `Upload failed: ${err?.message || 'unknown error'}` }, { status: 500 });
  }
}
