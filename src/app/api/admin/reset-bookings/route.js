import { NextResponse } from 'next/server';
import { isAdminRequest } from '@/lib/auth';
import { getAdminDb } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

// TEMPORARY, admin-only, removed right after the bookings reset.
// Touches exactly two collections: `bookings` (the booking documents with
// their status, confirmation and money fields) and `payment_events` (the
// gateway callback log). No other collection is read for writing, and nothing
// here ever writes to agents, partners, trips, packages, reviews, promo codes
// or settings.

const DELETE_COLLECTIONS = ['bookings', 'payment_events'];

const KEEP_COLLECTIONS = [
  'trips',
  'packages',
  'agents',
  'partners',
  'promo_codes',
  'reviews',
  'serviceReviews',
  'settings',
  'social_media',
  'bank_accounts',
  'system_backups',
  'serverConfig',
];

const CONFIRM_PHRASE = 'DELETE ALL BOOKINGS';

async function countOf(db, name) {
  try {
    const snap = await db.collection(name).count().get();
    return snap.data().count;
  } catch (e) {
    return { error: String(e?.message || 'count failed') };
  }
}

async function counts(db) {
  const out = { delete: {}, keep: {} };
  for (const name of DELETE_COLLECTIONS) out.delete[name] = await countOf(db, name);
  for (const name of KEEP_COLLECTIONS) out.keep[name] = await countOf(db, name);
  return out;
}

async function readAll(db, name) {
  const snap = await db.collection(name).get();
  const docs = [];
  snap.forEach((d) => docs.push({ _id: d.id, ...d.data() }));
  return docs;
}

export async function GET(request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database is not configured' }, { status: 500 });

  const action = new URL(request.url).searchParams.get('action') || 'counts';

  if (action === 'counts') {
    return NextResponse.json({ success: true, at: new Date().toISOString(), counts: await counts(db) });
  }

  if (action === 'export') {
    const bookings = await readAll(db, 'bookings');
    const paymentEvents = await readAll(db, 'payment_events');
    return NextResponse.json({
      success: true,
      exportedAt: new Date().toISOString(),
      note: 'Backup taken before the bookings reset. bookings = every booking document as stored (status, confirmation, line items, money fields). payment_events = gateway callback log.',
      counts: await counts(db),
      bookings,
      paymentEvents,
    });
  }

  return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
}

export async function POST(request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database is not configured' }, { status: 500 });

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
  }

  if (body?.action !== 'delete') {
    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  }
  if (String(body?.confirm || '') !== CONFIRM_PHRASE) {
    return NextResponse.json({ success: false, error: 'Confirmation phrase missing' }, { status: 400 });
  }

  const before = await counts(db);
  const deleted = {};

  for (const name of DELETE_COLLECTIONS) {
    const snap = await db.collection(name).get();
    const refs = [];
    snap.forEach((d) => refs.push(d.ref));
    let done = 0;
    for (let i = 0; i < refs.length; i += 400) {
      const batch = db.batch();
      const slice = refs.slice(i, i + 400);
      slice.forEach((ref) => batch.delete(ref));
      await batch.commit();
      done += slice.length;
    }
    deleted[name] = done;
  }

  const after = await counts(db);
  return NextResponse.json({
    success: true,
    at: new Date().toISOString(),
    collections: DELETE_COLLECTIONS,
    deleted,
    before,
    after,
  });
}
