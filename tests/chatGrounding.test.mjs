import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGrounding, inventedPrices, suggestLinks } from '../src/lib/chatGrounding.js';

const trip = {
  id: 'custom_1',
  slug: 'hurghada',
  category: 'sea-trips',
  titleEn: 'Dolphin Experience & Snorkeling',
  titleDe: 'Delfin-Erlebnis & Schnorcheln',
  duration: '7 hours',
  enableTiers: true,
  economyPrice: 46,
  businessPrice: 60,
  vipPrice: 95,
  economyChildPrice: 23,
  // Everything below must never reach the model.
  commissionTier1: 12,
  commissionTier2: 10,
  commissionTier3: 8,
  commissionTier4: 5,
  displayPrice: 999,
  firestoreDocId: 'secret-doc',
  translationMeta: { de: 'machine' },
  specialRequests: 'internal note',
};

const settings = {
  siteName: 'ORLUXUS',
  whatsapp: '201038820019',
  companyEmail: 'info@orluxus.com',
  emergencyPhone: '123',
  // Secrets and internal settings that must stay out.
  smtpPassword: 'nope',
  paytabsKey: 'nope',
  paypalSecret: 'nope',
};

const { text } = buildGrounding({
  locale: 'de',
  trips: [trip],
  packages: [],
  settings,
});

test('grounding carries the published price and the localized title', () => {
  assert.match(text, /Delfin-Erlebnis & Schnorcheln/);
  assert.match(text, /Economy 46 EUR/);
  assert.match(text, /Business 60 EUR/);
  assert.match(text, /VIP 95 EUR/);
  assert.match(text, /child 23 EUR/);
});

test('grounding never carries internal or secret fields', () => {
  for (const forbidden of [
    'commissionTier', 'displayPrice', 'firestoreDocId', 'translationMeta',
    'specialRequests', 'smtpPassword', 'paytabsKey', 'paypalSecret',
  ]) {
    assert.equal(text.includes(forbidden), false, `grounding leaked ${forbidden}`);
  }
  assert.equal(text.includes('999'), false, 'grounding leaked the internal display price');
});

test('grounding says plainly what it does not cover', () => {
  assert.match(text, /WHAT IS NOT HERE/);
  assert.match(text, /availability for a specific date/);
});

// ── Anti-fabrication and page links ──────────────────────────────────────
test('a price the catalogue does not contain is caught', () => {
  const grounding = 'Trip: Dolphin Experience. Price 46 EUR. Child 23 EUR.';
  assert.deepEqual(inventedPrices('The price is 46 EUR and the child is 23 EUR.', grounding), []);
  assert.deepEqual(inventedPrices('The price is 99 EUR.', grounding), ['99']);
  assert.deepEqual(inventedPrices('VIP is €120, child 23 EUR.', grounding), ['120']);
});

test('a reply with no figures passes the guard', () => {
  assert.deepEqual(inventedPrices('The trip page shows the current price.', 'Price 46 EUR.'), []);
});

test('links come from the catalogue and point at real pages', () => {
  const links = suggestLinks({
    question: 'how much is the dolphin snorkeling trip in hurghada',
    trips: [{ id: 'custom_1', slug: 'hurghada', category: 'sea-trips', titleEn: 'Dolphin Experience & Snorkeling' }],
    packages: [],
  });
  assert.equal(links.length, 1);
  assert.equal(links[0].label, 'Dolphin Experience & Snorkeling');
  assert.equal(links[0].href, '/city/hurghada/sea-trips/dolphin-experience-snorkeling-ustom1');
});

test('an unrelated question gets no invented links', () => {
  const links = suggestLinks({
    question: 'do you accept visa',
    trips: [{ id: 'x1', slug: 'hurghada', category: 'sea-trips', titleEn: 'Dolphin Experience' }],
    packages: [],
  });
  assert.deepEqual(links, []);
});
