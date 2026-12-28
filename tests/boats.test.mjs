import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBoat,
  validateBoat,
  slugify,
  slugTaken,
  boatsOfKind,
  boatCounts,
} from '../src/lib/boats.js';

// The two boat sections share one model: a liveaboard and a Nile cruise ship are
// the same record with a different kind, so one admin screen controls both.

test('a boat keeps only the fields its section uses', () => {
  const liveaboard = normalizeBoat({ nameEn: 'Blue Horizon', kind: 'liveaboard', diveSites: ['Brothers'], stops: ['Luxor'] });
  assert.deepEqual(liveaboard.diveSites, ['Brothers']);
  assert.deepEqual(liveaboard.stops, []);

  const cruise = normalizeBoat({ nameEn: 'Nile Star', kind: 'nile-cruise', diveSites: ['Brothers'], stops: ['Luxor', 'Aswan'] });
  assert.deepEqual(cruise.stops, ['Luxor', 'Aswan']);
  assert.deepEqual(cruise.diveSites, []);
});

test('an Arabic-only boat still gets a name and a link', () => {
  const boat = normalizeBoat({ nameAr: 'نجمة النيل', kind: 'nile-cruise' });
  assert.equal(boat.nameAr, 'نجمة النيل');
  assert.equal(boat.nameEn, 'نجمة النيل');
  assert.ok(boat.slug.length > 0);
});

test('the itinerary is ordered by day and blank days are dropped', () => {
  const boat = normalizeBoat({
    nameEn: 'X',
    itinerary: [{ day: 3, titleEn: 'Third' }, { day: 1, titleEn: 'First' }, { day: 2 }],
  });
  assert.deepEqual(boat.itinerary.map((d) => d.day), [1, 3]);
});

test('a boat without a name is refused, and cabins cannot outnumber guests', () => {
  assert.equal(validateBoat({ kind: 'liveaboard' }).ok, false);
  const bad = validateBoat({ nameEn: 'Small Boat', kind: 'liveaboard', cabins: 8, guests: 4 });
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join(' '), /fewer guests/);
  assert.equal(validateBoat({ nameEn: 'Good Boat', kind: 'nile-cruise', cabins: 20, guests: 40 }).ok, true);
});

test('two boats cannot share a link, but a boat can keep its own', () => {
  const boats = [{ id: '1', slug: 'blue-horizon' }, { id: '2', slug: 'nile-star' }];
  assert.equal(slugTaken(boats, 'Blue Horizon'), true);
  assert.equal(slugTaken(boats, 'blue-horizon', '1'), false);
  assert.equal(slugTaken(boats, 'new-boat'), false);
});

test('each section lists only its own boats, active ones first', () => {
  const boats = [
    { id: '1', kind: 'liveaboard', nameEn: 'B', active: false },
    { id: '2', kind: 'liveaboard', nameEn: 'A', active: true },
    { id: '3', kind: 'nile-cruise', nameEn: 'C', active: true },
  ];
  assert.deepEqual(boatsOfKind(boats, 'liveaboard').map((b) => b.id), ['2', '1']);
  assert.deepEqual(boatsOfKind(boats, 'nile-cruise').map((b) => b.id), ['3']);
  assert.deepEqual(boatCounts(boats), { liveaboard: { total: 2, active: 1 }, 'nile-cruise': { total: 1, active: 1 } });
});

test('slugs survive Arabic and punctuation', () => {
  assert.equal(slugify('Blue Horizon II'), 'blue-horizon-ii');
  assert.equal(slugify('  --Nile  Star-- '), 'nile-star');
  assert.equal(slugify(''), '');
});

import { boatPriceFor } from '../src/lib/boats.js';

test('a boat priced per trip charges the party once', () => {
  const r = boatPriceFor({ boat: { pricePerPerson: 900, priceMode: 'per-person-per-trip' }, travelers: 2 });
  assert.equal(r.ok, true);
  assert.equal(r.total, 1800);
  assert.equal(r.nights, 1);
});

test('a boat priced per night multiplies by the nights', () => {
  const r = boatPriceFor({ boat: { pricePerPerson: 120, priceMode: 'per-person-per-night' }, travelers: 2, nights: 5 });
  assert.equal(r.total, 1200);
  assert.equal(r.nights, 5);
});

test('children and infants use the boat prices, and zero is free', () => {
  const r = boatPriceFor({ boat: { pricePerPerson: 100, childPrice: 50, infantPrice: 0, priceMode: 'per-person-per-trip' }, travelers: 2, children: 1, infants: 2 });
  assert.equal(r.adultsTotal, 200);
  assert.equal(r.childrenTotal, 50);
  assert.equal(r.infantsTotal, 0);
  assert.equal(r.total, 250);
});

test('a boat with no price is refused rather than priced at zero', () => {
  assert.equal(boatPriceFor({ boat: { pricePerPerson: 0 }, travelers: 2 }).reason, 'boat-price-missing');
  assert.equal(boatPriceFor({ boat: { pricePerPerson: 50 }, travelers: 0 }).reason, 'no-travellers');
});
