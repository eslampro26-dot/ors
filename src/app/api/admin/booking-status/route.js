import { NextResponse } from 'next/server';
import { isAdminRequest } from '@/lib/auth';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { getBookings } from '@/lib/db.admin';
import {
  BOOKING_STATUS,
  canTransition,
  normalizeBookingStatus,
  statusLogEntry,
} from '@/lib/bookingStatus';
import { refundXPayPayment, capturedEgpOf } from '@/lib/xpayRefund';
import { acceptOutcome, acceptanceFields, paysAfterAccept, payLinkFor } from '@/lib/payAfterAccept';

export const dynamic = 'force-dynamic';

// Admin answers for an on-request booking, the status moves that follow, and the
// refund he approves himself.
//
// Nothing is refunded automatically. Declining a paid request only raises a
// «مطلوب استرداد» line with the amount, the method and the customer; the refund
// call happens when he presses confirm, and it is recorded with who approved it
// and what the gateway answered. A failed refund keeps the line and never
// retries on its own.

const ACTION_TARGET = {
  accept: BOOKING_STATUS.CONFIRMED,
  decline: BOOKING_STATUS.DECLINED,
  complete: BOOKING_STATUS.COMPLETED,
  cancel: BOOKING_STATUS.CANCELLED,
};

// What the panel stores, in the vocabulary the bookings table already reads.
const STORED_LABEL = {
  [BOOKING_STATUS.CONFIRMED]: 'مؤكد',
  [BOOKING_STATUS.DECLINED]: 'مرفوض (غير متوفر)',
  [BOOKING_STATUS.COMPLETED]: 'مكتمل',
  [BOOKING_STATUS.CANCELLED]: 'ملغي',
};

// Payment methods that actually captured money through a gateway. Everything
// else (cash, pay later, bank transfer, PayPal, and the simulated card flow)
// has nothing for a gateway to reverse.
const GATEWAY_PAYMENTS = ['xpay'];

function findBooking(bookings, id) {
  const key = String(id);
  return (bookings || []).find((b) => String(b.id) === key || String(b.txId) === key) || null;
}

async function bookingRefFor(db, booking) {
  const direct = db.collection('bookings').doc(String(booking._docId || booking.id));
  const snap = await direct.get();
  if (snap.exists) return direct;
  const q = await db.collection('bookings').where('id', '==', String(booking.id)).limit(1).get();
  return q.empty ? null : q.docs[0].ref;
}

export async function POST(request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
  }

  const id = String(body?.id || '').trim();
  const action = String(body?.action || '').trim();
  const note = String(body?.note || '').slice(0, 500);
  const approvedBy = String(body?.approvedBy || 'admin').slice(0, 80);
  if (!id || !action) {
    return NextResponse.json({ success: false, error: 'Unknown booking or action' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not configured' }, { status: 500 });
  }

  const bookings = await getBookings().catch(() => []);
  const booking = findBooking(bookings, id);
  if (!booking) {
    return NextResponse.json({ success: false, error: 'Booking not found' }, { status: 404 });
  }
  const ref = await bookingRefFor(db, booking);
  if (!ref) {
    return NextResponse.json({ success: false, error: 'Booking document not found' }, { status: 404 });
  }

  const now = new Date().toISOString();
  const log = Array.isArray(booking.statusLog) ? booking.statusLog : [];

  // ── The refund he approves ────────────────────────────────────────────────
  if (action === 'approve-refund') {
    if (booking.refundStatus === 'refunded' || booking.refundStatus === 'refunded-manual') {
      return NextResponse.json({ success: false, error: 'This booking is already refunded' }, { status: 409 });
    }
    const paymentType = String(booking.paymentType || '').toLowerCase();
    const captured = capturedEgpOf(booking);
    const entry = statusLogEntry({
      from: normalizeBookingStatus(booking.status),
      to: normalizeBookingStatus(booking.status),
      by: approvedBy,
      at: now,
      note: note || 'Refund approved by admin',
    });
    entry.kind = 'refund';

    if (!GATEWAY_PAYMENTS.includes(paymentType)) {
      return NextResponse.json(
        { success: false, error: 'This booking was not paid through a gateway; record it as a manual refund instead' },
        { status: 400 }
      );
    }

    const result = await refundXPayPayment({
      paymentIntentId: booking.xpayPaymentIntentId,
      amountEgp: captured,
      reason: 'requested_by_customer',
    });

    const update = {
      refundApprovedBy: approvedBy,
      refundApprovedAt: now,
      refundAmountEgp: captured,
      refundGateway: paymentType,
    };
    if (result.ok) {
      update.refundStatus = 'refunded';
      update.refundId = result.refundId || '';
      update.refundGatewayStatus = result.status || 'pending';
      update.refundedAt = now;
      update.refundFailedReason = null;
      entry.refund = { ok: true, gateway: paymentType, refundId: result.refundId || '', status: result.status || 'pending', amountEgp: captured };
    } else {
      update.refundStatus = 'failed';
      update.refundFailedReason = result.error || 'The refund failed';
      update.refundFailedAt = now;
      entry.refund = { ok: false, gateway: paymentType, error: result.error || 'failed', amountEgp: captured };
    }
    update.statusLog = [...log, entry];
    await ref.set(update, { merge: true });
    return NextResponse.json({
      success: result.ok,
      refund: result,
      refundStatus: update.refundStatus,
      needsAttention: !result.ok,
      note: result.ok ? '' : 'استرداد فشل — يحتاج تدخل',
    });
  }

  // ── A refund he did himself (cash, bank transfer, PayPal, Dafah) ──────────
  if (action === 'mark-manual-refund') {
    if (booking.refundStatus === 'refunded') {
      return NextResponse.json({ success: false, error: 'This booking is already refunded' }, { status: 409 });
    }
    const entry = statusLogEntry({
      from: normalizeBookingStatus(booking.status),
      to: normalizeBookingStatus(booking.status),
      by: approvedBy,
      at: now,
      note: note || 'Refunded outside the site',
    });
    entry.kind = 'refund';
    entry.refund = { ok: true, manual: true, amountEgp: capturedEgpOf(booking) };
    await ref.set(
      {
        refundStatus: 'refunded-manual',
        refundApprovedBy: approvedBy,
        refundApprovedAt: now,
        refundedAt: now,
        refundAmountEgp: capturedEgpOf(booking),
        statusLog: [...log, entry],
      },
      { merge: true }
    );
    return NextResponse.json({ success: true, refundStatus: 'refunded-manual' });
  }

  // ── Ask the customer for a change, keeping the request open ───────────────
  if (action === 'ask-change') {
    if (normalizeBookingStatus(booking.status) !== BOOKING_STATUS.REQUESTED) {
      return NextResponse.json({ success: false, error: 'Only a request can be sent back for a change' }, { status: 409 });
    }
    const entry = statusLogEntry({
      from: BOOKING_STATUS.REQUESTED,
      to: BOOKING_STATUS.REQUESTED,
      by: approvedBy,
      at: now,
      note: note || 'Change requested from the customer',
    });
    entry.kind = 'change-request';
    await ref.set({ statusLog: [...log, entry], changeRequestedAt: now, changeNote: note }, { merge: true });
    const { sendRequestAnswerNotice } = await import('@/lib/serverEmail');
    sendRequestAnswerNotice({ ...booking, changeNote: note }, 'change').catch(() => {});
    return NextResponse.json({ success: true });
  }

  // ── Status moves ─────────────────────────────────────────────────────────
  let target = ACTION_TARGET[action];
  if (!target) {
    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  }
  // A request that pays after the answer is not confirmed by accepting it: it
  // waits for the money, with the amount frozen at this moment.
  if (target === BOOKING_STATUS.CONFIRMED && paysAfterAccept(booking)) {
    target = acceptOutcome(booking);
  }

  const from = normalizeBookingStatus(booking.status);
  if (!canTransition(from, target)) {
    return NextResponse.json(
      { success: false, error: `A booking that is ${from} cannot be moved to ${target}` },
      { status: 409 }
    );
  }

  const update = {
    status: STORED_LABEL[target] || 'بانتظار الدفع',
    statusCode: target,
    statusUpdatedAt: now,
  };
  if (target === 'pending_payment') {
    Object.assign(update, acceptanceFields(booking, now));
  }

  // Declining a paid request raises the refund line and nothing else. No call
  // leaves the server until he approves it.
  if (target === BOOKING_STATUS.DECLINED) {
    const paymentType = String(booking.paymentType || '').toLowerCase();
    const captured = capturedEgpOf(booking);
    if (GATEWAY_PAYMENTS.includes(paymentType) && captured > 0) {
      update.refundStatus = 'pending-approval';
      update.refundRequestedAt = now;
      update.refundAmountEgp = captured;
      update.refundGateway = paymentType;
      update.refundCustomer = String(booking.customer || booking.customerName || '');
      update.refundPaymentType = paymentType;
      update.refundCustomerEmail = String(booking.email || '');
      update.refundCustomerPhone = String(booking.phone || booking.whatsapp || '');
    } else {
      update.refundStatus = 'manual-required';
      update.refundAmountEgp = captured;
      update.refundPaymentType = paymentType || 'unknown';
      update.refundNote = paymentType === 'xpay'
        ? 'xPay payment without a stored payment reference'
        : `Nothing captured by a gateway (${paymentType || 'unknown'})`;
    }
  }

  // Tell the customer the answer, once. Never blocks the status change. A
  // pay-after booking gets a link that pays that booking, and only once.
  if (target === BOOKING_STATUS.CONFIRMED || target === BOOKING_STATUS.DECLINED || target === 'pending_payment') {
    const { sendRequestAnswerNotice } = await import('@/lib/serverEmail');
    const siteUrl = process.env.SITE_URL || 'https://www.orluxus.com';
    const link = target === 'pending_payment' ? payLinkFor(booking, siteUrl) : '';
    const amount = target === 'pending_payment' ? acceptanceFields(booking, now) : null;
    sendRequestAnswerNotice({ ...booking, payLink: link, payAmountEgp: amount?.egp || 0 }, target).catch(() => {});
  }

  const entry = statusLogEntry({ from, to: target, by: approvedBy, at: now, note });
  if (update.refundStatus) {
    entry.refund = { ok: true, pending: update.refundStatus, amountEgp: update.refundAmountEgp || 0 };
  }
  update.statusLog = [...log, entry];
  await ref.set(update, { merge: true });

  return NextResponse.json({
    success: true,
    id,
    from,
    to: target,
    refundStatus: update.refundStatus || null,
  });
}
