// The card's from-price must come from the pricing engine.
//
// src/lib/pricing.js is loaded by Next, and it imports its siblings by relative
// path. To run the real source under node, this test copies the three modules it
// needs into a temp folder as .mjs and rewrites those relative specifiers to the
// copies. The code under test is the shipped source, byte for byte, apart from
// the two import lines.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
const dir = path.join(tmpdir(), `orluxus-card-test-${process.pid}`);
mkdirSync(dir, { recursive: true });

const copy = (from, to, rewrites = []) => {
  let source = readFileSync(path.join(repo, from), 'utf8');
  for (const [a, b] of rewrites) source = source.split(a).join(b);
  writeFileSync(path.join(dir, to), source, 'utf8');
};

copy('src/lib/hotelPricing.js', 'hotelPricing.mjs');
copy('src/lib/rooms.js', 'rooms.mjs');
copy('src/lib/pricing.js', 'pricing.mjs', [["'./rooms.js'", "'./rooms.mjs'"], ["'./hotelPricing.js'", "'./hotelPricing.mjs'"]]);

const { fromPriceOf, bookableOptions } = await import(`file://${path.join(dir, 'pricing.mjs')}`);

const hotel = (overrides = {}) => ({
  id: 'hotel-1',
  hotelRooms: [
    { id: 'std', nameEn: 'Standard Room', priceSingle: 100, priceDouble: 110, priceTriple: 120 },
    { id: 'dlx', nameEn: 'Deluxe Room', priceSingle: 150, priceDouble: 160, priceTriple: 170 },
  ],
  pricingPeriods: [],
  promotions: [],
  stopSales: [],
  ...overrides,
});

test('with no periods or offers the from-price is the cheapest stored rate, as before', () => {
  assert.equal(fromPriceOf({ record: hotel() }), 100);
});

test('a pricing period moves the card from-price, not only the checkout', () => {
  const record = hotel({
    pricingPeriods: [
      { id: 'p1', roomId: 'std', from: '2027-01-01', to: '2027-01-31', priceSingle: 60, priceDouble: 60, priceTriple: 60 },
    ],
  });
  assert.equal(fromPriceOf({ record }), 60);
});

test('an offer moves the card from-price too', () => {
  const record = hotel({
    promotions: [{ id: 'o1', name: '10%', scope: 'hotel', type: 'percent', value: 10, validTo: '2099-01-01', enabled: true }],
  });
  assert.equal(fromPriceOf({ record }), 90);
});

test('a period that has already ended does not advertise a price nobody can book', () => {
  const record = hotel({
    pricingPeriods: [
      { id: 'old', roomId: 'std', from: '2020-01-01', to: '2020-12-31', priceSingle: 10, priceDouble: 10, priceTriple: 10 },
    ],
  });
  assert.equal(fromPriceOf({ record }), 100);
});

test('every room option carries the engine price for its own occupancy', () => {
  const record = hotel({
    pricingPeriods: [
      { id: 'p1', roomId: 'std', from: '2027-01-01', to: '2027-01-31', priceSingle: 70, priceDouble: 80, priceTriple: 90 },
    ],
  });
  const options = bookableOptions({ record });
  const std = options.filter((option) => option.id === 'std').map((option) => option.price).sort((a, b) => a - b);
  assert.deepEqual(std, [70, 80, 90]);
});
