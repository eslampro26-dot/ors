// Unit tests for the date-based hotel pricing engine (src/lib/hotelPricing.js).
//
// The app is a Next project without "type": "module", so its .js files are ESM
// that only Next's bundler reads directly. The engine has no imports, so the
// test loads that exact source as an ES module: the file under test is the file
// that ships, not a copy.
//
// Run with: node --test tests/

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = readFileSync(path.join(here, '..', 'src', 'lib', 'hotelPricing.js'), 'utf8');
const engine = await import(`data:text/javascript;base64,${Buffer.from(source, 'utf8').toString('base64')}`);

const {
  priceStay,
  promotionsForNight,
  blockedNights,
  nightsBetween,
  lowestNightlyPrice,
  validatePeriod,
  validatePromotion,
  validateStopSale,
} = engine;

const TODAY = '2026-12-15';

// The hotel from his worked example: Standard 80 (Jan-Mar) / 100 (Apr-Jun),
// Deluxe 110 / 130, plus the room's own default rates for dates no period covers.
function hotel(overrides = {}) {
  return {
    id: 'hotel-1',
    hotelRooms: [
      { id: 'std', nameEn: 'Standard Room', priceSingle: 80, priceDouble: 80, priceTriple: 80 },
      { id: 'dlx', nameEn: 'Deluxe Room', priceSingle: 110, priceDouble: 110, priceTriple: 110 },
    ],
    pricingPeriods: [
      { id: 'std-low', roomId: 'std', from: '2027-01-01', to: '2027-03-31', priceSingle: 80, priceDouble: 80, priceTriple: 80 },
      { id: 'std-high', roomId: 'std', from: '2027-04-01', to: '2027-06-30', priceSingle: 100, priceDouble: 100, priceTriple: 100 },
      { id: 'dlx-low', roomId: 'dlx', from: '2027-01-01', to: '2027-03-31', priceSingle: 110, priceDouble: 110, priceTriple: 110 },
      { id: 'dlx-high', roomId: 'dlx', from: '2027-04-01', to: '2027-06-30', priceSingle: 130, priceDouble: 130, priceTriple: 130 },
    ],
    promotions: [],
    stopSales: [],
    ...overrides,
  };
}

const aprilOffer = {
  id: 'offer-april',
  name: '20% off April',
  scope: 'room',
  roomId: 'std',
  type: 'percent',
  value: 20,
  validFrom: '2026-12-01',
  validTo: '2027-12-31',
  stayFrom: '2027-04-01',
  stayTo: '2027-04-30',
  stackable: false,
  enabled: true,
};

const stay = (record, checkIn, checkOut, extra = {}) => priceStay({
  record, roomId: 'std', checkIn, checkOut, occupancy: 'double', today: TODAY, ...extra,
});

// ---------------------------------------------------------------------------
// His worked example
// ---------------------------------------------------------------------------

test('his example: one April night at 100 with a 20% April offer shows 100 and charges 80', () => {
  const quote = stay(hotel({ promotions: [aprilOffer] }), '2027-04-10', '2027-04-11');
  assert.equal(quote.ok, true);
  assert.equal(quote.nightCount, 1);
  assert.equal(quote.nights[0].baseRate, 100);
  assert.equal(quote.nights[0].periodId, 'std-high');
  assert.equal(quote.nights[0].discount, 20);
  assert.equal(quote.nights[0].price, 80);
  assert.equal(quote.originalTotal, 100);
  assert.equal(quote.discountTotal, 20);
  assert.equal(quote.finalTotal, 80);
  assert.deepEqual(quote.appliedPromotions.map((p) => p.id), ['offer-april']);
});

test('his example without the offer: the same April night is 100 and no discount is invented', () => {
  const quote = stay(hotel(), '2027-04-10', '2027-04-11');
  assert.equal(quote.originalTotal, 100);
  assert.equal(quote.discountTotal, 0);
  assert.equal(quote.finalTotal, 100);
  assert.deepEqual(quote.appliedPromotions, []);
});

test('the 14% tax is not part of this engine: an 80 night stays 80, not 91.20', () => {
  const quote = stay(hotel({ promotions: [aprilOffer] }), '2027-04-10', '2027-04-11');
  assert.equal(quote.finalTotal, 80);
  assert.equal('taxAmount' in quote, false);
  assert.equal('taxRate' in quote, false);
});

test('Deluxe keeps its own rates: 110 in March, 130 in April', () => {
  const march = priceStay({ record: hotel(), roomId: 'dlx', checkIn: '2027-03-10', checkOut: '2027-03-11', today: TODAY });
  const april = priceStay({ record: hotel(), roomId: 'dlx', checkIn: '2027-04-10', checkOut: '2027-04-11', today: TODAY });
  assert.equal(march.nights[0].baseRate, 110);
  assert.equal(april.nights[0].baseRate, 130);
});

// ---------------------------------------------------------------------------
// Nights and periods
// ---------------------------------------------------------------------------

test('a stay across two periods prices each night from its own period', () => {
  const quote = stay(hotel(), '2027-03-30', '2027-04-02');
  assert.equal(quote.nightCount, 3);
  assert.deepEqual(quote.nights.map((n) => n.date), ['2027-03-30', '2027-03-31', '2027-04-01']);
  assert.deepEqual(quote.nights.map((n) => n.baseRate), [80, 80, 100]);
  assert.deepEqual(quote.nights.map((n) => n.periodId), ['std-low', 'std-low', 'std-high']);
  assert.equal(quote.originalTotal, 260);
});

test('a night outside every period falls back to the room\'s own rate', () => {
  const quote = stay(hotel(), '2027-07-01', '2027-07-03');
  assert.equal(quote.nightCount, 2);
  assert.deepEqual(quote.nights.map((n) => n.rateSource), ['room', 'room']);
  assert.deepEqual(quote.nights.map((n) => n.periodId), [null, null]);
  assert.equal(quote.originalTotal, 160);
});

test('the arrival night is charged and the departure night is not', () => {
  const quote = stay(hotel(), '2027-03-30', '2027-04-02');
  const dates = quote.nights.map((n) => n.date);
  assert.equal(dates.includes('2027-03-30'), true);
  assert.equal(dates.includes('2027-04-02'), false);
  assert.equal(quote.checkOut, '2027-04-02');
});

test('a single-night stay is one night', () => {
  const quote = stay(hotel(), '2027-04-01', '2027-04-02');
  assert.equal(quote.nightCount, 1);
  assert.equal(quote.originalTotal, 100);
  assert.equal(quote.checkOut, '2027-04-02');
});

test('a stay that ends where it starts is refused, not sold as one night', () => {
  assert.equal(stay(hotel(), '2027-04-01', '2027-04-01').reason, 'invalid_dates');
  assert.equal(stay(hotel(), '2027-04-02', '2027-04-01').reason, 'invalid_dates');
  assert.equal(stay(hotel(), '2027-02-30', '2027-03-02').reason, 'invalid_dates');
  assert.equal(stay(hotel(), '01/04/2027', '2027-04-03').reason, 'invalid_dates');
});

test('an unknown room category is refused', () => {
  const quote = priceStay({ record: hotel(), roomId: 'suite', checkIn: '2027-04-01', checkOut: '2027-04-03', today: TODAY });
  assert.equal(quote.ok, false);
  assert.equal(quote.reason, 'room_not_found');
});

// ---------------------------------------------------------------------------
// Promotions
// ---------------------------------------------------------------------------

test('a promotion covering only part of the stay discounts only its own nights', () => {
  const quote = stay(hotel({ promotions: [aprilOffer] }), '2027-03-30', '2027-04-02');
  assert.deepEqual(quote.nights.map((n) => n.discount), [0, 0, 20]);
  assert.equal(quote.originalTotal, 260);
  assert.equal(quote.discountTotal, 20);
  assert.equal(quote.finalTotal, 240);
  assert.deepEqual(quote.appliedPromotions[0].nights, ['2027-04-01']);
});

test('two overlapping offers, one not combinable: only the best single one applies', () => {
  const fixed = {
    id: 'offer-fixed', name: '10 off', scope: 'hotel', type: 'fixed', value: 10,
    validFrom: '2026-12-01', validTo: '2027-12-31', stayFrom: '2027-04-01', stayTo: '2027-04-30',
    stackable: true, enabled: true,
  };
  const quote = stay(hotel({ promotions: [aprilOffer, fixed] }), '2027-04-10', '2027-04-11');
  assert.deepEqual(quote.appliedPromotions.map((p) => p.id), ['offer-april']);
  assert.equal(quote.finalTotal, 80);
  assert.equal(quote.nights[0].promotions.length, 1);
});

test('two combinable offers stack: 10% then 5 off a 100 night is 85', () => {
  const percent = {
    id: 'stack-percent', name: '10%', scope: 'hotel', type: 'percent', value: 10,
    validTo: '2027-12-31', stackable: true, enabled: true,
  };
  const fixed = {
    id: 'stack-fixed', name: '5 off', scope: 'hotel', type: 'fixed', value: 5,
    validTo: '2027-12-31', stackable: true, enabled: true,
  };
  const quote = stay(hotel({ promotions: [fixed, percent] }), '2027-04-10', '2027-04-11');
  assert.deepEqual(quote.appliedPromotions.map((p) => p.id), ['stack-percent', 'stack-fixed']);
  assert.equal(quote.nights[0].discount, 15);
  assert.equal(quote.finalTotal, 85);
});

test('the night never goes below zero when the offer is larger than the room', () => {
  const huge = {
    id: 'too-much', name: '500 off', scope: 'hotel', type: 'fixed', value: 500,
    validTo: '2027-12-31', stackable: false, enabled: true,
  };
  const quote = stay(hotel({ promotions: [huge] }), '2027-04-10', '2027-04-11');
  assert.equal(quote.nights[0].discount, 100);
  assert.equal(quote.nights[0].price, 0);
  assert.equal(quote.finalTotal, 0);
});

test('a disabled offer does nothing', () => {
  const quote = stay(hotel({ promotions: [{ ...aprilOffer, enabled: false }] }), '2027-04-10', '2027-04-11');
  assert.equal(quote.finalTotal, 100);
  assert.deepEqual(quote.appliedPromotions, []);
});

test('an offer for another room category does not touch this one', () => {
  const quote = stay(hotel({ promotions: [{ ...aprilOffer, roomId: 'dlx' }] }), '2027-04-10', '2027-04-11');
  assert.equal(quote.finalTotal, 100);
});

test('a hotel-wide offer applies to every room', () => {
  const wide = { id: 'hotel-wide', name: '10% hotel', scope: 'hotel', type: 'percent', value: 10, validTo: '2027-12-31', enabled: true };
  const record = hotel({ promotions: [wide] });
  const std = priceStay({ record, roomId: 'std', checkIn: '2027-04-10', checkOut: '2027-04-11', today: TODAY });
  const dlx = priceStay({ record, roomId: 'dlx', checkIn: '2027-04-10', checkOut: '2027-04-11', today: TODAY });
  assert.equal(std.finalTotal, 90);
  assert.equal(dlx.finalTotal, 117);
});

test('a minimum-nights offer is ignored on a shorter stay and applies on a longer one', () => {
  const fiveNights = { ...aprilOffer, id: 'offer-5', minNights: 5 };
  const threeNights = stay(hotel({ promotions: [fiveNights] }), '2027-04-01', '2027-04-04');
  const five = stay(hotel({ promotions: [fiveNights] }), '2027-04-01', '2027-04-06');
  assert.equal(threeNights.finalTotal, 300);
  assert.equal(five.nightCount, 5);
  assert.equal(five.finalTotal, 400);
});

test('an offer judged from its sale window: not started yet means no discount', () => {
  const future = { ...aprilOffer, validFrom: '2027-02-01', validTo: '2027-12-31' };
  const quote = stay(hotel({ promotions: [future] }), '2027-04-10', '2027-04-11');
  assert.equal(quote.finalTotal, 100);
});

test('an offer on exact dates covers those dates only', () => {
  const exact = {
    id: 'easter', name: 'Easter days', scope: 'hotel', type: 'percent', value: 15,
    dates: ['2027-04-10', '2027-04-11'], stackable: false, enabled: true,
  };
  const quote = stay(hotel({ promotions: [exact] }), '2027-04-09', '2027-04-12');
  assert.deepEqual(quote.nights.map((n) => n.discount), [0, 15, 15]);
  assert.equal(quote.finalTotal, 270);
});

test('the old whole-hotel percentage is read as one hotel-wide offer', () => {
  const record = hotel({ hotelDiscount: 15 });
  const quote = stay(record, '2027-04-10', '2027-04-11');
  assert.equal(quote.originalTotal, 100);
  assert.equal(quote.finalTotal, 85);
  assert.equal(quote.appliedPromotions[0].id, 'legacy_hotel_discount');
});

test('once real promotions exist the old field is not applied on top of them', () => {
  const record = hotel({ hotelDiscount: 15, promotions: [aprilOffer] });
  const quote = stay(record, '2027-04-10', '2027-04-11');
  assert.equal(quote.finalTotal, 80);
  assert.deepEqual(quote.appliedPromotions.map((p) => p.id), ['offer-april']);
});

// ---------------------------------------------------------------------------
// Stop sale
// ---------------------------------------------------------------------------

test('a stay touching a stop-sale night is refused and names the blocked nights', () => {
  const record = hotel({
    stopSales: [{ id: 'sale-april', scope: 'room', roomId: 'std', from: '2027-04-10', to: '2027-04-15', reason: 'Fully booked' }],
  });
  const quote = stay(record, '2027-04-09', '2027-04-16');
  assert.equal(quote.ok, false);
  assert.equal(quote.reason, 'stop_sale');
  assert.deepEqual(quote.blockedDates.map((b) => b.date), [
    '2027-04-10', '2027-04-11', '2027-04-12', '2027-04-13', '2027-04-14', '2027-04-15',
  ]);
  // The nights are still priced, so the page can show what the stay would cost.
  assert.equal(quote.nightCount, 7);
  assert.equal(quote.originalTotal, 700);
});

test('the same stay is bookable one day earlier, and after the sale ends it reopens by itself', () => {
  const record = hotel({
    stopSales: [{ id: 'sale-april', scope: 'room', roomId: 'std', from: '2027-04-10', to: '2027-04-15' }],
  });
  assert.equal(stay(record, '2027-04-08', '2027-04-10').ok, true);
  // The last sale date is still blocked; the day after it is not.
  assert.equal(stay(record, '2027-04-15', '2027-04-17').ok, false);
  assert.equal(stay(record, '2027-04-16', '2027-04-18').ok, true);
});

test('a stop sale on one room category leaves the other rooms bookable', () => {
  const record = hotel({
    stopSales: [{ id: 'sale-std', scope: 'room', roomId: 'std', from: '2027-04-10', to: '2027-04-15' }],
  });
  assert.equal(priceStay({ record, roomId: 'dlx', checkIn: '2027-04-09', checkOut: '2027-04-16', today: TODAY }).ok, true);
  assert.equal(priceStay({ record, roomId: 'std', checkIn: '2027-04-09', checkOut: '2027-04-16', today: TODAY }).ok, false);
});

test('a hotel-wide stop sale blocks every room', () => {
  const record = hotel({ stopSales: [{ id: 'sale-all', scope: 'hotel', from: '2027-04-10', to: '2027-04-15' }] });
  assert.equal(priceStay({ record, roomId: 'dlx', checkIn: '2027-04-10', checkOut: '2027-04-11', today: TODAY }).ok, false);
});

test('a disabled stop sale blocks nothing', () => {
  const record = hotel({ stopSales: [{ id: 'sale-off', scope: 'hotel', from: '2027-04-10', to: '2027-04-15', enabled: false }] });
  assert.equal(stay(record, '2027-04-10', '2027-04-11').ok, true);
});

test('blockedNights answers on its own for a list of nights', () => {
  const record = hotel({ stopSales: [{ id: 's', scope: 'hotel', from: '2027-04-10', to: '2027-04-11', reason: 'x' }] });
  const blocked = blockedNights({ record, roomId: 'std', nights: ['2027-04-09', '2027-04-10', '2027-04-11', '2027-04-12'] });
  assert.deepEqual(blocked.map((b) => b.date), ['2027-04-10', '2027-04-11']);
  assert.equal(blocked[0].saleId, 's');
});

// ---------------------------------------------------------------------------
// From-price
// ---------------------------------------------------------------------------

test('the from-price is the cheapest night the room can actually be sold at', () => {
  // Standard: 80 in Jan-Mar, 100 in Apr-Jun less the 20% April offer = 80.
  const record = hotel({ promotions: [aprilOffer] });
  assert.equal(lowestNightlyPrice({ record, roomId: 'std', today: TODAY }), 80);
});

test('an offer can make a high season cheaper than the low season, and the card follows', () => {
  // Deluxe: 110 in Jan-Mar, 130 in Apr-Jun, 20% off in April = 104.
  const deluxeOffer = { ...aprilOffer, id: 'offer-dlx', roomId: 'dlx' };
  const record = hotel({ promotions: [deluxeOffer] });
  assert.equal(lowestNightlyPrice({ record, roomId: 'dlx', today: TODAY }), 104);
});

test('a period that has already ended is not a sellable price', () => {
  const record = hotel();
  const later = '2027-08-01';
  // Every 2027 Jan-Jun period is in the past by then; only the room default is left.
  assert.equal(lowestNightlyPrice({ record, roomId: 'std', today: later }), 80);
});

test('the from-price of the Deluxe room ignores the Standard offer', () => {
  const record = hotel({ promotions: [aprilOffer] });
  assert.equal(lowestNightlyPrice({ record, roomId: 'dlx', today: TODAY }), 110);
});

// ---------------------------------------------------------------------------
// Validation: the rules the admin screen will call
// ---------------------------------------------------------------------------

test('two periods for the same room may not overlap', () => {
  const existing = [{ id: 'p1', roomId: 'std', from: '2027-01-01', to: '2027-03-31' }];
  const clash = validatePeriod(
    { id: 'p2', roomId: 'std', from: '2027-03-15', to: '2027-04-30', priceDouble: 100 },
    { periods: existing },
  );
  assert.equal(clash.ok, false);
  assert.equal(clash.errors[0].code, 'overlap');
});

test('periods that touch end to start are not an overlap', () => {
  const existing = [{ id: 'p1', roomId: 'std', from: '2027-01-01', to: '2027-03-31' }];
  const next = validatePeriod(
    { id: 'p2', roomId: 'std', from: '2027-04-01', to: '2027-06-30', priceDouble: 100 },
    { periods: existing },
  );
  assert.equal(next.ok, true);
});

test('two different rooms may hold the same dates', () => {
  const existing = [{ id: 'p1', roomId: 'std', from: '2027-01-01', to: '2027-03-31' }];
  const other = validatePeriod(
    { id: 'p2', roomId: 'dlx', from: '2027-01-01', to: '2027-03-31', priceDouble: 110 },
    { periods: existing },
  );
  assert.equal(other.ok, true);
});

test('a period must have a room, two real dates, and a rate', () => {
  assert.equal(validatePeriod({ from: '2027-01-01', to: '2027-02-01', priceDouble: 90 }).errors[0].code, 'missing_room');
  assert.equal(validatePeriod({ roomId: 'std', from: '2027-02-01', to: '2027-01-01', priceDouble: 90 }).errors[0].code, 'invalid_range');
  assert.equal(validatePeriod({ roomId: 'std', from: '2027-01-01', to: '2027-02-01' }).errors[0].code, 'invalid_rate');
  assert.equal(validatePeriod({ roomId: 'std', from: '2027-01-01', to: '2027-02-01', priceDouble: -5 }).errors[0].code, 'invalid_rate');
  assert.equal(validatePeriod({ roomId: 'x', from: '2027-01-01', to: '2027-02-01', priceDouble: 9 }, { roomIds: ['std'] }).errors[0].code, 'unknown_room');
});

test('a discount with no end is refused', () => {
  const result = validatePromotion({ id: 'x', scope: 'hotel', type: 'percent', value: 20 });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.code === 'no_end'));
});

test('an open-ended offer is allowed only when the caller says so, for the old field', () => {
  assert.equal(validatePromotion({ id: 'x', scope: 'hotel', type: 'percent', value: 20 }, { allowOpenEnded: true }).ok, true);
});

test('an invalid discount value is refused', () => {
  assert.ok(validatePromotion({ scope: 'hotel', type: 'percent', value: 0, validTo: '2027-01-01' }).errors.some((e) => e.code === 'invalid_value'));
  assert.ok(validatePromotion({ scope: 'hotel', type: 'percent', value: 120, validTo: '2027-01-01' }).errors.some((e) => e.code === 'invalid_value'));
  assert.ok(validatePromotion({ scope: 'hotel', type: 'half', value: 20, validTo: '2027-01-01' }).errors.some((e) => e.code === 'invalid_type'));
});

test('a minimum-nights offer longer than its own window is refused', () => {
  const result = validatePromotion({
    scope: 'hotel', type: 'percent', value: 10, stayFrom: '2027-04-01', stayTo: '2027-04-03', minNights: 5,
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.code === 'min_nights_exceeds_window'));
});

test('a promotion for a room that is not this hotel\'s is refused', () => {
  const result = validatePromotion(
    { scope: 'room', roomId: 'suite', type: 'percent', value: 10, validTo: '2027-01-01' },
    { roomIds: ['std', 'dlx'] },
  );
  assert.ok(result.errors.some((e) => e.code === 'unknown_room'));
});

test('a valid offer passes', () => {
  assert.equal(validatePromotion(aprilOffer, { roomIds: ['std', 'dlx'] }).ok, true);
});

test('a stop sale needs two real dates and a scope', () => {
  assert.equal(validateStopSale({ scope: 'hotel', from: '2027-04-10', to: '2027-04-15' }).ok, true);
  assert.equal(validateStopSale({ from: '2027-04-10', to: '2027-04-15' }).errors[0].code, 'missing_scope');
  assert.equal(validateStopSale({ scope: 'hotel', from: '2027-04-15', to: '2027-04-10' }).errors[0].code, 'invalid_range');
  assert.equal(validateStopSale({ scope: 'room', from: '2027-04-10', to: '2027-04-15' }).errors[0].code, 'missing_room');
});

// ---------------------------------------------------------------------------
// Shapes the panel actually saves
// ---------------------------------------------------------------------------

test('rates saved as strings are read as numbers', () => {
  const record = hotel({
    hotelRooms: [{ id: 'std', nameEn: 'Standard Room', priceSingle: '', priceDouble: '95', priceTriple: '' }],
    pricingPeriods: [],
  });
  const quote = priceStay({ record, roomId: 'std', checkIn: '2027-04-10', checkOut: '2027-04-11', today: TODAY });
  assert.equal(quote.ok, true);
  assert.equal(quote.nights[0].baseRate, 95);
});

test('a room with no rate of its own is priced by its period', () => {
  const record = hotel({
    hotelRooms: [{ id: 'std', nameEn: 'Standard Room', priceSingle: '', priceDouble: '', priceTriple: '' }],
    pricingPeriods: [{ id: 'p', roomId: 'std', from: '2027-04-01', to: '2027-04-30', priceDouble: 120 }],
  });
  const inside = priceStay({ record, roomId: 'std', checkIn: '2027-04-10', checkOut: '2027-04-11', today: TODAY });
  const outside = priceStay({ record, roomId: 'std', checkIn: '2027-07-10', checkOut: '2027-07-11', today: TODAY });
  assert.equal(inside.nights[0].baseRate, 120);
  assert.equal(outside.ok, false);
  assert.equal(outside.reason, 'no_rate');
  assert.deepEqual(outside.missingRateDates, ['2027-07-10']);
});

test('a record with no hotel data at all is refused instead of priced', () => {
  assert.equal(priceStay({ record: {}, roomId: 'std', checkIn: '2027-04-10', checkOut: '2027-04-11', today: TODAY }).reason, 'room_not_found');
  assert.equal(priceStay({ record: undefined, roomId: 'std', checkIn: '2027-04-10', checkOut: '2027-04-11', today: TODAY }).reason, 'room_not_found');
});

test('an occupancy with no rate is refused rather than borrowed from another one', () => {
  const record = hotel({ hotelRooms: [{ id: 'std', nameEn: 'Standard Room', priceSingle: 60, priceDouble: 80, priceTriple: '' }] });
  const triple = priceStay({ record, roomId: 'std', checkIn: '2027-07-01', checkOut: '2027-07-02', occupancy: 'triple', today: TODAY });
  assert.equal(triple.ok, false);
  assert.equal(triple.reason, 'no_rate');
});

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

test('night counting survives a DST change', () => {
  // Egypt starts DST at the end of April; a calendar-day count must not care.
  assert.deepEqual(nightsBetween('2027-04-29', '2027-05-02'), ['2027-04-29', '2027-04-30', '2027-05-01']);
  assert.deepEqual(nightsBetween('2027-10-28', '2027-11-01'), ['2027-10-28', '2027-10-29', '2027-10-30', '2027-10-31']);
});

test('promotionsForNight applies percentages before fixed amounts', () => {
  const { applied, price } = promotionsForNight({
    baseRate: 100,
    applicable: [
      { id: 'f', type: 'fixed', value: 10, stackable: true },
      { id: 'p', type: 'percent', value: 25, stackable: true },
    ],
  });
  assert.deepEqual(applied.map((a) => a.id), ['p', 'f']);
  assert.equal(price, 65);
});
