// Parity: the hotel price the site charged before slice 2, against the engine.
//
// Slice 2 moved hotel pricing from serverPricing's own arithmetic into
// lib/hotelPricing. For a hotel with no pricing periods and no promotions, the
// charge must be identical to the cent, including the whole-euro rounding the
// old code applied to a discounted night.
//
// The live catalogue currently carries hotels with no discount set, so this
// matrix is what proves the rounding path: every rate, discount and night count
// that could round differently.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
const asModule = (file) => `data:text/javascript;base64,${Buffer.from(readFileSync(path.join(repo, file), 'utf8'), 'utf8').toString('base64')}`;

const { priceStay } = await import(asModule('src/lib/hotelPricing.js'));
const { computeBookingTotals } = await import(asModule('src/lib/bookingTotals.js'));

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const positive = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
};

// The hotel branch exactly as serverPricing.js wrote it before slice 2.
function oldHotelCharge({ rate, hotelDiscount, nights, childrenTotal = 0, extrasTotal = 0 }) {
  const price = positive(rate);
  const percent = Number(hotelDiscount) || 0;
  const discountedNightly = percent > 0 ? Math.round(price * (1 - percent / 100)) : price;
  const basePrice = discountedNightly * nights;
  const originalAmount = round2(basePrice + childrenTotal + extrasTotal);
  const taxRate = 0.14;
  const finalAmount = round2(originalAmount * (1 + taxRate));
  return { originalAmount, finalAmount, taxAmount: round2(finalAmount - originalAmount) };
}

// The same stay through the engine and the shared totals function.
function newHotelCharge({ rate, hotelDiscount, nights, childrenTotal = 0, extrasTotal = 0 }) {
  const record = {
    hotelRooms: [{ id: 'room', nameEn: 'Room', priceDouble: rate }],
    hotelDiscount,
  };
  const checkIn = '2027-03-01';
  const checkOut = new Date(Date.parse(`${checkIn}T00:00:00Z`) + nights * 86400000).toISOString().slice(0, 10);
  const priced = priceStay({ record, roomId: 'room', checkIn, checkOut, occupancy: 'double', today: '2026-12-15' });
  assert.equal(priced.ok, true);
  const totals = computeBookingTotals({
    originalAmount: round2(priced.originalTotal + childrenTotal + extrasTotal),
    isHotel: true,
    promotionDiscount: priced.discountTotal,
  });
  return {
    originalAmount: totals.originalAmount,
    promotionDiscount: totals.promotionDiscount,
    finalAmount: totals.finalAmount,
    taxAmount: totals.taxAmount,
  };
}

test('the charge is identical for every rate, discount and night count that can round differently', () => {
  const rates = [26, 39, 50, 80, 95, 99.5, 100, 110, 123.45, 189, 240];
  const discounts = [0, 5, 10, 15, 20, 25, 33, 50, 90];
  const nightCounts = [1, 2, 3, 7, 14];
  let checked = 0;
  for (const rate of rates) {
    for (const hotelDiscount of discounts) {
      for (const nights of nightCounts) {
        const before = oldHotelCharge({ rate, hotelDiscount, nights });
        const after = newHotelCharge({ rate, hotelDiscount, nights });
        // What the guest pays, and the tax on it, must not move by a cent.
        assert.equal(after.finalAmount, before.finalAmount, `charge: rate ${rate}, ${hotelDiscount}%, ${nights} nights`);
        assert.equal(after.taxAmount, before.taxAmount, `tax: rate ${rate}, ${hotelDiscount}%, ${nights} nights`);
        // The old code stored the ALREADY discounted subtotal as originalAmount,
        // because it had no field for the hotel's own offer. The new record
        // stores the true original plus the offer, so the two must relate
        // exactly: old original = new original less the offer.
        assert.equal(
          round2(after.originalAmount - after.promotionDiscount),
          before.originalAmount,
          `subtotal: rate ${rate}, ${hotelDiscount}%, ${nights} nights`,
        );
        checked += 1;
      }
    }
  }
  assert.equal(checked, rates.length * discounts.length * nightCounts.length);
});

test('children and add-ons, which the engine does not touch, still add up the same', () => {
  for (const rate of [95, 100, 123.45]) {
    for (const hotelDiscount of [0, 15]) {
      const before = oldHotelCharge({ rate, hotelDiscount, nights: 3, childrenTotal: 40, extrasTotal: 55 });
      const after = newHotelCharge({ rate, hotelDiscount, nights: 3, childrenTotal: 40, extrasTotal: 55 });
      assert.equal(after.finalAmount, before.finalAmount, `rate ${rate}, ${hotelDiscount}%`);
    }
  }
});

test('a discounted night still rounds to a whole euro, exactly as the old checkout did', () => {
  // 95 less 15% is 80.75. The old checkout charged 81 a night, and an invoice
  // that says 81 must keep saying 81 after this change.
  const before = oldHotelCharge({ rate: 95, hotelDiscount: 15, nights: 3 });
  const after = newHotelCharge({ rate: 95, hotelDiscount: 15, nights: 3 });
  assert.equal(before.finalAmount, after.finalAmount);
  assert.equal(after.finalAmount, 277.02); // 81 x 3 = 243, +14% = 277.02
});

test('the 14% tax is charged once, on the subtotal after offers', () => {
  const totals = computeBookingTotals({ originalAmount: 300, isHotel: true, promotionDiscount: 60 });
  assert.equal(totals.afterPromotions, 240);
  assert.equal(totals.taxAmount, 33.6);
  assert.equal(totals.finalAmount, 273.6);
});

test('a promo code applies after the hotel offer, not before it', () => {
  const totals = computeBookingTotals({
    originalAmount: 300, isHotel: true, promotionDiscount: 60, discountValue: 10, discountType: 'percentage',
  });
  assert.equal(totals.afterPromotions, 240);
  assert.equal(totals.discountAmount, 24);
  assert.equal(totals.finalAmount, 246.24); // 216 + 14%
});

test('a non-hotel booking is unchanged by the new argument', () => {
  const totals = computeBookingTotals({ originalAmount: 100, isHotel: false, discountValue: 10, discountType: 'fixed', travelers: 2 });
  assert.equal(totals.promotionDiscount, 0);
  assert.equal(totals.discountAmount, 20);
  assert.equal(totals.finalAmount, 80);
  assert.equal(totals.taxAmount, 0);
});
