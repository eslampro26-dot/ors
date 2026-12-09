import { NextResponse } from 'next/server';

// Authenticated or PII-bearing responses must never be stored by shared
// caches (Vercel edge / CDN) or vary only by URL — a cached 200 could be
// served to a different visitor.
export const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  'Vary': 'Cookie',
};

export function noStoreJson(data, init = {}) {
  const headers = new Headers(init.headers || {});
  Object.entries(NO_STORE_HEADERS).forEach(([k, v]) => headers.set(k, v));
  return NextResponse.json(data, { ...init, headers });
}
