import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBookableDate, normalizeAvailability, hasAvailabilityRules, availabilitySummary, todayString } from '../src/lib/availability.js';

const today = '2026-12-28'; // a Monday
const opts = { today };

// A record with nothing set is bookable every day: the change must never make an
// existing service unbookable.
test('a record with nothing set is bookable on any coming day', () => {
  assert.equal(checkBookableDate({}, '2026-12-29', opts).ok, true);
  assert.equal(checkBookableDate({}, '2027-06-01', opts).ok, true);
  assert.equal(hasAvailabilityRules({}), false);
});

test('a weekday that is allowed passes, a weekday that is not is refused', () => {
  const record = { availableDays: [1, 3] }; // Monday and Wednesday
  assert.equal(checkBookableDate(record, '2026-12-30', opts).ok, true); // Wednesday
  const closed = checkBookableDate(record, '2026-12-31', opts); // Thursday
  assert.equal(closed.ok, false);
  assert.equal(closed.code, 'weekday-closed');
  assert.ok(closed.reason.length > 10);
});

test('an explicit list of dates allows only those dates', () => {
  const record = { availableDates: ['2027-01-05', '2027-02-09'], availableDays: [1, 2, 3, 4, 5, 6, 0] };
  assert.equal(checkBookableDate(record, '2027-01-05', opts).ok, true);
  const other = checkBookableDate(record, '2027-01-06', opts);
  assert.equal(other.ok, false);
  assert.equal(other.code, 'date-not-listed');
});

test('a stop-sale window refuses the dates inside it and allows the ones outside', () => {
  const record = { stopSale: { on: true, from: '2026-12-29', to: '2027-01-02' } };
  assert.equal(checkBookableDate(record, '2026-12-30', opts).ok, false);
  assert.equal(checkBookableDate(record, '2026-12-30', opts).code, 'stop-sale');
  assert.equal(checkBookableDate(record, '2027-01-03', opts).ok, true);
  // A switch with no window stops everything from now on.
  assert.equal(checkBookableDate({ stopSale: { on: true } }, '2027-05-05', opts).ok, false);
});

test('a date in the past is refused', () => {
  const past = checkBookableDate({}, '2026-12-27', opts);
  assert.equal(past.ok, false);
  assert.equal(past.code, 'date-past');
});

test('a missing or malformed date is refused with its own reason', () => {
  assert.equal(checkBookableDate({}, '', opts).code, 'date-missing');
  assert.equal(checkBookableDate({}, 'next tuesday', opts).code, 'date-missing');
});

test('normalize keeps only real weekdays and real dates', () => {
  const norm = normalizeAvailability({ availableDays: [1, 9, 'x', 3], availableDates: ['2027-01-05', 'soon'] });
  assert.deepEqual(norm.days, [1, 3]);
  assert.deepEqual(norm.dates, ['2027-01-05']);
  assert.equal(availabilitySummary({ availableDays: [1, 3] }), 'Monday, Wednesday');
  assert.equal(availabilitySummary({}), 'Every day');
  assert.equal(todayString(new Date('2026-12-28T10:00:00')), '2026-12-28');
});
