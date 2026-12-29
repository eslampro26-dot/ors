// Worked proof for point 2: a service's price changes only when the admin has
// turned on BOTH the three-category ladder and a group table for the category
// the customer booked. Run: node proof-group-pricing.mjs
import { normalizeGroupPricing, quoteGroup, lowestGroupRate } from './src/lib/groupPricing.js';

// Two real services, with the fields the live catalogue holds for them.
const mahmya = {
  id: 'custom_1786814445651_zwxq',
  titleEn: 'Mahmya island & snorkeling',
  price: 108, childPrice: 49, infantPrice: 0,
  enableTiers: false,
  economyPrice: 108, businessPrice: 108, vipPrice: 108,
};

const safari = {
  id: 'custom_1787010064487_wyhw',
  titleEn: 'Safari Quad - 3Hours',
  price: 36, childPrice: 18, infantPrice: 0,
  enableTiers: true,
  economyPrice: 36, businessPrice: 50, vipPrice: 70,
};

const party = { adults: 2, children: 1, infants: 0 };
const q = (rec, category) => quoteGroup({ record: rec, ...party, category });

const line = (label, rec, category) => {
  const out = q(rec, category);
  console.log(
    label.padEnd(62),
    out ? `group total ${out.total} (${out.bands.map((b) => `${b.key} ${b.count}x${b.rate}`).join(', ')})` : 'no group price -> ladder price unchanged'
  );
};

console.log('--- A. Group pricing off (the state of every service on the site today) ---');
line('Mahmya, economy (group pricing absent)', mahmya, 'economy');
line('Safari Quad, economy (three categories on, no group table)', safari, 'economy');
line('Safari Quad, business', safari, 'business');
line('Safari Quad, vip', safari, 'vip');

console.log('\n--- B. One shared group table, no per-category tables ---');
const shared = {
  ...safari,
  groupPricing: {
    enabled: true,
    maxPerBooking: 10,
    bands: {
      adult: { mode: 'group', table: [{ size: 1, price: 60 }, { size: 4, price: 50 }] },
      child: { mode: 'fixed', fixedPrice: 30 },
      infant: { mode: 'free' },
    },
  },
};
line('Safari Quad, economy', shared, 'economy');
line('Safari Quad, business', shared, 'business');
line('Safari Quad, vip', shared, 'vip');
console.log('all three categories pay the same shared table:',
  new Set(['economy', 'business', 'vip'].map((c) => q(shared, c).total)).size === 1);

console.log('\n--- C. A table on Business only ---');
const perCat = {
  ...shared,
  groupPricing: {
    ...shared.groupPricing,
    categories: {
      business: {
        enabled: true,
        maxPerBooking: 6,
        bands: {
          adult: { mode: 'fixed', fixedPrice: 45 },
          child: { mode: 'fixed', fixedPrice: 22 },
          infant: { mode: 'free' },
        },
      },
    },
  },
};
line('Safari Quad, economy (shared table)', perCat, 'economy');
line('Safari Quad, business (its own table)', perCat, 'business');
line('Safari Quad, vip (shared table)', perCat, 'vip');
console.log('business differs from economy:', q(perCat, 'business').total !== q(perCat, 'economy').total);
console.log('economy still equals the shared total:', q(perCat, 'economy').total === q(shared, 'economy').total);
console.log('vip still equals the shared total:', q(perCat, 'vip').total === q(shared, 'vip').total);
console.log('business capacity comes from its own table:', q(perCat, 'business').maxPerBooking === 6);

console.log('\n--- D. Per-category tables on a service without the three categories ---');
const single = {
  ...mahmya,
  enableTiers: false,
  groupPricing: { ...perCat.groupPricing },
};
line('Mahmya (enableTiers false), asked for business', single, 'business');
console.log('per-category tables ignored, shared table used:',
  q(single, 'business').total === q(shared, 'business').total);

console.log('\n--- E. The "from" price each page shows ---');
console.log('shared table lowest per-person rate:', lowestGroupRate(shared, 'economy'));
console.log('business-only table, economy lowest:', lowestGroupRate(perCat, 'economy'),
  '| business lowest:', lowestGroupRate(perCat, 'business'));
console.log('no group pricing -> null (page keeps the ladder):', lowestGroupRate(safari, 'economy'));
