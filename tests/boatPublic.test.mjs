import test from 'node:test';
import assert from 'node:assert/strict';
import { publicBoat, boatPath, boatCheckoutPath, departurePath, isBoatKind } from '../src/lib/boatPublic.js';

// A boat must be sellable on its own: its page has a price, a path, and a
// checkout link that names the boat itself rather than a package.
test('a boat has its own page path and its own checkout link', () => {
  const boat = publicBoat({ id: 'b1', kind: 'liveaboard', slug: 'blue-horizon', nameEn: 'Blue Horizon', pricePerPerson: 120 });
  assert.equal(boatPath(boat), '/boats/liveaboard/blue-horizon');
  const link = boatCheckoutPath(boat);
  assert.ok(link.startsWith('/checkout?'));
  const params = new URLSearchParams(link.split('?')[1]);
  assert.equal(params.get('type'), 'boat');
  assert.equal(params.get('itemId'), 'b1');
  assert.equal(params.get('titleEn'), 'Blue Horizon');
});

test('a per-night boat carries the nights into the checkout link', () => {
  const boat = publicBoat({ id: 'b2', kind: 'nile-cruise', slug: 'nile-star', nameEn: 'Nile Star', priceMode: 'per-person-per-night', pricePerPerson: 90 });
  const params = new URLSearchParams(boatCheckoutPath(boat, { nights: 4 }).split('?')[1]);
  assert.equal(params.get('nights'), '4');
  assert.equal(params.get('category'), 'boats');
});

test('only the two real sections are accepted, and nothing admin-only leaks', () => {
  assert.equal(isBoatKind('liveaboard'), true);
  assert.equal(isBoatKind('nile-cruise'), true);
  assert.equal(isBoatKind('yacht'), false);
  const boat = publicBoat({ id: 'b3', nameEn: 'X', internalNotes: 'secret', active: false });
  assert.equal(boat.internalNotes, undefined);
  assert.equal(boat.active, undefined);
});

test('a departure links to its own package page', () => {
  const path = departurePath({ id: 'abc12345', pkgId: 'liveaboard', titleEn: 'Brothers 7 nights' });
  assert.ok(path.startsWith('/packages/liveaboard/'));
  assert.ok(path.includes('brothers'));
});
