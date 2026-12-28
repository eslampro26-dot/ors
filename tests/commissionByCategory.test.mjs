import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBookingCommission,
  rateForServiceCategoryTier,
  categoryOfBooking,
} from '../src/lib/commission.js';

// Point 1: when a service sells in the three categories, each category carries
// its own four partner-tier rates. These tests pin which rate a booking gets,
// and that a service without the matrix keeps exactly the old behaviour.

const service = {
  id: 'trip-1',
  enableTiers: true,
  commissionTier1: 10,
  commissionTier2: 15,
  commissionTier3: 20,
  commissionTier4: 25,
  commissionByTier: {
    economy: [5, 6, 7, 8],
    business: [11, 12, 13, 14],
    vip: [21, 22, 23, 24],
  },
};

const booking = (over = {}) => ({
  agentId: 'agent-1',
  itemId: 'trip-1',
  itemType: 'trip',
  finalAmount: 1000,
  originalAmount: 1000,
  discountAmount: 0,
  ...over,
});

const platinum = { id: 'agent-1', tier: 'platinum' };
const bronze = { id: 'agent-1', tier: 'bronze' };

test('the booked category picks its own row of the matrix', () => {
  const vip = computeBookingCommission({ booking: booking({ tier: 'vip' }), services: [service], agent: platinum });
  assert.equal(vip.rate, 24);
  assert.equal(vip.rateSource, 'service-category');
  assert.equal(vip.category, 'vip');

  const business = computeBookingCommission({ booking: booking({ tier: 'business' }), services: [service], agent: bronze });
  assert.equal(business.rate, 11);
  assert.equal(business.category, 'business');
});

test('a booking with no category is the Standard one', () => {
  assert.equal(categoryOfBooking({}), 'economy');
  assert.equal(categoryOfBooking({ tier: 'standard' }), 'economy');
  const std = computeBookingCommission({ booking: booking({}), services: [service], agent: bronze });
  assert.equal(std.rate, 5);
});

test('the amount follows the category rate on the commission base', () => {
  const r = computeBookingCommission({ booking: booking({ tier: 'business' }), services: [service], agent: platinum });
  assert.equal(r.rate, 14);
  assert.equal(r.base, 1000);
  assert.equal(r.amount, 140);
});

test('a service without the three categories keeps the single tier rate', () => {
  const flat = { ...service, enableTiers: false };
  const r = computeBookingCommission({ booking: booking({ tier: 'vip' }), services: [flat], agent: platinum });
  assert.equal(r.rate, 25);
  assert.equal(r.rateSource, 'service');
  assert.equal(rateForServiceCategoryTier(flat, 'platinum', 'vip'), null);
});

test('an enabled service with no matrix yet falls back to the single rate', () => {
  const noMatrix = { ...service, commissionByTier: undefined };
  const r = computeBookingCommission({ booking: booking({ tier: 'vip' }), services: [noMatrix], agent: platinum });
  assert.equal(r.rate, 25);
  assert.equal(r.rateSource, 'service');
});

test('an empty cell falls back to the single rate for that tier', () => {
  const partial = { ...service, commissionByTier: { economy: [5, null, 7, 8], business: [], vip: [] } };
  assert.equal(rateForServiceCategoryTier(partial, 'silver', 'economy'), null);
  const r = computeBookingCommission({ booking: booking({ tier: 'economy' }), services: [partial], agent: { id: 'agent-1', tier: 'silver' } });
  assert.equal(r.rate, 15);
});

test('a zero rate is a real rate, not a missing one', () => {
  const zero = { ...service, commissionByTier: { economy: [0, 0, 0, 0], business: [], vip: [] } };
  const r = computeBookingCommission({ booking: booking({ tier: 'economy' }), services: [zero], agent: platinum });
  assert.equal(r.rate, 0);
  assert.equal(r.amount, 0);
  assert.equal(r.rateSource, 'service-category');
});
