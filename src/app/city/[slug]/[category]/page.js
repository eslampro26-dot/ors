import { cities } from '@/lib/data';
import { getTripsCached, withFallback } from '@/lib/data-cache';
import { notFound } from 'next/navigation';
import CategoryPageClient from './CategoryPageClient';

export const dynamic = 'force-dynamic';

export default async function CategoryPage({ params }) {
  const { slug, category } = await params;

  const city = cities.find(c => c.slug === slug);
  if (!city) notFound();

  // Restaurants and cafes are one section on the site; the data keeps them as
  // two separate categories.
  const MERGED_SECTION = 'restaurants-cafes';
  const mergedFrom = category === MERGED_SECTION ? ['restaurants', 'cafes'] : null;

  const catInfo = mergedFrom
    ? city.categories?.find(c => mergedFrom.includes(c.id))
    : city.categories?.find(c => c.id === category);
  if (!catInfo) notFound();

  let initialTrips = null;
  try {
    // One shared, tagged catalogue read instead of a whole-collection Firestore
    // read per request. Same filter the old getTrips(slug, category) applied:
    // live, not deleted, same city, same category (two categories for the
    // merged restaurants & cafes section).
    // Snapshot fallback, like the trip page: a failed catalogue read must not
    // leave the category page with no server-rendered trips.
    const catalogue = await withFallback('trips', () => getTripsCached());
    const allTrips = Array.isArray(catalogue?.data) ? catalogue.data : [];
    const wanted = mergedFrom || [String(category).toLowerCase()];
    const cleanSlug = String(slug).toLowerCase();
    const trips = (allTrips || []).filter(t =>
      t && !t.deleted &&
      String(t.slug || '').toLowerCase() === cleanSlug &&
      wanted.includes(String(t.category || '').toLowerCase())
    );
    // Never ship base64 data: URIs through the RSC payload — same rule as /api/trips.
    initialTrips = (trips || []).map(t => {
      const out = { ...t };
      // Never leak internal/admin fields or base64 data: URIs through the
      // RSC payload — same projection rules as the public /api/trips route.
      for (const k of ['commissionTier1', 'commissionTier2', 'commissionTier3', 'commissionTier4', 'commissionByTier', 'firestoreDocId', 'createdAt']) delete out[k];
      if (typeof out.image === 'string' && out.image.startsWith('data:')) delete out.image;
      if (Array.isArray(out.images)) {
        const urls = out.images.filter(i => typeof i === 'string' && !i.startsWith('data:'));
        if (urls.length) out.images = urls; else delete out.images;
      }
      return out;
    });
  } catch (err) {
    console.error('[city/category] SSR trip fetch failed:', err?.message || err);
  }

  return <CategoryPageClient slug={slug} category={category} initialTrips={initialTrips} />;
}
