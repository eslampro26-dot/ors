// One place that turns a trip into a URL, so cards, the sitemap and the trip
// page itself can never disagree.
//
// A trip document has no slug of its own: its `slug` field is the city slug.
// The readable part comes from the English title, and a short suffix from the
// trip id keeps two trips with the same title apart.

export function slugifyTitle(title) {
  return String(title || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function tripSlug(trip) {
  const base = slugifyTitle(trip?.titleEn || trip?.title || 'trip');
  const id = String(trip?.id || trip?.firestoreDocId || '');
  const suffix = id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toLowerCase();
  return suffix ? `${base}-${suffix}` : base;
}

export function tripPath(trip) {
  const city = String(trip?.slug || trip?.citySlug || '');
  const category = String(trip?.category || trip?.catId || '');
  return `/city/${city}/${category}/${tripSlug(trip)}`;
}

export function findTripBySlug(trips, slug) {
  const target = String(slug || '').toLowerCase();
  return (trips || []).find((t) => !t?.deleted && tripSlug(t) === target) || null;
}

export function isLiveTrip(trip) {
  return Boolean(trip) && trip.deleted !== true;
}

// What a trip URL should answer. A catalogue read that failed cannot prove the
// trip is gone, so it must never be reported as permanently missing: the page
// says it is temporarily unavailable instead of answering 404 for something that
// exists. Only a live read that does not contain the trip is a real 404.
export function tripPageOutcome({ trip, stale = false } = {}) {
  if (trip && trip.deleted !== true) return 'ok';
  if (stale) return 'unavailable';
  return 'missing';
}
