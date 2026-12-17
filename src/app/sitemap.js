import { cities, internalPackages } from '@/lib/data';
import { getTripsCached, getPackagesCached, withFallback } from '@/lib/data-cache';
import { tripPath } from '@/lib/trip-url';
import { BLOG_ARTICLES } from '@/lib/blog-articles';
import { cityArticles } from '@/lib/cityArticles';

// Only cities that actually have a /tours page or a guide article may be
// advertised: a URL in the sitemap that renders the not-found body is a soft 404.
const TOURS_CITIES = new Set(['hurghada', 'sharm-el-sheikh', 'cairo', 'luxor']);

export const dynamic = 'force-dynamic';

// Every URL used to be stamped with new Date(), so each crawl reported all 63
// URLs as changed and pulled Googlebot straight back to a site that cannot
// afford the reads. lastModified is now only emitted when a real content
// timestamp exists, and the catalogue comes from the data cache instead of two
// whole-collection Firestore reads per crawl.
function asDate(value) {
  if (!value) return null;
  const d = typeof value?.toDate === 'function' ? value.toDate() : (value instanceof Date ? value : new Date(value));
  return isNaN(d.getTime()) ? null : d;
}

export default async function sitemap() {
  const SITE_URL = 'https://www.orluxus.com';
  const urlMap = new Map();

  const addPage = (path, priority = 0.5, lastMod = null, changeFrequency = 'weekly') => {
    const cleanPath = path === '' ? '/' : (path.startsWith('/') ? path : `/${path}`);
    const fullUrl = `${SITE_URL}${cleanPath === '/' ? '' : cleanPath}`;
    const finalUrl = fullUrl.endsWith('/') && fullUrl !== `${SITE_URL}/` && !fullUrl.endsWith('.xml') ? fullUrl.slice(0, -1) : fullUrl;

    const entry = {
      url: finalUrl,
      changeFrequency: path === '' ? 'daily' : changeFrequency,
      priority,
    };
    const date = asDate(lastMod);
    if (date) entry.lastModified = date;
    urlMap.set(finalUrl, entry);
  };

  // 1. Static core routes. No lastModified: these pages have no tracked
  // content timestamp, and inventing one is what caused the crawl storm.
  addPage('', 1.0, null, 'daily');
  addPage('/our-story', 0.8);
  addPage('/reviews', 0.8);
  addPage('/entertainment', 0.8);
  addPage('/terms', 0.6, null, 'monthly');
  addPage('/privacy', 0.6, null, 'monthly');
  addPage('/service-delivery', 0.6, null, 'monthly');

  // 2. Live catalogue, from the data cache. A failure here must not take the
  // sitemap down: fall back to the static routes.
  // The sitemap used to call the cached read directly. When that read fails
  // (Firestore quota, a cold instance), it caught the error and listed the
  // static routes only, so every trip page silently vanished from the sitemap
  // while the pages themselves kept serving from the deployment snapshot. It
  // now goes through the same fallback the pages use, so the sitemap advertises
  // exactly the catalogue the site can render.
  let trips = [];
  try {
    const result = await withFallback('trips', () => getTripsCached());
    trips = Array.isArray(result?.data) ? result.data : [];
  } catch (err) {
    console.warn('[sitemap] trips unavailable, listing static routes only:', err?.message);
  }

  const availableCats = new Set();
  const tripEntries = [];
  trips.forEach((trip) => {
    if (!trip || trip.deleted) return;
    const slug = trip.slug || trip.citySlug || '';
    const category = trip.category || trip.catId || '';
    if (slug && category) {
      availableCats.add(`${slug}|${category}`);
      // Real timestamps only: the document's own updated/created time, or none
      // at all. An invented date is what caused the earlier crawl storm.
      tripEntries.push({ slug, category, updatedAt: trip.updatedAt || trip.createdAt || null });
    }
  });

  // 3. City destination pages, tours, guides and category tabs
  cities.forEach((city) => {
    addPage(`/city/${city.slug}`, 0.9);
    if (TOURS_CITIES.has(city.slug)) addPage(`/city/${city.slug}/tours`, 0.85);
    if (cityArticles[city.slug]?.en) addPage(`/city/${city.slug}/guide`, 0.85);

    if (city.categories && Array.isArray(city.categories)) {
      city.categories.forEach((cat) => {
        // Only advertise tabs that actually have offers.
        if (availableCats.size === 0 || availableCats.has(`${city.slug}|${cat.id}`)) {
          addPage(`/city/${city.slug}/${cat.id}`, 0.8);
        }
      });
    }
  });

  // 4. Specialized tour landing pages
  const specificTours = ['cairo', 'luxor', 'sharm-el-sheikh', 'hurghada'];
  specificTours.forEach((tourCity) => {
    addPage(`/city/${tourCity}/tours`, 0.85);
  });

  // 5. Advertise only package types with a genuine package in the listing.
  let packageDocs = [];
  try {
    const result = await withFallback('packages', () => getPackagesCached());
    packageDocs = Array.isArray(result?.data) ? result.data : [];
  } catch (err) {
    console.warn('[sitemap] packages unavailable:', err?.message);
  }
  const packageIdsWithItems = new Set(
    (packageDocs || [])
      .filter((p) => p && !p.deleted && !p.seededFromTrip)
      .map((p) => String(p.pkgId || p.id || ''))
      .filter(Boolean)
  );
  internalPackages.forEach((pkg) => {
    if (pkg.id && packageIdsWithItems.has(String(pkg.id))) addPage(`/packages/${pkg.id}`, 0.9);
  });

  // 6. One URL per live trip category, so a category with offers is reachable
  // even when the city config does not list it as a tab. The real content
  // timestamp of the newest trip in that category is the category's last change.
  tripEntries.forEach((t) => {
    addPage(`/city/${t.slug}/${t.category}`, 0.8, t.updatedAt, 'weekly');
  });

  // 7. One URL per live trip. Deleted tombstones never reach the sitemap.
  trips.forEach((t) => {
    if (!t || t.deleted) return;
    if (!t.slug && !t.citySlug) return;
    if (!t.category && !t.catId) return;
    addPage(tripPath(t), 0.7, t.updatedAt || t.createdAt || null);
  });

  // 8. Blog articles
  addPage('/blog', 0.7);
  BLOG_ARTICLES.forEach((a) => {
    addPage(`/blog/${a.slug}`, 0.7, a.updatedAt ? new Date(a.updatedAt) : null, 'monthly');
  });

  return Array.from(urlMap.values());
}
