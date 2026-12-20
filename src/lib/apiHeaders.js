import { NextResponse } from 'next/server';

// Authenticated or PII-bearing responses must never be stored by shared
// caches (Vercel edge / CDN) or vary only by URL — a cached 200 could be
// served to a different visitor.
export const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  'Vary': 'Cookie',
};

// Public catalogue responses (trips, packages, settings, events, reviews,
// rates) are identical for every visitor and change only when an admin saves.
// Served with no-store, every page view paid for a function invocation even
// though the body was the same for everybody: on Vercel that was the largest
// single block of Fluid Active CPU. They are safe to share at the edge because
// the body carries no visitor data (no cookies, no session, no booking).
//
// Two minutes keeps an admin edit visible on the site within about that window
// while collapsing thousands of identical calls into a handful of revalidations.
// A price shown from this cache is a display price only: the amount a guest is
// charged is computed by /api/booking-quote on the server on every request, and
// that route stays no-store.
export const PUBLIC_CATALOGUE_HEADERS = {
  'Cache-Control': 'public, max-age=0, s-maxage=120, stale-while-revalidate=300',
};

// Uploaded images are written to a brand-new path every time
// (<timestamp>_<random>.<ext>), so a URL's bytes never change and it can be
// cached for good. The catalogue-asset route already does this; the older
// proxies did not, so every photo view re-ran a function to stream the same
// bytes out of Blob storage.
export const PUBLIC_IMMUTABLE_ASSET_HEADERS = {
  'Cache-Control': 'public, max-age=31536000, immutable',
  'X-Content-Type-Options': 'nosniff',
};

export function noStoreJson(data, init = {}) {
  const headers = new Headers(init.headers || {});
  Object.entries(NO_STORE_HEADERS).forEach(([k, v]) => headers.set(k, v));
  return NextResponse.json(data, { ...init, headers });
}
