import { NextResponse } from 'next/server';
import { getReviews, addReview, updateReview, deleteReview } from '@/lib/db.admin';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';
import { verifyAdminToken, getCookieFromRequest, isAdminRequest } from '@/lib/auth';

/**
 * Reviews API
 * GET is public; POST is rate-limited; PUT and DELETE require admin session.
 */

export const dynamic = 'force-dynamic';
export async function GET(request) {
  try {
    const reviews = await getReviews();
    // Public callers only see approved reviews; admins see everything so they
    // can moderate the pending queue.
    if (isAdminRequest(request)) {
      return NextResponse.json(reviews);
    }
    const publicReviews = (reviews || []).filter(r => r.status !== 'pending' && r.status !== 'rejected');
    return NextResponse.json(publicReviews);
  } catch (e) {
    return NextResponse.json([], { status: 500 });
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
    return NextResponse.json({ success: !!success });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to delete review' }, { status: 500 });
  }
}
