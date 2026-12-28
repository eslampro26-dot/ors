// What the public site shows of a boat, and how a boat is linked.
//
// A boat record holds admin fields and operator notes; the public page shows
// only what a guest needs, so the shape is written out here instead of spreading
// the whole document.

import { BOAT_KINDS, BOAT_KIND_LABELS } from './boats.js';
import { slugifyTitle } from './trip-url.js';

export const BOAT_SECTION_PATHS = {
  liveaboard: '/boats/liveaboard',
  'nile-cruise': '/boats/nile-cruise',
};

export function isBoatKind(kind) {
  return BOAT_KINDS.includes(String(kind));
}

/** The public view of one boat. Never carries admin-only fields. */
export function publicBoat(boat = {}) {
  return {
    id: String(boat.id || ''),
    kind: isBoatKind(boat.kind) ? String(boat.kind) : 'liveaboard',
    slug: String(boat.slug || ''),
    nameEn: boat.nameEn || boat.nameAr || '',
    nameAr: boat.nameAr || boat.nameEn || '',
    summaryEn: boat.summaryEn || '',
    summaryAr: boat.summaryAr || '',
    descriptionEn: boat.descriptionEn || '',
    descriptionAr: boat.descriptionAr || '',
    lengthM: Number(boat.lengthM) || 0,
    cabins: Number(boat.cabins) || 0,
    guests: Number(boat.guests) || 0,
    crew: Number(boat.crew) || 0,
    builtYear: Number(boat.builtYear) || 0,
    amenities: Array.isArray(boat.amenities) ? boat.amenities : [],
    itinerary: Array.isArray(boat.itinerary) ? boat.itinerary : [],
    diveSites: Array.isArray(boat.diveSites) ? boat.diveSites : [],
    stops: Array.isArray(boat.stops) ? boat.stops : [],
    routes: Array.isArray(boat.routes) ? boat.routes : [],
    ports: Array.isArray(boat.ports) ? boat.ports : [],
    images: Array.isArray(boat.images) ? boat.images : [],
    coverImage: boat.coverImage || '',
    priceMode: boat.priceMode === 'per-person-per-night' ? 'per-person-per-night' : 'per-person-per-trip',
    pricePerPerson: Number(boat.pricePerPerson) || 0,
    childPrice: Number(boat.childPrice) || 0,
    infantPrice: Number(boat.infantPrice) || 0,
  };
}

export function boatPath(boat) {
  const kind = isBoatKind(boat?.kind) ? String(boat.kind) : 'liveaboard';
  return `/boats/${kind}/${boat?.slug || ''}`;
}

/** The boat's own booking link: a boat can be sold without a package. */
export function boatCheckoutPath(boat, { nights = 0 } = {}) {
  const params = new URLSearchParams({
    type: 'boat',
    itemId: String(boat?.id || ''),
    category: 'boats',
    titleEn: boat?.nameEn || boat?.nameAr || '',
    titleAr: boat?.nameAr || boat?.nameEn || '',
    desc: boat?.summaryEn || boat?.summaryAr || '',
  });
  if (nights > 0) params.set('nights', String(nights));
  return `/checkout?${params.toString()}`;
}

/** A package that sails on a boat, as a link the boat page can offer. */
export function departurePath(pkg) {
  const base = slugifyTitle(pkg?.titleEn || pkg?.title || 'package');
  const id = String(pkg?.id || pkg?.firestoreDocId || '');
  const suffix = id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toLowerCase();
  const slug = suffix ? `${base}-${suffix}` : base;
  return `/packages/${pkg?.pkgId || pkg?.category || ''}/${slug}`;
}

export function boatSectionLabel(kind, lang = 'en') {
  const labels = BOAT_KIND_LABELS[kind] || BOAT_KIND_LABELS.liveaboard;
  return lang === 'ar' ? labels.ar : labels.en;
}
