// Per-person pricing inside a category.
//
// Each category (Economy / Business / VIP) sells to any number of people, each
// at its own price. These tests pin the ladder and, just as important, the
// prices older records must keep: a record with only the shared
// extraPersonTiers list has to price exactly as it did before.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanPriceList,
  extraPersonPrices,
  personPriceFor,
  personPricesFor,
} from '../src/lib/personPricing.js';

const economy = (overrides = {}) => ({
  id: 'economy',
  price: 300,
  additionalPersonPrice: 250,
  extraPersonPrices: [200, 150],
  ...overrides,
});

test('the first person pays the category price', () => {
  assert.equal(personPriceFor({ person: 1, basePrice: 300, secondPersonPrice: 250 }), 300);
});

test('the second person pays the category extra-person price', () => {
  assert.equal(personPriceFor({ person: 2, basePrice: 300, secondPersonPrice: 250 }), 250);
});

test('from the third person the category list applies, in order', () => {
  const extraPrices = [200, 150];
  assert.equal(personPriceFor({ person: 3, basePrice: 300, secondPersonPrice: 250, extraPrices }), 200);
  assert.equal(personPriceFor({ person: 4, basePrice: 300, secondPersonPrice: 250, extraPrices }), 150);
});

test('beyond the list the last price repeats, so any group size is priced', () => {
  const extraPrices = [200, 150];
  assert.equal(personPriceFor({ person: 5, basePrice: 300, secondPersonPrice: 250, extraPrices }), 150);
  assert.equal(personPriceFor({ person: 12, basePrice: 300, secondPersonPrice: 250, extraPrices }), 150);
});

test('a party is priced person by person, and the total is their sum', () => {
  const prices = personPricesFor({
    travelers: 4,
    basePrice: 300,
    secondPersonPrice: 250,
    extraPrices: [200, 150],
  });
  assert.deepEqual(prices.map((p) => p.person), [1, 2, 3, 4]);
  assert.deepEqual(prices.map((p) => p.rate), [300, 250, 200, 150]);
  assert.equal(prices.reduce((sum, p) => sum + p.rate, 0), 900);
});

test('no extra-person price means everyone after the first pays the category price', () => {
  assert.equal(personPriceFor({ person: 2, basePrice: 300 }), 300);
  assert.equal(personPriceFor({ person: 3, basePrice: 300 }), 300);
});

test('an older record keeps its shared list when the category has none', () => {
  const record = { extraPersonTiers: [180, 120] };
  assert.deepEqual(extraPersonPrices({ tier: economy({ extraPersonPrices: [] }), record }), [180, 120]);
});

test('a category list wins over the record shared list', () => {
  const record = { extraPersonTiers: [180, 120] };
  assert.deepEqual(extraPersonPrices({ tier: economy(), record }), [200, 150]);
});

test('the record shared list prices the whole party exactly as before', () => {
  // Before per-category lists: 1st 300, 2nd 250, 3rd 180, 4th 120, 5th 120.
  const record = { extraPersonTiers: [180, 120] };
  const extraPrices = extraPersonPrices({ tier: economy({ extraPersonPrices: [] }), record });
  const prices = personPricesFor({
    travelers: 5,
    basePrice: 300,
    secondPersonPrice: 250,
    extraPrices,
  });
  assert.deepEqual(prices.map((p) => p.rate), [300, 250, 180, 120, 120]);
});

test('a missing or junk list never becomes a price', () => {
  assert.deepEqual(cleanPriceList(undefined), []);
  assert.deepEqual(cleanPriceList(['', null, 'abc', -5, 40]), [40]);
  assert.deepEqual(extraPersonPrices({ tier: { extraPersonPrices: ['x'] }, record: {} }), []);
});
