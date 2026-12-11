// Server-side cache for admin LIST reads.
//
// Why: every admin screen loaded whole collections from Firestore, uncached.
// The dashboard, the bookings page, reports and promo codes each read the full
// collection on every open, and that is what exhausted the daily quota on
// 11 December 2026.
//
// Rules:
//   - Lists only, never a single record used for a decision.
//   - A short window (30s) so an admin who opens the same screen twice in a row
//     does not pay for the read twice, while a change made elsewhere still
//     shows up almost immediately.
//   - Every write route invalidates the matching tag, so the admin's own
//     actions appear at once.
//   - Never cache agent records: they carry credentials and a shared cache is
//     the wrong place for them.

import { unstable_cache } from 'next/cache';
import { getBookings, getPromoCodes, getReviews } from './db.admin';

export const ADMIN_TAGS = {
  bookings: 'admin:bookings',
  promos: 'admin:promos',
  reviews: 'admin:reviews',
};

const ADMIN_REVALIDATE_SECONDS = 30;

export const getBookingsCached = unstable_cache(
  async () => getBookings(),
  ['admin:bookings:list'],
  { tags: [ADMIN_TAGS.bookings], revalidate: ADMIN_REVALIDATE_SECONDS }
);

export const getPromoCodesCached = unstable_cache(
  async () => getPromoCodes(),
  ['admin:promos:list'],
  { tags: [ADMIN_TAGS.promos], revalidate: ADMIN_REVALIDATE_SECONDS }
);

export const getReviewsCached = unstable_cache(
  async () => getReviews(),
  ['admin:reviews:list'],
  { tags: [ADMIN_TAGS.reviews], revalidate: ADMIN_REVALIDATE_SECONDS }
);
