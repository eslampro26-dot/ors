import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGrounding } from '../src/lib/chatGrounding.js';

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
