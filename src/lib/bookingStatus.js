// Booking statuses for on-request booking (point 4).
//
// A service either confirms at once or takes the booking as a request that the
// admin answers. Stored bookings carry a mix of spellings from the years before
// this existed — "Confirmed", "مؤكد", "قيد الانتظار", "ملغي" — so every read goes
// through normalizeBookingStatus() and nothing rewrites old records.
//
// Pure module: no imports, so the rules can be tested on their own.

export const BOOKING_STATUS = {
  REQUESTED: 'requested', // waiting for the admin to answer an on-request booking
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  DECLINED: 'declined', // the admin refused the request
  CANCELLED: 'cancelled', // the customer or the admin cancelled
  PENDING_PAYMENT: 'pending_payment', // confirmed or requested, money not in yet
};

export const ALL_STATUSES = Object.values(BOOKING_STATUS);

const ALIASES = {
  requested: BOOKING_STATUS.REQUESTED,
  request: BOOKING_STATUS.REQUESTED,
  'on-request': BOOKING_STATUS.REQUESTED,
  'on request': BOOKING_STATUS.REQUESTED,
  'قيد الانتظار': BOOKING_STATUS.REQUESTED,
  'بانتظار التوافر': BOOKING_STATUS.REQUESTED,
  pending: BOOKING_STATUS.REQUESTED,

  confirmed: BOOKING_STATUS.CONFIRMED,
  'مؤكد': BOOKING_STATUS.CONFIRMED,
  'مؤكّد': BOOKING_STATUS.CONFIRMED,

  completed: BOOKING_STATUS.COMPLETED,
  'مكتمل': BOOKING_STATUS.COMPLETED,
  'منتهي': BOOKING_STATUS.COMPLETED,

  declined: BOOKING_STATUS.DECLINED,
  refused: BOOKING_STATUS.DECLINED,
  'مرفوض': BOOKING_STATUS.DECLINED,
  'غير متوفر': BOOKING_STATUS.DECLINED,

  cancelled: BOOKING_STATUS.CANCELLED,
  canceled: BOOKING_STATUS.CANCELLED,
  'ملغي': BOOKING_STATUS.CANCELLED,
  'ملغى': BOOKING_STATUS.CANCELLED,

  'pending_payment': BOOKING_STATUS.PENDING_PAYMENT,
  'بانتظار الدفع': BOOKING_STATUS.PENDING_PAYMENT,
};

/** The canonical status of a stored booking, whatever it was written as. */
export function normalizeBookingStatus(raw) {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return BOOKING_STATUS.REQUESTED;
  return ALIASES[key] || ALIASES[String(raw || '').trim()] || BOOKING_STATUS.REQUESTED;
}

/** True when the status means the booking is confirmed to the customer. */
export function isConfirmedBooking(status) {
  return normalizeBookingStatus(status) === BOOKING_STATUS.CONFIRMED;
}

/** True while the admin still has to answer. */
export function isAwaitingAnswer(status) {
  return normalizeBookingStatus(status) === BOOKING_STATUS.REQUESTED;
}

// Which move is allowed from which status. A request can be accepted or
// refused; a confirmed booking can be completed or cancelled; a refused or
// cancelled booking is final (a re-request is a new booking, not a status).
const TRANSITIONS = {
  [BOOKING_STATUS.REQUESTED]: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.PENDING_PAYMENT, BOOKING_STATUS.DECLINED, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.PENDING_PAYMENT]: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.CONFIRMED]: [BOOKING_STATUS.COMPLETED, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.COMPLETED]: [],
  [BOOKING_STATUS.DECLINED]: [],
  [BOOKING_STATUS.CANCELLED]: [],
};

export function canTransition(from, to) {
  const a = normalizeBookingStatus(from);
  const b = normalizeBookingStatus(to);
  if (a === b) return false;
  return (TRANSITIONS[a] || []).includes(b);
}

/**
 * One line of the status log. The log is append-only: every change records who
 * moved it, when, and why, so the admin can answer "who cancelled this".
 */
export function statusLogEntry({ from, to, by, at, note = '' } = {}) {
  return {
    from: normalizeBookingStatus(from),
    to: normalizeBookingStatus(to),
    by: String(by || 'admin'),
    at: String(at || new Date().toISOString()),
    note: String(note || '').slice(0, 500),
  };
}

/** The log with one entry appended (never mutating the stored array). */
export function appendStatusLog(log, entry) {
  const list = Array.isArray(log) ? log : [];
  return [...list, entry];
}
