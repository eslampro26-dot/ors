import test from 'node:test';
import assert from 'node:assert/strict';
import { refundRouteFor, capturedEgpOf } from '../src/lib/refundRules.js';

// A refund call only ever goes to a gateway that actually captured the money,
// and only with the reference that reverses it. Everything else is his manual
// line in the panel.

test('a paid xPay booking with its reference takes the gateway path', () => {
  assert.equal(refundRouteFor({ paymentType: 'xpay', xpayPaymentIntentId: 'pi_123', final_egp_amount: 1200 }), 'gateway');
});

test('cash, bank transfer, PayPal and the simulated card flow are manual', () => {
  for (const paymentType of ['cash', 'bank_transfer', 'paypal', 'google_pay', 'card', 'dafah']) {
    assert.equal(refundRouteFor({ paymentType, final_egp_amount: 500 }), 'manual', paymentType);
  }
});

test('an xPay booking without the payment reference is manual, not a broken call', () => {
  assert.equal(refundRouteFor({ paymentType: 'xpay', final_egp_amount: 500 }), 'manual');
});

test('a booking with no captured amount is manual even if it says xpay', () => {
  assert.equal(refundRouteFor({ paymentType: 'xpay', xpayPaymentIntentId: 'pi_1', final_egp_amount: 0 }), 'manual');
});

test('the captured amount reads the stored EGP settlement', () => {
  assert.equal(capturedEgpOf({ final_egp_amount: 1200 }), 1200);
  assert.equal(capturedEgpOf({ finalEgpAmount: '900' }), 900);
  assert.equal(capturedEgpOf({}), 0);
});
