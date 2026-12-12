// What a package actually contains, resolved once so the package page and the
// package detail page can never disagree.
//
// A package seeded from a trip shows that trip, because the trip is the
// product. A package created in the admin panel has no trip behind it: the
// package document is the product, so it is shown from its own fields instead
// of being thrown away.
import { getPackagesCached, getTripsCached } from '@/lib/data-cache';
import { cleanTitle } from '@/lib/text';
import catalogueSnapshot from '@/lib/catalogue-snapshot.json';

export function priceOf(item) {
  const candidates = [item.price, item.economyPrice, item.displayPrice]
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (candidates.length > 0) return Math.min(...candidates);
  return null;
}

export function durationOf(item) {
  return cleanTitle(item.duration || item.durationEn || '');
}

export function imageOf(item) {
  const raw = item.image || (Array.isArray(item.images) ? item.images[0] : '') || '';
  // Legacy documents still hold base64 images; those never reach the page.
  if (typeof raw !== 'string' || !raw || raw.startsWith('data:')) return '/egypt_bg.jpg';
  return raw;
}

export function descriptionOf(item) {
  const raw = item.descriptionEn || item.tripDescriptionEn || item.description || item.tripDescription || '';
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
}

export async function loadPackageItems(id) {
  // Read the catalogue through the same tagged cache as the city pages. Reading
  // the two whole collections on every request is what drained the Firestore
  // quota, and when the read fails the page used to show the deployment
  // snapshot in place of the live package. The snapshot is now only used when
  // the cached read itself fails.
  const [pkgsRes, tripsRes] = await Promise.allSettled([getPackagesCached(), getTripsCached()]);
  if (pkgsRes.status === 'rejected') console.error('[packages] package read failed, using snapshot:', pkgsRes.reason?.message);
  if (tripsRes.status === 'rejected') console.error('[packages] trip read failed, using snapshot:', tripsRes.reason?.message);
  const allPackages = pkgsRes.status === 'fulfilled' ? pkgsRes.value : null;
  const packageItems = Array.isArray(allPackages)
    ? allPackages.filter((p) => p && !p.deleted && String(p.pkgId || '') === String(id))
    : (catalogueSnapshot.packages || []).filter((p) => String(p.pkgId || '') === String(id));
  const trips = tripsRes.status === 'fulfilled' && Array.isArray(tripsRes.value)
    ? tripsRes.value
    : (catalogueSnapshot.trips || []);
  const byId = new Map();
  trips.forEach((t) => { if (t && t.id) byId.set(String(t.id), t); });

  const items = [];
  const seen = new Set();
  (packageItems || []).forEach((item) => {
    if (!item || item.deleted) return;
    const sourceId = item.seededFromTrip || item.tripId || item.sourceTripId;
    if (sourceId) {
      // A copy of a trip follows the trip: when the trip is gone the copy goes
      // with it, so deleting a trip still removes it from every package.
      const trip = byId.get(String(sourceId));
      if (!trip || trip.deleted) return;
      const key = `trip:${trip.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push({ kind: 'trip', id: String(trip.id), trip });
      return;
    }
    // A package created in the admin panel. It has no trip to resolve, and it
    // is a real product, so it renders from the package document itself.
    const key = `pkg:${item.id || item.firestoreDocId}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ kind: 'package', id: String(item.id || item.firestoreDocId), pkg: item });
  });
  return items;
}
