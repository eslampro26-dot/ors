// Boats: the liveaboard fleet and the Nile cruise ships.
//
// A boat is its own record — not a package — so the operator can describe a
// vessel once (cabins, crew, itinerary, dive sites or stops, photos) and then
// sell several departures from it. The two sections are the same model with a
// different `kind`, so one admin screen controls both.
//
// Pure module: no imports, so the rules can be tested on their own.

export const BOAT_KINDS = ['liveaboard', 'nile-cruise'];

export const BOAT_KIND_LABELS = {
  liveaboard: { en: 'Diving Liveaboard', ar: 'سفاري غوص (لايف أبورد)' },
  'nile-cruise': { en: 'Nile Cruise', ar: 'كروز النيل' },
};

// The fields a boat can carry, with the shape each one is stored in.
export const BOAT_FIELDS = {
  nameEn: 'string',
  nameAr: 'string',
  slug: 'string',
  kind: 'kind',
  summaryEn: 'string',
  summaryAr: 'string',
  descriptionEn: 'string',
  descriptionAr: 'string',
  lengthM: 'number',
  cabins: 'number',
  guests: 'number',
  crew: 'number',
  builtYear: 'number',
  speedKnots: 'number',
  amenities: 'list',
  itinerary: 'list', // [{ day, titleEn, titleAr, textEn, textAr }]
  diveSites: 'list', // liveaboard only
  stops: 'list', // nile cruise only: Luxor, Esna, Edfu, Kom Ombo, Aswan...
  routes: 'list', // [{ nameEn, nameAr, nights, fromPort }]
  ports: 'list',
  images: 'list',
  coverImage: 'string',
  priceMode: 'price-mode',
  pricePerPerson: 'number',
  childPrice: 'number',
  infantPrice: 'number',
  active: 'boolean',
};

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

const str = (v) => (v === undefined || v === null ? '' : String(v).trim());

export function slugify(value) {
  return str(value)
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function cleanList(list) {
  return (Array.isArray(list) ? list : [])
    .map((item) => (typeof item === 'string' ? item.trim() : item))
    .filter((item) => (typeof item === 'string' ? item.length > 0 : item && typeof item === 'object'));
}

function cleanItinerary(list) {
  return (Array.isArray(list) ? list : [])
    .map((row, index) => ({
      day: num(row?.day) || index + 1,
      titleEn: str(row?.titleEn),
      titleAr: str(row?.titleAr),
      textEn: str(row?.textEn),
      textAr: str(row?.textAr),
    }))
    .filter((row) => row.titleEn || row.titleAr || row.textEn || row.textAr)
    .sort((a, b) => a.day - b.day);
}

function cleanRoutes(list) {
  return (Array.isArray(list) ? list : [])
    .map((row) => ({
      nameEn: str(row?.nameEn),
      nameAr: str(row?.nameAr),
      nights: num(row?.nights),
      fromPort: str(row?.fromPort),
    }))
    .filter((row) => row.nameEn || row.nameAr);
}

/**
 * A boat as it is stored. Never throws: a bad field becomes its empty value so
 * one broken record cannot take the section down.
 */
export function normalizeBoat(input = {}) {
  const kind = BOAT_KINDS.includes(String(input.kind)) ? String(input.kind) : 'liveaboard';
  const nameEn = str(input.nameEn) || str(input.nameAr);
  const nameAr = str(input.nameAr) || str(input.nameEn);
  const slug = slugify(input.slug || nameEn || nameAr);
  return {
    kind,
    nameEn,
    nameAr,
    slug,
    summaryEn: str(input.summaryEn),
    summaryAr: str(input.summaryAr),
    descriptionEn: str(input.descriptionEn),
    descriptionAr: str(input.descriptionAr),
    lengthM: num(input.lengthM),
    cabins: num(input.cabins),
    guests: num(input.guests),
    crew: num(input.crew),
    builtYear: num(input.builtYear),
    speedKnots: num(input.speedKnots),
    amenities: cleanList(input.amenities),
    itinerary: cleanItinerary(input.itinerary),
    diveSites: kind === 'liveaboard' ? cleanList(input.diveSites) : [],
    stops: kind === 'nile-cruise' ? cleanList(input.stops) : [],
    routes: cleanRoutes(input.routes),
    ports: cleanList(input.ports),
    images: cleanList(input.images),
    coverImage: str(input.coverImage),
    // The boat carries its own price: a departure linked to it takes this price,
    // and a departure with no boat keeps its own price as today.
    priceMode: PRICE_MODES.includes(String(input.priceMode)) ? String(input.priceMode) : 'per-person-per-trip',
    pricePerPerson: num(input.pricePerPerson),
    childPrice: num(input.childPrice),
    infantPrice: num(input.infantPrice),
    active: input.active !== false,
  };
}

export const PRICE_MODES = ['per-person-per-trip', 'per-person-per-night'];

/**
 * What a party pays on a boat.
 *
 * per-person-per-trip: price x travellers, once.
 * per-person-per-night: price x travellers x nights.
 * Children and infants use the boat's own prices, and a zero means free.
 */
export function boatPriceFor({ boat, travelers = 0, children = 0, infants = 0, nights = 1 } = {}) {
  const b = boat || {};
  const price = num(b.pricePerPerson);
  const adults = num(travelers);
  if (!(price > 0)) return { ok: false, reason: 'boat-price-missing' };
  if (!(adults > 0)) return { ok: false, reason: 'no-travellers' };
  const stay = b.priceMode === 'per-person-per-night' ? Math.max(1, num(nights) || 1) : 1;
  const adultsTotal = Math.round(price * adults * stay * 100) / 100;
  const childrenTotal = Math.round(num(b.childPrice) * num(children) * stay * 100) / 100;
  const infantsTotal = Math.round(num(b.infantPrice) * num(infants) * stay * 100) / 100;
  return {
    ok: true,
    perPerson: price,
    nights: stay,
    adultsTotal,
    childrenTotal,
    infantsTotal,
    total: Math.round((adultsTotal + childrenTotal + infantsTotal) * 100) / 100,
  };
}

/** What a boat must have before it can be saved. */
export function validateBoat(input = {}) {
  const boat = normalizeBoat(input);
  const errors = [];
  if (!boat.nameEn && !boat.nameAr) errors.push('A boat needs a name, in English or Arabic');
  if (!boat.slug) errors.push('A boat needs a name that can become a link');
  if (!BOAT_KINDS.includes(boat.kind)) errors.push('Choose the section: liveaboard or Nile cruise');
  if (boat.guests > 0 && boat.cabins > 0 && boat.guests < boat.cabins) {
    errors.push('A boat cannot carry fewer guests than it has cabins');
  }
  return { ok: errors.length === 0, errors, boat };
}

/** Two boats in the same section cannot share a link. */
export function slugTaken(boats, slug, exceptId = null) {
  const target = slugify(slug);
  if (!target) return false;
  return (Array.isArray(boats) ? boats : []).some(
    (b) => slugify(b?.slug) === target && String(b?.id || '') !== String(exceptId || '')
  );
}

/** The boats of one section, active first, then by name. */
export function boatsOfKind(boats, kind) {
  return (Array.isArray(boats) ? boats : [])
    .filter((b) => String(b?.kind) === String(kind))
    .sort((a, b) => {
      if (Boolean(b?.active) !== Boolean(a?.active)) return b?.active ? 1 : -1;
      return String(a?.nameEn || a?.nameAr || '').localeCompare(String(b?.nameEn || b?.nameAr || ''));
    });
}

/**
 * Everything that points at a boat.
 *
 * A departure or a package that sells this boat carries its id in `boatId`. Those
 * records are the reason a boat cannot simply be deleted: deleting the vessel
 * would leave the trips that sail on it without the thing they sell. Hiding the
 * boat takes it off the site and keeps every trip intact.
 *
 * Returns one row per referring record, with enough to name it and link to it.
 */
export function boatReferences(boatId, { packages = [], trips = [] } = {}) {
  const target = String(boatId || '');
  if (!target) return [];
  const refs = [];
  const push = (record, type) => {
    if (String(record?.boatId || '') !== target) return;
    const id = record?.id || record?.docId || '';
    const title =
      record?.titleEn || record?.title || record?.nameEn || record?.name || record?.titleAr || record?.nameAr || String(id);
    refs.push({
      type,
      id: String(id),
      title: String(title),
      pkgId: String(record?.pkgId || record?.category || ''),
      href: `/orluxus-management/services?edit=${encodeURIComponent(String(record?.pkgId || record?.category || ''))}&id=${encodeURIComponent(String(id))}`,
    });
  };
  for (const pkg of Array.isArray(packages) ? packages : []) push(pkg, 'package');
  for (const trip of Array.isArray(trips) ? trips : []) push(trip, 'trip');
  return refs;
}

/** Whether a boat may be deleted: only when nothing points at it. */
export function canDeleteBoat(boatId, records = {}) {
  const references = boatReferences(boatId, records);
  return { ok: references.length === 0, references };
}

/** Counts for the two sections, so the panel can show them side by side. */
export function boatCounts(boats) {
  const counts = { liveaboard: { total: 0, active: 0 }, 'nile-cruise': { total: 0, active: 0 } };
  for (const boat of Array.isArray(boats) ? boats : []) {
    const kind = BOAT_KINDS.includes(String(boat?.kind)) ? String(boat.kind) : 'liveaboard';
    counts[kind].total += 1;
    if (boat?.active !== false) counts[kind].active += 1;
  }
  return counts;
}
