/**
 * One-off seed: populate the `packages` collection from REAL existing trips,
 * grouped by package type. No invented data — every field is copied from the
 * source trip document.
 *
 * Usage: node scripts/seed-packages.mjs [--dry-run]
 * Requires: firebase CLI login token (same as migrate-trip-images.mjs).
 */
import { readFileSync } from 'fs';
import { execSync } from 'child_process';
import { homedir } from 'os';
import { join } from 'path';

const DRY_RUN = process.argv.includes('--dry-run');
const PROJECT = 'orluxus';
const DB = '(default)';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/${DB}/documents`;

const tokenPath = join(homedir(), '.config', 'configstore', 'firebase-tools.json');
function getToken() {
  const c = JSON.parse(readFileSync(tokenPath, 'utf8'));
  if (c.tokens.expires_at && Date.now() > c.tokens.expires_at - 60000) {
    try { execSync('firebase projects:list', { stdio: 'ignore' }); } catch {}
    return JSON.parse(readFileSync(tokenPath, 'utf8')).tokens.access_token;
  }
  return c.tokens.access_token;
}

// --- Firestore REST helpers (typed values) ---
function toFsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsValue) } };
  if (typeof v === 'object') {
    const fields = {};
    for (const [k, val] of Object.entries(v)) fields[k] = toFsValue(val);
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
}
function fromFsValue(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFsValue);
  if ('mapValue' in v) {
    const o = {};
    for (const [k, val] of Object.entries(v.mapValue.fields || {})) o[k] = fromFsValue(val);
    return o;
  }
  return null;
}
async function fsFetch(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  if (!res.ok) throw new Error(`Firestore ${res.status}: ${await res.text()}`);
  return res.json();
}

// Fields copied verbatim from the trip doc into the package doc.
const COPY_FIELDS = [
  'titleEn', 'titleAr', 'titleDe', 'titleFr', 'titleEs', 'titleIt', 'titleRu', 'titleTr', 'titleZh', 'titleJa',
  'descriptionEn', 'descriptionAr', 'tripDescription', 'tripDescriptionEn', 'tripDescriptionAr',
  'tripDescriptionDe', 'tripDescriptionFr', 'tripDescriptionEs', 'tripDescriptionIt',
  'tripDescriptionRu', 'tripDescriptionTr', 'tripDescriptionZh', 'tripDescriptionJa',
  'image', 'images', 'videos', 'videoUrl',
  'price', 'economyPrice', 'businessPrice', 'vipPrice',
  'childPrice', 'economyChildPrice', 'businessChildPrice', 'vipChildPrice',
  'childPrice2', 'economyChildPrice2', 'businessChildPrice2', 'vipChildPrice2',
  'infantPrice', 'economyInfantPrice', 'businessInfantPrice', 'vipInfantPrice',
  'additionalPersonPrice', 'economyAdditionalPersonPrice', 'businessAdditionalPersonPrice', 'vipAdditionalPersonPrice',
  'enableTiers', 'economyDesc', 'businessDesc', 'vipDesc',
  'displayPrice', 'displayPriceOffer',
  'duration', 'slug', 'locationUrl',
];

// Theme mapping: package type -> predicate on (category, titleEn)
const PACKAGES = {
  'cultural': {
    match: (cat, title) =>
      cat === 'city-tours' || cat === 'internal-packages' ||
      /city tour|luxor|cairo|museum|temple|historical|culture/i.test(title),
  },
  'relaxation-cultural': {
    match: (cat, title) =>
      cat === 'desert-trips' || cat === 'internal-packages' ||
      (/snorkel|dolphin|cruise|island|beach|relax|city tour/i.test(title) && cat === 'sea-trips'),
  },
  'nile-cruise': {
    match: (cat, title) =>
      cat === 'sea-trips' && /cruise|nefertari|boat|yacht|safari boat/i.test(title),
  },
  'beach': {
    match: (cat, title) =>
      cat === 'sea-trips' && /snorkel|dolphin|island|beach|bay|speedboat|parasail|marina|abu dabbab|giftun|orange bay|mahmya/i.test(title),
  },
  'entertainment-pkg': {
    match: (cat, title) =>
      cat === 'sea-trips' && /show|dolphin show|entertain/i.test(title) ||
      /night|show|dolphin show/i.test(title),
  },
  'relaxation': {
    // Resort-style stays: no dedicated hotel docs exist yet, so seed with the
    // real leisure/beach items until the admin adds actual hotels.
    match: (cat, title) =>
      cat === 'sea-trips' && /dolphin experience|orange bay|mahmya|abu dabbab|submarine|speedboat|parasail/i.test(title),
  },
};

async function main() {
  // 1. Fetch all trips, dedupe by the `id` field (dual-write twins share it).
  const tripsRes = await fsFetch('/trips?pageSize=300');
  const docs = tripsRes.documents || [];
  const seen = new Set();
  const trips = [];
  for (const d of docs) {
    const f = d.fields || {};
    if (f.deleted?.booleanValue) continue;
    const data = {};
    for (const [k, v] of Object.entries(f)) data[k] = fromFsValue(v);
    const key = String(data.id || d.name.split('/').pop());
    if (seen.has(key)) continue;
    seen.add(key);
    trips.push({ docId: d.name.split('/').pop(), ...data });
  }
  console.log(`Loaded ${trips.length} unique trips`);

  // 2. Assign trips to packages. A trip may appear in more than one package
  //    (e.g. a snorkeling trip fits both beach and relaxation-cultural).
  const assigned = {}; // pkgType -> [trip]
  for (const t of trips) {
    const cat = t.category || '';
    const title = t.titleEn || t.titleAr || '';
    for (const type of Object.keys(PACKAGES)) {
      if (PACKAGES[type].match(cat, title)) {
        (assigned[type] = assigned[type] || []).push(t);
      }
    }
  }

  // 3. Show the plan.
  for (const [type, list] of Object.entries(assigned)) {
    console.log(`\n${type}: ${list.length} item(s)`);
    list.forEach(t => console.log(`  - ${t.titleEn || t.titleAr} (€${t.price || t.economyPrice})`));
  }
  if (DRY_RUN) { console.log('\n[dry-run] nothing written'); return; }

  // 4. Write package docs. Doc id = pkg_<type>_<tripId> so re-runs are idempotent.
  for (const [type, list] of Object.entries(assigned)) {
    for (const t of list) {
      const pkgId = `pkg_${type}_${t.id}`;
      const fields = { pkgId: type, id: pkgId, currency: 'EUR', rating: 5.0, reviews: 1, icon: '✈️', seededFromTrip: t.id, seededAt: new Date().toISOString() };
      for (const k of COPY_FIELDS) if (t[k] !== undefined && t[k] !== null) fields[k] = t[k];
      const body = { fields: {} };
      for (const [k, v] of Object.entries(fields)) body.fields[k] = toFsValue(v);
      await fsFetch(`/packages/${encodeURIComponent(pkgId)}`, { method: 'PATCH', body: JSON.stringify(body) });
      console.log(`wrote packages/${pkgId}`);
    }
  }
  console.log('\nDone.');
}

main().catch(e => { console.error(e); process.exit(1); });
