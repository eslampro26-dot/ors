import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getReviews, addReview, updateReview, deleteReview } from '@/lib/db.admin';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';
import { verifyAdminToken, getCookieFromRequest, isAdminRequest } from '@/lib/auth';
import { SEED_REVIEW_IDS } from '@/lib/db.admin';
import { getReviewsCached, withFallback, unavailableResponse, CACHE_TAGS } from '@/lib/data-cache';

/**
 * Reviews API
 * GET is public; POST is rate-limited; PUT and DELETE require admin session.
 */

export const dynamic = 'force-dynamic';
export async function GET(request) {
  // Admins moderate the pending queue, so they read uncached.
  if (isAdminRequest(request)) {
    try {
      const reviews = await getReviews();
      return NextResponse.json(reviews, { headers: { 'Cache-Control': 'no-store' } });
    } catch (e) {
      console.error('[api/reviews] admin read failed:', e?.message);
      return NextResponse.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
  }

  try {
    const { data: reviews, stale } = await withFallback('reviews', getReviewsCached);
    const headers = {
      'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=60, stale-while-revalidate=300',
    };
    if (stale) headers['X-Data-Stale'] = '1';
    const publicReviews = (reviews || []).filter(
      r => r.status !== 'pending' && r.status !== 'rejected' && !SEED_REVIEW_IDS.has(String(r.id))
    );
    return NextResponse.json(publicReviews, { headers });
  } catch (e) {
    console.error('[api/reviews] read failed:', e?.message);
    return unavailableResponse('Reviews are temporarily unavailable. Please try again shortly.');
  }
}

const MAX_REVIEWS = 3;
const WINDOW_MS = 60 * 60 * 1000; // 1 hour

export async function POST(request) {
  try {
    const ip = getClientIp(request);

    const rateCheck = await checkRateLimit(ip, 'reviews', MAX_REVIEWS, WINDOW_MS);
    if (!rateCheck.allowed) {
      const retryAfterMin = Math.ceil(rateCheck.retryAfter / 60);
      return NextResponse.json(
        { error: `Maximum review limit reached. Please wait ${retryAfterMin} minute(s) before submitting another review.` },
        { status: 429 }
      );
    }

    const body = await request.json();

    // Input validation
    if (!body.name || typeof body.name !== 'string' || body.name.trim().length < 2) {
      return NextResponse.json({ error: 'Name is required (at least 2 characters).' }, { status: 400 });
    }
    if (!body.text || typeof body.text !== 'string' || body.text.trim().length < 3) {
      return NextResponse.json({ error: 'Review text is required (at least 3 characters).' }, { status: 400 });
    }
    if (body.text.trim().length > 1000) {
      return NextResponse.json({ error: 'Review text is too long (max 1000 characters).' }, { status: 400 });
    }
    if (typeof body.rating !== 'number' || body.rating < 1 || body.rating > 5) {
      return NextResponse.json({ error: 'Rating must be between 1 and 5.' }, { status: 400 });
    }

    const sanitized = {
      name:     body.name.trim().slice(0, 100),
      country:  body.country ? String(body.country).trim().slice(0, 50) : '',
      text:     body.text.trim().slice(0, 1000),
      rating:   Math.round(body.rating),
      image:    body.image ? String(body.image) : '',
      images:   Array.isArray(body.images) ? body.images : (body.image ? [body.image] : []),
      video:    body.video ? String(body.video) : '',
      verified: false,
      // New reviews are held for moderation — they only appear publicly after
      // an admin approves them (status !== 'pending'/'rejected').
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    const result = await addReview(sanitized);
    if (!result) {
      return NextResponse.json({ error: 'Failed to add review' }, { status: 500 });
    }
    revalidateTag(CACHE_TAGS.reviews);
    return NextResponse.json({ ...result, message: 'Review submitted and pending moderation.' }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to add review' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const token = getCookieFromRequest(request, 'admin_session');
    if (!verifyAdminToken(token)) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
    }

    const body = await request.json();
    if (!body.id) {
      return NextResponse.json({ error: 'Missing review id' }, { status: 400 });
    }

    const updates = {};
    if (body.name !== undefined) updates.name = String(body.name).trim().slice(0, 100);
    if (body.country !== undefined) updates.country = String(body.country).trim().slice(0, 50);
    if (body.text !== undefined) updates.text = String(body.text).trim().slice(0, 1000);
    if (body.rating !== undefined) updates.rating = Math.min(5, Math.max(1, Math.round(Number(body.rating) || 5)));
    if (body.status !== undefined && ['approved', 'pending', 'rejected'].includes(body.status)) {
      updates.status = body.status;
    }

    const success = await updateReview(body.id, updates);
    if (!success) {
      return NextResponse.json({ error: 'Failed to update review' }, { status: 500 });
    }
    revalidateTag(CACHE_TAGS.reviews);
    return NextResponse.json({ success: true, id: body.id, ...updates });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to update review' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const token = getCookieFromRequest(request, 'admin_session');
    if (!verifyAdminToken(token)) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Missing review id' }, { status: 400 });
    }

    const success = await deleteReview(id);
    if (success) revalidateTag(CACHE_TAGS.reviews);
    return NextResponse.json({ success: !!success });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to delete review' }, { status: 500 });
  }
}
