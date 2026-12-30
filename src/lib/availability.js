// Which days a service may be booked on.
//
// The operator sets this when creating the service: weekdays, an explicit list of
// dates for a dated departure, or a stop-sale window. A record with none of them
// is bookable every day, exactly as before, so nothing becomes unbookable by
// accident.
//
// Pure module: no imports, so the rule can be tested on its own.

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

const asDay = (value) => {
  const text = String(value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
};

/** Today as YYYY-MM-DD, in the same plain form the operator picks dates in. */
export function todayString(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * The availability a record actually carries, with the defaults applied.
 *
 * days: 0 = Sunday ... 6 = Saturday, matching the admin checkboxes and Date#getDay.
 * dates: explicit dates, which win over the weekdays when present.
 * stopSale: a switch, with an optional window. A switch with no window stops
 * everything from that moment on.
 */
export function normalizeAvailability(record = {}) {
  const rawDays = Array.isArray(record.availableDays) ? record.availableDays : [];
  // The admin writes the week as 1 = Monday ... 7 = Sunday, and Date#getDay
  // reads Sunday as 0. A stored 7 is Sunday, so it is folded to 0 here instead
  // of being dropped: a service marked every day was losing Sunday, and a
  // Sunday-only service had no open day at all.
  const days = [...new Set(rawDays.map(Number).map((d) => (d === 7 ? 0 : d)).filter((d) => WEEKDAYS.includes(d)))].sort((a, b) => a - b);

  const dates = (Array.isArray(record.availableDates) ? record.availableDates : [])
    .map(asDay)
    .filter(Boolean)
    .sort();

  const sale = record.stopSale && typeof record.stopSale === 'object' ? record.stopSale : {};
  const stopSale = {
    on: sale.on === true,
    from: asDay(sale.from),
    to: asDay(sale.to),
  };

  return { days, dates, stopSale };
}

/** Whether the record carries any restriction at all. */
export function hasAvailabilityRules(record = {}) {
  const { days, dates, stopSale } = normalizeAvailability(record);
  return days.length > 0 || dates.length > 0 || stopSale.on;
}

/**
 * May this record be booked on this date?
 *
 * Returns { ok, code, reason }. The reason is a plain sentence the checkout and
 * the API can show as they are.
 */
export function checkBookableDate(record = {}, date, { today = todayString() } = {}) {
  const wanted = asDay(date);
  if (!wanted) {
    return { ok: false, code: 'date-missing', reason: 'Choose the date of your booking.' };
  }
  if (wanted < today) {
    return { ok: false, code: 'date-past', reason: 'That date has already passed. Choose a coming date.' };
  }

  const { days, dates, stopSale } = normalizeAvailability(record);

  if (stopSale.on) {
    const withinWindow =
      (!stopSale.from && !stopSale.to) ||
      ((!stopSale.from || wanted >= stopSale.from) && (!stopSale.to || wanted <= stopSale.to));
    if (withinWindow) {
      return { ok: false, code: 'stop-sale', reason: 'This service is not open for sale on that date.' };
    }
  }

  // An explicit list of dates means those departures only; it is not a set of
  // extras on top of the weekdays, because a dated departure is a single sailing.
  if (dates.length > 0) {
    if (!dates.includes(wanted)) {
      return { ok: false, code: 'date-not-listed', reason: 'This service does not run on that date. Choose one of the listed dates.' };
    }
    return { ok: true };
  }

  if (days.length > 0) {
    const weekday = new Date(`${wanted}T12:00:00Z`).getUTCDay();
    if (!days.includes(weekday)) {
      return { ok: false, code: 'weekday-closed', reason: 'This service does not run on that weekday. Choose another day.' };
    }
  }

  return { ok: true };
}

/** The weekday of a YYYY-MM-DD date, 0 = Sunday, for the checkout to grey out days. */
export function weekdayOf(date) {
  const day = asDay(date);
  if (!day) return null;
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

/** A short line the service page can pass along: which days are open. */
export function availabilitySummary(record = {}) {
  const { days, dates, stopSale } = normalizeAvailability(record);
  if (stopSale.on) return 'Closed for sale';
  if (dates.length > 0) return `Only on ${dates.join(', ')}`;
  if (days.length === 0 || days.length === 7) return 'Every day';
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days.map((d) => names[d]).join(', ');
}
