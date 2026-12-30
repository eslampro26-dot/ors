// The boat page shows the group card only when the boat record carries a usable
// group table, and keeps its old single-price card when it does not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGroupPricing } from '../src/lib/groupPricing.js';

const boat = (extra = {}) => ({
  id: 'boat-1',
  kind: 'liveaboard',
  slug: 'sea-wolf',
  nameEn: 'Sea Wolf',
  pricePerPerson: 1200,
  childPrice: 600,
  ...extra,
});

test('a boat with no group pricing keeps the plain price card', () => {
  assert.equal(normalizeGroupPricing(boat()), null);
  assert.equal(normalizeGroupPricing(boat({ groupPricing: { enabled: false } })), null);
});

test('a boat with an enabled adult table gets the group card', () => {
  const config = normalizeGroupPricing(boat({
    groupPricing: {
      enabled: true,
      maxPerBooking: 8,
      bands: {
        adult: { mode: 'group', table: [{ size: 1, price: 1200 }, { size: 8, price: 900 }] },
        child: { mode: 'fixed', fixedPrice: 600 },
        infant: { mode: 'free' },
      },
    },
  }));
  assert.ok(config);
  assert.equal(config.maxPerBooking, 8);
  assert.deepEqual(config.bands.adult.table, [{ size: 1, price: 1200 }, { size: 8, price: 900 }]);
});

test('an enabled flag with no usable adult rate falls back to the plain card', () => {
  assert.equal(normalizeGroupPricing(boat({
    groupPricing: { enabled: true, bands: { adult: { mode: 'group', table: [] } } },
  })), null);
});
