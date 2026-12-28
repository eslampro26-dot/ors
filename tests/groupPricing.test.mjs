import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeGroupPricing,
  groupRateFor,
  quoteGroup,
  validateGroupQuote,
  lowestGroupRate,
} from '../src/lib/groupPricing.js';

// Point 3: group-based per-person pricing. His example is the spec:
// 8 adults at the 8-person rung pay $53 each (8 x 53 = 424), 4 adults + 2
// children + 1 free infant = 520, and a booking cannot exceed the capacity.

const table = [
  { size: 1, price: 420 },
  { size: 2, price: 210 },
  { size: 3, price: 140 },
  { size: 4, price: 105 },
  { size: 5, price: 84 },
  { size: 6, price: 70 },
  { size: 7, price: 60 },
  { size: 8, price: 53 },
  { size: 9, price: 47 },
  { size: 10, price: 42 },
];

const record = {
  id: 'trip-g',
  groupPricing: {
    enabled: true,
    maxPerBooking: 10,
    bands: {
      adult: { mode: 'group', table },
      child: { mode: 'group', table: [{ size: 1, price: 60 }, { size: 2, price: 50 }] },
      infant: { mode: 'free' },
    },
  },
};

test('a record without the switch is not group priced at all', () => {
  assert.equal(normalizeGroupPricing({ id: 'x' }), null);
  assert.equal(normalizeGroupPricing({ groupPricing: { enabled: false } }), null);
  assert.equal(quoteGroup({ record: { id: 'x' }, adults: 2 }), null);
});

test('eight adults pay the eight-person price each, not a ladder', () => {
  const q = quoteGroup({ record, adults: 8 });
  assert.equal(q.bands[0].rate, 53);
  assert.equal(q.bands[0].total, 424);
  assert.equal(q.total, 424);
});

test('his mixed example totals 520', () => {
  // 4 adults x 105 = 420, 2 children x 50 = 100, 1 infant free = 0
  const q = quoteGroup({ record, adults: 4, children: 2, infants: 1 });
  assert.equal(q.bands[0].total, 420);
  assert.equal(q.bands[1].total, 100);
  assert.equal(q.bands[2].total, 0);
  assert.equal(q.total, 520);
  assert.equal(q.passengers, 7);
});

test('a party between two rows takes the row below it', () => {
  assert.equal(groupRateFor(normalizeGroupPricing(record).bands.adult, 7), 60);
  assert.equal(groupRateFor(normalizeGroupPricing(record).bands.adult, 5), 84);
});

test('a party above the table pays the last rung, never more per person', () => {
  const config = normalizeGroupPricing({ groupPricing: { ...record.groupPricing, maxPerBooking: 0 } });
  assert.equal(groupRateFor(config.bands.adult, 14), 42);
});

test('a party below the first row pays the first row price', () => {
  const config = normalizeGroupPricing({
    groupPricing: { enabled: true, bands: { adult: { mode: 'group', table: [{ size: 4, price: 100 }] } } },
  });
  assert.equal(groupRateFor(config.bands.adult, 2), 100);
});

test('fixed and free bands behave as their names say', () => {
  const fixed = normalizeGroupPricing({
    groupPricing: { enabled: true, bands: { adult: { mode: 'fixed', fixedPrice: 75 }, child: { mode: 'free' } } },
  });
  assert.equal(groupRateFor(fixed.bands.adult, 6), 75);
  assert.equal(groupRateFor(fixed.bands.child, 6), 0);
});

test('the capacity counts every age band together', () => {
  const atLimit = quoteGroup({ record, adults: 8, children: 2 });
  assert.equal(atLimit.passengers, 10);
  assert.equal(atLimit.overCapacity, false);
  assert.equal(atLimit.capacityLeft, 0);

  const over = quoteGroup({ record, adults: 9, children: 2 });
  assert.equal(over.overCapacity, true);
  assert.equal(over.capacityLeft, 0);
});

test('the server refuses a booking over the limit or with nobody on it', () => {
  assert.equal(validateGroupQuote({ record, adults: 8, children: 2 }).ok, true);
  const over = validateGroupQuote({ record, adults: 9, children: 2 });
  assert.equal(over.ok, false);
  assert.equal(over.code, 'over-capacity');
  assert.match(over.error, /at most 10/);

  const empty = validateGroupQuote({ record, adults: 0 });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, 'no-passengers');
});

test('a service without a capacity limit accepts any party', () => {
  const noLimit = { ...record, groupPricing: { ...record.groupPricing, maxPerBooking: 0 } };
  assert.equal(validateGroupQuote({ record: noLimit, adults: 40 }).ok, true);
});

test('the advertised from-price is the cheapest rung, not the first person', () => {
  assert.equal(lowestGroupRate(record), 42);
  assert.equal(lowestGroupRate({ id: 'plain' }), null);
});

test('stray text and blanks in a stored table are dropped, not priced as zero', () => {
  const messy = normalizeGroupPricing({
    groupPricing: {
      enabled: true,
      bands: { adult: { mode: 'group', table: [{ size: 2, price: '' }, { size: 3, price: 'x' }, { size: 4, price: '90' }] } },
    },
  });
  assert.equal(messy.bands.adult.table.length, 1);
  assert.equal(groupRateFor(messy.bands.adult, 2), 90);
});
