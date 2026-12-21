// Public catalogue read cache — SERVER ONLY.
//
// Why this exists: before this module, the only cache in the app was a 30s
// in-memory map per serverless instance (CACHE_TTL_MS in db.admin.js, stored on
// globalThis). Vercel runs many instances and recycles them, so most page views
// landed on a cold instance and re-read whole Firestore collections: the
// homepage alone triggered two full `trips` reads and seven full `packages`
// reads, and /api/trips?id=... read both collections to resolve one item.
//
// This module puts the public, non-personal reads behind Next's data cache
// (unstable_cache), which persists across requests and deployments, and tags
// each dataset so an admin write can invalidate it immediately.
//
// Rules for anything added here:
//   - Public, non-personal data only: trips, packages, public settings, reviews,
//     events. Never booking lookups, payment state, admin data, or anything
//     that reads cookies/headers or varies per visitor.
//   - A failed read throws out of the cached function, so a failure can never
//     be stored as if it were data.
//   - withFallback() serves the last good value when a refresh fails and only
//     rethrows when there is nothing to serve.

import { unstable_cache } from 'next/cache';
import catalogueSnapshot from './catalogue-snapshot.json';
import { currentCatalogueAssetUrls } from './catalogue-asset';
import { getAdminDb } from './firebaseAdmin';
import {
  getAllTripsOrThrow,
  getAllPackagesOrThrow,
  getReviewsOrThrow,
  getSettingsOrThrow,
  getSocialMediaOrThrow,
} from './db.admin';

export const CACHE_TAGS = {
  trips: 'trips',
  packages: 'packages',
  settings: 'settings',
  reviews: 'reviews',
  events: 'events',
};

// Catalogue data changes rarely, and admin writes invalidate the tag, so a
// 30 minute window costs nothing in freshness and collapses Firestore reads to
// about one full read per dataset per 30 minutes per deployment.
//
// Measured on 11 December 2026: trips is 109 documents and packages is 45, so
// one full refresh of every dataset is 157 reads. At a 5 minute window that is
// 288 refreshes a day, 45,216 reads, which is 90% of the 50,000 daily free
// quota before a single admin action. At 30 minutes it is 48 refreshes,
// 7,536 reads, 15% of the quota. It is now 60 minutes, 24 refreshes, about
// 3,768 reads a day, because the free quota was still exhausted on 11 December
// with a 30 minute window: the remaining burn is admin traffic and the full
// catalogue re-read that every admin save triggers. An admin write still
// invalidates the tag, so his own edits appear immediately.
const REVALIDATE_SECONDS = 3600;

export const getTripsCached = unstable_cache(
  async () => currentCatalogueAssetUrls(await getAllTripsOrThrow()),
  ['public:trips:catalogue-asset-v2'],
  { tags: [CACHE_TAGS.trips], revalidate: REVALIDATE_SECONDS }
);

export const getPackagesCached = unstable_cache(
  async () => currentCatalogueAssetUrls(await getAllPackagesOrThrow()),
  ['public:packages:catalogue-asset-v2'],
  { tags: [CACHE_TAGS.packages], revalidate: REVALIDATE_SECONDS }
);

export const getSettingsCached = unstable_cache(
  async () => {
    const [settings, social] = await Promise.all([getSettingsOrThrow(), getSocialMediaOrThrow()]);
    return { settings, social };
  },
  ['public:settings'],
  { tags: [CACHE_TAGS.settings], revalidate: REVALIDATE_SECONDS }
);

export const getReviewsCached = unstable_cache(
  async () => getReviewsOrThrow(),
  ['public:reviews'],
  { tags: [CACHE_TAGS.reviews], revalidate: REVALIDATE_SECONDS }
);

export const getEventsCached = unstable_cache(
  async () => {
    const db = getAdminDb();
    if (!db) throw new Error('Firebase Admin SDK is not configured');
    const snap = await db.collection('events').get();
    const events = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      if (d.deleted || docSnap.id.startsWith('del_')) return;
      events.push({ id: docSnap.id, ...d });
    });
    events.sort((a, b) => String(a.date || a.startDate || '').localeCompare(String(b.date || b.startDate || '')));
    return events;
  },
  ['public:events'],
  { tags: [CACHE_TAGS.events], revalidate: REVALIDATE_SECONDS }
);

// Last good value per dataset, per server instance. The Next data cache is the
// real guard; this is the second line of defence so a failed refresh still
// renders the previous catalogue instead of an empty page.
const lastGood = (globalThis.__orluxusLastGood ||= new Map());

// Third line of defence, and the only one that survives a cold start or a new
// deployment: a snapshot of the public catalogue committed to the deployment.
// It is refreshed by scripts/snapshot-catalogue.mjs during the build whenever
// Firestore can be read, so it is never older than the last successful deploy.
const snapshotFor = {
  trips: () => catalogueSnapshot.trips || [],
  packages: () => catalogueSnapshot.packages || [],
  // Settings are never invented: the snapshot carries only the public values
  // captured before the outage, and an empty object lets the app use its own
  // defaults instead of showing an error banner.
  settings: () => ({ settings: catalogueSnapshot.settings || {}, social: catalogueSnapshot.social || {} }),
  reviews: () => [],
  events: () => [],
};

// Best-effort flag so the UI can say prices may be a little out of date.
function markStale(key) {
  const state = (globalThis.__orluxusCatalogueStale ||= {});
  state[key] = Date.now();
}

export function catalogueStaleInfo() {
  const state = globalThis.__orluxusCatalogueStale || {};
  const newest = Object.values(state).sort((a, b) => b - a)[0] || null;
  return { stale: Boolean(newest), since: newest };
}

export async function withFallback(key, load) {
  try {
    const loaded = await load();
    const data = key === 'trips' || key === 'packages' ? loaded : currentCatalogueAssetUrls(loaded);
    lastGood.set(key, { data, at: Date.now() });
    return { data, stale: false, ageMs: 0 };
  } catch (error) {
    const prev = lastGood.get(key);
    if (prev) {
      console.warn(
        `[data-cache] ${key} refresh failed, serving last good value (${Date.now() - prev.at}ms old):`,
        error?.message
      );
      markStale(key);
      return { data: prev.data, stale: true, ageMs: Date.now() - prev.at };
    }
    const snap = snapshotFor[key];
    if (snap) {
      const data = currentCatalogueAssetUrls(snap());
      const usable = Array.isArray(data) ? data.length > 0 || key === 'reviews' || key === 'events' : Boolean(data);
      if (usable) {
        console.warn(`[data-cache] ${key} refresh failed and no cached value; serving the deployment snapshot:`, error?.message);
        markStale(key);
        return { data, stale: true, ageMs: null, source: 'snapshot' };
      }
    }
    throw error;
  }
}

// A read failure must look like a failure, not like an empty catalogue.
// `message` is the full sentence the visitor-facing page shows.
export function unavailableResponse(message = 'This content is temporarily unavailable. Please try again shortly.') {
  return Response.json(
    { error: 'unavailable', message },
    { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '60' } }
  );
}
