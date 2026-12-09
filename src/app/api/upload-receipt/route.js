import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getBookings } from '@/lib/db.admin';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { doc, updateDoc } from '@/lib/firestoreAdminCompat';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';
import { isAdminRequest } from '@/lib/auth';
import { noStoreJson } from '@/lib/apiHeaders';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const json = (body, init) => noStoreJson(body, init);

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rateCheck = await checkRateLimit(ip, 'upload_receipt', 10, 60 * 60 * 1000);
    if (!rateCheck.allowed) {
      return json(
        { error: 'Too many uploads. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfter) } }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');
    const bookingId = String(formData.get('bookingId') || '').trim();
    const email = String(formData.get('email') || '').trim().toLowerCase();

    if (!file) {
      return json({ error: 'No receipt file provided' }, { status: 400 });
    }
    if (!bookingId || !/^[A-Za-z0-9_-]{4,80}$/.test(bookingId)) {
      return json({ error: 'A valid booking reference is required.' }, { status: 400 });
    }

    // The receipt must belong to an existing booking owned by this customer —
    // anonymous uploads into storage are not allowed.
    const bookings = await getBookings().catch(() => []);
    const booking = (bookings || []).find(b =>
      String(b.id) === bookingId || String(b.txId) === bookingId || String(b.bookingRefCode) === bookingId
    );
    if (!booking) {
      return json({ error: 'Booking not found for this reference.' }, { status: 404 });
    }
    if (!isAdminRequest(request)) {
      const bookingEmail = String(booking.email || booking.customerEmail || '').trim().toLowerCase();
      if (!email || !bookingEmail || email !== bookingEmail) {
        return json({ error: 'Booking ownership could not be verified.' }, { status: 403 });
      }
    }

    const allowedTypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'application/pdf'
    ];

    if (!allowedTypes.includes(file.type)) {
      return json({
        error: 'Only image files (JPG, PNG, WEBP) and PDF documents are allowed'
      }, { status: 400 });
    }

    const MAX_SIZE = 8 * 1024 * 1024; // 8MB max
    if (file.size > MAX_SIZE) {
      return json({ error: 'Receipt file too large. Max 8MB allowed.' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Validate magic bytes (binary signatures) to block disguised files
    const isJpeg = buffer.length > 3 && buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF;
    const isPng = buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47;
    const isWebp = buffer.length > 12 && buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP';
    const isPdf = buffer.length > 4 && buffer.subarray(0, 4).toString() === '%PDF';

    if (!isJpeg && !isPng && !isWebp && !isPdf) {
      return json({
        error: 'Invalid file signature. Only authentic image files (JPG, PNG, WEBP) and PDF documents are allowed.'
      }, { status: 400 });
    }

    // Upload to Vercel Blob (private store). The Firebase project has no
    // Cloud Storage bucket and its billing account is disabled, so Admin
    // Storage cannot work. Blobs are private — they are served back only
    // through the admin-gated /api/receipt-file proxy.
    const { put } = await import('@vercel/blob');
    const timestamp = Date.now();
    const randomStr = crypto.randomBytes(4).toString('hex');
    const ext = isPdf ? 'pdf' : isPng ? 'png' : isWebp ? 'webp' : 'jpg';
    const safeBookingPrefix = bookingId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const pathname = `receipts/${safeBookingPrefix}_${timestamp}_${randomStr}.${ext}`;
    const contentType = isPdf ? 'application/pdf' : `image/${ext === 'jpg' ? 'jpeg' : ext}`;

    const blob = await put(pathname, buffer, {
      access: 'private',
      token: process.env.BLOB_READ_WRITE_TOKEN,
      contentType,
      addRandomSuffix: false,
    });

    // Site-relative proxy URL — only resolvable for admins (see
    // /api/receipt-file), so the receiptUrl stored on the booking is safe
    // to keep in the record and pass around in URLs.
    const proxyUrl = `/api/receipt-file?path=${encodeURIComponent(blob.pathname)}`;

    // Bind the receipt to the booking record
    try {
      const db = getAdminDb();
      if (db) {
        const bookingDocId = String(booking.id || bookingId);
        await updateDoc(doc(db, 'bookings', bookingDocId), {
          receiptUrl: proxyUrl,
          receiptPath: blob.pathname,
          receiptUploadedAt: new Date().toISOString(),
        });
      }
    } catch (bindErr) {
      console.warn('[upload-receipt] stored file but failed to bind to booking:', bindErr.message);
    }

    return json({
      success: true,
      url: proxyUrl,
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size
    });

  } catch (err) {
    console.error('Receipt upload error:', err);
    return json({ error: 'Server error during receipt upload' }, { status: 500 });
  }
}
