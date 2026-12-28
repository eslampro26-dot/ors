import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptOutcome,
  paysAfterAccept,
  frozenAmountOf,
  acceptanceFields,
  canPayBooking,
  payLinkFor,
  waitingHours,
} from '../src/lib/payAfterAccept.js';

// Paying after the answer: never before, never a moving amount, never twice.

test('a pay-after request waits for payment; everything else confirms', () => {
  assert.equal(paysAfterAccept({ collectPayment: 'after' }), true);
  assert.equal(acceptOutcome({ collectPayment: 'after' }), 'pending_payment');
  assert.equal(acceptOutcome({ collectPayment: 'before' }), 'confirmed');
  assert.equal(acceptOutcome({}), 'confirmed');
});

test('accepting freezes the amount that was quoted', () => {
  const fields = acceptanceFields({ finalAmount: 250.456, final_egp_amount: 13500 }, '2026-12-28T12:00:00.000Z');
  assert.equal(fields.frozenTotalEur, 250.46);
  assert.equal(fields.frozenEgp, 13500);
  assert.equal(fields.acceptedAt, '2026-12-28T12:00:00.000Z');
});

test('a frozen amount wins over a later price edit', () => {
  const amount = frozenAmountOf({ finalAmount: 999, frozenTotalEur: 250, final_egp_amount: 1, frozenEgp: 13500 });
  assert.equal(amount.eur, 250);
  assert.equal(amount.egp, 13500);
});

test('a booking that is settled cannot be paid again', () => {
  for (const statusCode of ['confirmed', 'completed', 'cancelled', 'declined']) {
    assert.equal(canPayBooking({ statusCode }).ok, false, statusCode);
  }
  assert.equal(canPayBooking({ statusCode: 'pending_payment', paymentStatus: 'paid' }).ok, false);
});

test('an awaiting-payment booking can be paid', () => {
  assert.equal(canPayBooking({ statusCode: 'pending_payment' }).ok, true);
});

test('the link carries the booking reference and nothing else', () => {
  assert.equal(payLinkFor({ txId: 'BK-1' }), 'https://www.orluxus.com/booking-confirmation?ref=BK-1&pay=1');
  assert.equal(payLinkFor({ id: 'BK-2' }, 'https://www.orluxus.com/'), 'https://www.orluxus.com/booking-confirmation?ref=BK-2&pay=1');
});

test('an unpaid booking reports how long it has waited and is never auto-cancelled', () => {
  const now = Date.parse('2026-12-29T12:00:00.000Z');
  assert.equal(waitingHours({ acceptedAt: '2026-12-28T12:00:00.000Z' }, now), 24);
  assert.equal(waitingHours({}, now), null);
  // no status change is produced anywhere in this module
  assert.equal(acceptOutcome({ collectPayment: 'after' }), 'pending_payment');
});
