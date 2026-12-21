import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// What may be shared with a shared (CDN) cache, and what never may.
//
// The site paid for a function invocation on every page view because public
// catalogue responses were sent no-store. They are now shareable. The rule that
// keeps that safe is the one tested here: only bodies that are identical for
// every visitor and carry no price a guest will be charged may be shared.
// Anything that answers with a booking, a quote, a payment, an agent's data or
// an admin's session must keep no-store.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8');

const SHAREABLE = [
  'src/app/api/trips/route.js',
  'src/app/api/packages/route.js',
  'src/app/api/settings/route.js',
  'src/app/api/exchange-rates/route.js',
  'src/app/api/trip-image/route.js',
  'src/app/api/media/route.js',
];

const NEVER_SHARED = [
  'src/app/api/booking-quote/route.js',
  'src/app/api/bookings/route.js',
  'src/app/api/booking-lookup/route.js',
  'src/app/api/confirm-payment/route.js',
  'src/app/api/admin/trips/route.js',
  'src/app/api/admin/packages/route.js',
  'src/app/api/agent/dashboard/route.js',
  'src/app/api/auth/admin-login/route.js',
];

test('the shareable header set is public and edge-cached, never no-store', () => {
  const source = read('src/lib/apiHeaders.js');
  const catalogue = source.match(/PUBLIC_CATALOGUE_HEADERS = \{\s*'Cache-Control': '([^']+)'/)[1];
  assert.match(catalogue, /^public/);
  assert.match(catalogue, /s-maxage=\d+/);
  assert.doesNotMatch(catalogue, /no-store|private/);
  const asset = source.match(/PUBLIC_IMMUTABLE_ASSET_HEADERS = \{\s*'Cache-Control': '([^']+)'/)[1];
  assert.match(asset, /immutable/);
  assert.match(asset, /max-age=\d{6,}/);
});

test('catalogue routes share their body at the edge', () => {
  for (const file of SHAREABLE) {
    const source = read(file);
    assert.match(source, /PUBLIC_CATALOGUE_HEADERS|PUBLIC_IMMUTABLE_ASSET_HEADERS/, `${file} should use the shared header set`);
  }
});

test('a single trip by id is never cached, because checkout reads it', () => {
  const source = read('src/app/api/trips/route.js');
  assert.match(source, /const publicHeaders = id\s*\n?\s*\?\s*\{ 'Cache-Control': 'no-store'/);
});

test('booking, payment, admin and agent routes never adopt the shared header set', () => {
  const middleware = read('src/middleware.js');
  const publicList = middleware.match(/const isPublicCatalogGet =([\s\S]*?);/)[1];
  for (const file of NEVER_SHARED) {
    const source = read(file);
    assert.doesNotMatch(source, /PUBLIC_CATALOGUE_HEADERS|PUBLIC_IMMUTABLE_ASSET_HEADERS/, `${file} must not be shared with a CDN`);
    const route = '/' + file.replace('src/app', '').replace('/route.js', '');
    assert.ok(!publicList.includes(`'${route}'`), `${route} must stay out of the middleware's public list`);
  }
});

test('the booking quote is answered with a no-store helper', () => {
  assert.match(read('src/app/api/booking-quote/route.js'), /noStoreJson/);
  assert.match(read('src/lib/apiHeaders.js'), /NO_STORE_HEADERS = \{\s*'Cache-Control': 'no-store/);
});

test('an admin session never reads a shared catalogue copy', () => {
  for (const [file, marker] of [
    ['src/app/api/trips/route.js', 'isAdminRequest(request)'],
    ['src/app/api/packages/route.js', 'isAdminRequest(request)'],
    ['src/app/api/settings/route.js', 'isAdmin(request)'],
  ]) {
    const source = read(file);
    assert.ok(source.includes(marker), `${file} should branch on the admin session`);
    const branch = source.slice(source.indexOf(marker), source.indexOf(marker) + 900);
    assert.match(branch, /no-store/, `${file}: the admin branch must answer no-store`);
  }
});

test('the guest currency table is shared, the admin market feed is not', () => {
  const source = read('src/app/api/exchange-rates/route.js');
  assert.match(source, /wantsMarket\s*\n?\s*\?\s*\{ 'Cache-Control': 'no-store'/);
  assert.match(source, /PUBLIC_CATALOGUE_HEADERS/);
});
