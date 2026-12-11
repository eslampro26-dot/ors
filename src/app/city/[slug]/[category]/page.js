import { cities } from '@/lib/data';
import { getTrips } from '@/lib/db.admin';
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
    const trips = mergedFrom
      ? (await Promise.all(mergedFrom.map(cat => getTrips(slug, cat)))).flat()
      : await getTrips(slug, category);
    // Never ship base64 data: URIs through the RSC payload — same rule as /api/trips.
    initialTrips = (trips || []).map(t => {
      const out = { ...t };
      // Never leak internal/admin fields or base64 data: URIs through the
      // RSC payload — same projection rules as the public /api/trips route.
      for (const k of ['commissionTier1', 'commissionTier2', 'commissionTier3', 'commissionTier4', 'firestoreDocId', 'createdAt', 'specialRequests']) delete out[k];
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
