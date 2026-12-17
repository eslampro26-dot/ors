import test from 'node:test';
import assert from 'node:assert/strict';
import { tripPageOutcome } from '../src/lib/trip-url.js';
import { readFileSync } from 'node:fs';

// The three QA cases for the catalogue fallback.

test('a live read that does not contain the trip is a real 404', () => {
  // Case 2: the catalogue answered and this trip is not in it.
  assert.equal(tripPageOutcome({ trip: null, stale: false }), 'missing');
});

test('a trip deleted in a live read is a real 404', () => {
  assert.equal(tripPageOutcome({ trip: { id: 'x', deleted: true }, stale: false }), 'missing');
});

test('a failed read never reports a trip as permanently missing', () => {
  // Case 1: the snapshot was served, and this valid trip is not in it.
  assert.equal(tripPageOutcome({ trip: null, stale: true }), 'unavailable');
  assert.equal(tripPageOutcome({ trip: { id: 'x', deleted: true }, stale: true }), 'unavailable');
});

test('a trip found in the fallback snapshot still renders', () => {
  assert.equal(tripPageOutcome({ trip: { id: 'x', titleEn: 'Dolphin' }, stale: true }), 'ok');
  assert.equal(tripPageOutcome({ trip: { id: 'x', titleEn: 'Dolphin' }, stale: false }), 'ok');
});

test('the trip page uses the outcome instead of a bare notFound', () => {
  const src = readFileSync(new URL('../src/app/city/[slug]/[category]/[trip]/page.js', import.meta.url), 'utf8');
  assert.match(src, /tripPageOutcome/);
  assert.match(src, /outcome === 'unavailable'/);
  assert.match(src, /outcome === 'missing'\) notFound\(\)/);
});

test('pricing and booking never read the fallback snapshot', () => {
  // Case 3: a quote or a booking must come from the live document, never from
  // the deployment snapshot that exists only to render pages.
  const files = [
    '../src/lib/serverPricing.js',
    '../src/app/api/booking-quote/route.js',
    '../src/app/api/bookings/route.js',
  ];
  for (const f of files) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /catalogue-snapshot/, `${f} must not import the snapshot`);
    assert.doesNotMatch(src, /withFallback/, `${f} must not price from the fallback`);
  }
  const pricing = readFileSync(new URL('../src/lib/serverPricing.js', import.meta.url), 'utf8');
  assert.match(pricing, /getTripById/);
  assert.match(pricing, /getPackageById/);
});
