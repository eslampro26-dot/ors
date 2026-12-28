import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOKING_STATUS,
  normalizeBookingStatus,
  isConfirmedBooking,
  isAwaitingAnswer,
  canTransition,
  statusLogEntry,
  appendStatusLog,
} from '../src/lib/bookingStatus.js';

// Point 4 groundwork: the statuses an on-request booking moves through, and the
// rule that old spellings keep working without any record being rewritten.

test('both spellings of a confirmed booking read the same', () => {
  assert.equal(normalizeBookingStatus('Confirmed'), BOOKING_STATUS.CONFIRMED);
  assert.equal(normalizeBookingStatus('مؤكد'), BOOKING_STATUS.CONFIRMED);
  assert.equal(isConfirmedBooking('مؤكد'), true);
  assert.equal(isConfirmedBooking('Confirmed'), true);
});

test('the old waiting status reads as a request, not as confirmed', () => {
  assert.equal(normalizeBookingStatus('قيد الانتظار'), BOOKING_STATUS.REQUESTED);
  assert.equal(isAwaitingAnswer('قيد الانتظار'), true);
  assert.equal(isConfirmedBooking('قيد الانتظار'), false);
});

test('an empty or unknown status never counts as confirmed', () => {
  assert.equal(normalizeBookingStatus(''), BOOKING_STATUS.REQUESTED);
  assert.equal(normalizeBookingStatus(undefined), BOOKING_STATUS.REQUESTED);
  assert.equal(normalizeBookingStatus('something else'), BOOKING_STATUS.REQUESTED);
  assert.equal(isConfirmedBooking('something else'), false);
});

test('cancelled and completed keep their own identity in either language', () => {
  assert.equal(normalizeBookingStatus('ملغي'), BOOKING_STATUS.CANCELLED);
  assert.equal(normalizeBookingStatus('canceled'), BOOKING_STATUS.CANCELLED);
  assert.equal(normalizeBookingStatus('مكتمل'), BOOKING_STATUS.COMPLETED);
});

test('a request can be accepted, refused or cancelled; a refusal is final', () => {
  assert.equal(canTransition(BOOKING_STATUS.REQUESTED, BOOKING_STATUS.CONFIRMED), true);
  assert.equal(canTransition(BOOKING_STATUS.REQUESTED, BOOKING_STATUS.DECLINED), true);
  assert.equal(canTransition(BOOKING_STATUS.REQUESTED, BOOKING_STATUS.CANCELLED), true);
  assert.equal(canTransition(BOOKING_STATUS.DECLINED, BOOKING_STATUS.CONFIRMED), false);
  assert.equal(canTransition(BOOKING_STATUS.CANCELLED, BOOKING_STATUS.CONFIRMED), false);
  assert.equal(canTransition(BOOKING_STATUS.COMPLETED, BOOKING_STATUS.CANCELLED), false);
});

test('a confirmed booking can only be completed or cancelled', () => {
  assert.equal(canTransition('مؤكد', 'مكتمل'), true);
  assert.equal(canTransition('مؤكد', 'ملغي'), true);
  assert.equal(canTransition('مؤكد', 'قيد الانتظار'), false);
});

test('a status cannot be set to itself', () => {
  assert.equal(canTransition('confirmed', 'مؤكد'), false);
});

test('the log records who moved it, when and why, and never drops history', () => {
  const entry = statusLogEntry({ from: 'قيد الانتظار', to: 'مؤكد', by: 'admin', at: '2026-12-28T10:00:00.000Z', note: 'boat available' });
  assert.equal(entry.from, BOOKING_STATUS.REQUESTED);
  assert.equal(entry.to, BOOKING_STATUS.CONFIRMED);
  assert.equal(entry.by, 'admin');
  assert.equal(entry.note, 'boat available');

  const first = appendStatusLog(undefined, entry);
  const second = appendStatusLog(first, statusLogEntry({ from: 'confirmed', to: 'completed', by: 'admin' }));
  assert.equal(second.length, 2);
  assert.equal(first.length, 1, 'the earlier log must not be mutated');
  assert.equal(second[1].to, BOOKING_STATUS.COMPLETED);
});

test('a note longer than 500 characters is trimmed, not stored whole', () => {
  const entry = statusLogEntry({ from: 'requested', to: 'confirmed', note: 'x'.repeat(900) });
  assert.equal(entry.note.length, 500);
});
