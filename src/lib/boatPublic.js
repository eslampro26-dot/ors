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
    // English only: Arabic is not one of the site's locales, so nothing here
    // carries an Arabic string onto a public page.
    nameEn: boat.nameEn || String(boat.slug || '').replace(/-/g, ' '),
    summaryEn: boat.summaryEn || '',
    descriptionEn: boat.descriptionEn || '',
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
    titleEn: boat?.nameEn || '',
    desc: boat?.summaryEn || '',
    // The section name, so the checkout opens with the same kicker the boat
    // page carries. A label only: nothing about the charge reads it.
    section: boatSectionLabel(boat?.kind),
  });
  if (nights > 0) params.set('nights', String(nights));
  // A boat sold on its own carries its own bookable days, so the checkout can
  // refuse a closed day without asking the server twice.
  const days = Array.isArray(boat?.availableDays) ? boat.availableDays : [];
  if (days.length) params.set('availDays', days.join(','));
  const dates = Array.isArray(boat?.availableDates) ? boat.availableDates : [];
  if (dates.length) params.set('availDates', dates.join(','));
  if (boat?.stopSale && boat.stopSale.on === true) {
    params.set('stopOn', '1');
    if (boat.stopSale.from) params.set('stopFrom', boat.stopSale.from);
    if (boat.stopSale.to) params.set('stopTo', boat.stopSale.to);
  }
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

export function boatSectionLabel(kind) {
  const labels = BOAT_KIND_LABELS[kind] || BOAT_KIND_LABELS.liveaboard;
  return labels.en;
}
