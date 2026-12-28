import test from 'node:test';
import assert from 'node:assert/strict';
import { citySlugFromPort, boatCitySlugs, citiesWithBoats } from '../src/lib/boatCities.js';

// Which city a boat belongs to comes from the boat's own ports and routes, so the
// menu never offers a Boats branch for a city that has no boat.
test('ports and route departure ports name the cities a boat belongs to', () => {
  const boat = { ports: ['Hurghada'], routes: [{ nameEn: 'Brothers', fromPort: 'Marsa Alam' }] };
  assert.deepEqual(boatCitySlugs(boat), ['hurghada', 'marsa-alam']);
  assert.equal(citySlugFromPort('Sharm El Sheikh'), 'sharm-el-sheikh');
});

test('a boat with no ports or routes names no city', () => {
  assert.deepEqual(boatCitySlugs({}), []);
  assert.deepEqual(citiesWithBoats([{ nameEn: 'Unplaced', active: true }]), []);
});

test('hidden boats do not put a branch in the menu', () => {
  const boats = [
    { active: true, ports: ['Hurghada'] },
    { active: false, ports: ['Luxor'] },
    { active: true, ports: ['Luxor', 'Aswan'] },
  ];
  assert.deepEqual(citiesWithBoats(boats), ['aswan', 'hurghada', 'luxor']);
});

test('no boats at all means no city gets a branch', () => {
  assert.deepEqual(citiesWithBoats([]), []);
});
