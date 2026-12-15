// Parity check: the old hotel price formula against the new engine.
//
// Slice 2 replaced the hotel arithmetic in serverPricing with lib/hotelPricing.
// With no pricing periods and no promotions configured, the charge must not
// move by a cent. This script reads the LIVE catalogue from the public API,
// recomputes every package that has rooms both ways, and prints every package
// where the two disagree.
//
//   node scripts/pricing-parity.mjs
//
// Exit code 1 means at least one difference: do not deploy.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
const asModule = (file) => `data:text/javascript;base64,${Buffer.from(readFileSync(path.join(repo, file), 'utf8'), 'utf8').toString('base64')}`;

const { priceStay } = await import(asModule('src/lib/hotelPricing.js'));
const { computeBookingTotals } = await import(asModule('src/lib/bookingTotals.js'));

const SITE = process.env.ORLUXUS_SITE || 'https://www.orluxus.com';
const CATEGORIES = ['relaxation', 'cultural', 'relaxation-cultural', 'nile-cruise', 'beach', 'entertainment-pkg'];

const OCCUPANCY_FIELDS = { single: 'priceSingle', double: 'priceDouble', triple: 'priceTriple' };
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const positive = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
};

// The formula the hotel branch used before slice 2, reproduced exactly:
// room rate -> whole-euro discount -> nights -> 14% tax.
function oldHotelTotals({ item, room, occupancy, nights }) {
  const price = positive(room?.[OCCUPANCY_FIELDS[occupancy]]);
  if (!(price > 0)) return { ok: false };
  const percent = Number(item.hotelDiscount) || 0;
  const discountedNightly = percent > 0 ? Math.round(price * (1 - percent / 100)) : price;
  const basePrice = discountedNightly * nights;
  const original = round2(Math.max(0, basePrice));
  const taxRate = 0.14;
  const finalAmount = round2(original * (1 + taxRate));
  const taxAmount = round2(finalAmount - original);
  return { ok: true, originalAmount: original, finalAmount, taxAmount };
}

function newHotelTotals({ item, room, occupancy, nights }) {
  const checkIn = '2027-03-01';
  const checkOut = new Date(Date.parse(`${checkIn}T00:00:00Z`) + nights * 86400000).toISOString().slice(0, 10);
  const priced = priceStay({ record: item, roomId: room.id, checkIn, checkOut, occupancy, today: '2026-12-15' });
  if (!priced.ok) return { ok: false, reason: priced.reason };
  const totals = computeBookingTotals({
    originalAmount: priced.originalTotal,
    isHotel: true,
    promotionDiscount: priced.discountTotal,
  });
  return { ok: true, ...totals };
}

const fetchJson = async (url) => {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
};

const packages = [];
for (const category of CATEGORIES) {
  try {
    const data = await fetchJson(`${SITE}/api/packages?pkgId=${encodeURIComponent(category)}`);
    const list = Array.isArray(data) ? data : (data?.data || []);
    for (const item of list) packages.push({ category, item });
  } catch (err) {
    console.warn(`[parity] ${category}: ${err.message}`);
  }
}

const withRooms = packages.filter(({ item }) => Array.isArray(item?.hotelRooms) && item.hotelRooms.some((r) => Object.values(OCCUPANCY_FIELDS).some((f) => positive(r?.[f]) > 0)));
console.log(`live packages read: ${packages.length}, with priced rooms: ${withRooms.length}`);

const differences = [];
const notes = [];
let comparisons = 0;
let refusedBoth = 0;

for (const { category, item } of withRooms) {
  for (const room of item.hotelRooms) {
    for (const occupancy of Object.keys(OCCUPANCY_FIELDS)) {
      if (!(positive(room?.[OCCUPANCY_FIELDS[occupancy]]) > 0)) continue;
      for (const nights of [1, 2, 3, 7, 14]) {
        const before = oldHotelTotals({ item, room, occupancy, nights });
        const after = newHotelTotals({ item, room, occupancy, nights });
        comparisons += 1;
        if (!before.ok && !after.ok) { refusedBoth += 1; continue; }
        if (!before.ok !== !after.ok) {
          differences.push({ category, id: item.id, title: item.titleEn || item.title, room: room.id, occupancy, nights, old: before.ok ? before.finalAmount : 'refused', now: after.ok ? after.finalAmount : `refused (${after.reason})` });
          continue;
        }
        // The charge and the tax must be identical. The stored originalAmount is
        // allowed to differ when the hotel carries a legacy discount: the old
        // code stored the already-discounted subtotal there, the new one stores
        // the true original and the offer beside it. That is reported as a NOTE,
        // not a difference, because the guest pays the same amount.
        const same = Math.abs(before.finalAmount - after.finalAmount) < 0.005
          && Math.abs(before.taxAmount - after.taxAmount) < 0.005;
        const subtotalDiffers = Math.abs(before.originalAmount - after.originalAmount) < 0.005 ? false : true;
        if (same && subtotalDiffers) {
          notes.push({ id: item.id, room: room.id, occupancy, nights, oldOriginal: before.originalAmount, newOriginal: after.originalAmount, offer: after.promotionDiscount });
        }
        if (!same) {
          differences.push({
            category, id: item.id, title: item.titleEn || item.title, room: room.id, occupancy, nights,
            old: before.finalAmount, now: after.finalAmount,
            oldOriginal: before.originalAmount, newOriginal: after.originalAmount,
            oldTax: before.taxAmount, newTax: after.taxAmount,
            hotelDiscount: item.hotelDiscount || 0,
          });
        }
      }
    }
  }
}

console.log(`comparisons: ${comparisons} (both refused: ${refusedBoth}), differences: ${differences.length}, subtotal-only notes: ${notes.length}`);
for (const diff of differences) {
  console.log('DIFF', JSON.stringify(diff));
}
if (!withRooms.length) {
  console.log('WARNING: no live package with rooms was read; the comparison proved nothing.');
  process.exit(2);
}
process.exit(differences.length ? 1 : 0);
