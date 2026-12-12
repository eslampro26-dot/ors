import { cities, internalPackages } from '@/lib/data';
import { getTripsCached, getPackagesCached } from '@/lib/data-cache';
import { tripPath } from '@/lib/trip-url';
import { packagePath } from '@/lib/package-url';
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
  let trips = [];
  try {
    trips = await getTripsCached();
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
      tripEntries.push({ slug, category, updatedAt: trip.updatedAt });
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

  // 5. Packages: only the ones that actually contain trips. A package page with
  // nothing in it answers 404, so it must not be advertised.
  let packageDocs = [];
  try {
    packageDocs = await getPackagesCached();
  } catch (err) {
    console.warn('[sitemap] packages unavailable:', err?.message);
  }
  const packageIdsWithItems = new Set(
    (packageDocs || [])
      .filter((p) => p && !p.deleted)
      .map((p) => String(p.pkgId || p.id || ''))
      .filter(Boolean)
  );
  internalPackages.forEach((pkg) => {
    if (pkg.id && packageIdsWithItems.has(String(pkg.id))) addPage(`/packages/${pkg.id}`, 0.9);
  });

  // 5b. One URL per package created in the admin panel: those are products with
  // their own page. A package that is only a copy of a trip is served by that
  // trip's page, and an empty package renders the not-found body, so neither is
  // advertised here.
  (packageDocs || []).forEach((p) => {
    if (!p || p.deleted) return;
    if (p.seededFromTrip || p.tripId || p.sourceTripId) return;
    const pkgId = String(p.pkgId || '');
    if (!pkgId || !internalPackages.some((ip) => ip.id === pkgId)) return;
    addPage(packagePath(pkgId, p), 0.8);
  });

  // 6. Live trips and category pages that actually have offers
  trips.forEach((t) => {
    if (!t || t.deleted) return;
    const slug = t.slug || t.citySlug;
    const category = t.category || t.catId;
    if (slug && category) addPage(`/city/${slug}/${category}`, 0.8, t.updatedAt);
  });

  // 6. One URL per live trip category, so a category with offers is reachable
  // even when the city config does not list it as a tab.
  tripEntries.forEach((t) => {
    addPage(`/city/${t.slug}/${t.category}`, 0.8, t.updatedAt ? new Date(t.updatedAt) : null, 'weekly');
  });

  // 7. One URL per live trip. Deleted tombstones never reach the sitemap.
  trips.forEach((t) => {
    if (!t || t.deleted) return;
    if (!t.slug && !t.citySlug) return;
    if (!t.category && !t.catId) return;
    addPage(tripPath(t), 0.7);
  });

  // 8. Blog articles
  addPage('/blog', 0.7);
  BLOG_ARTICLES.forEach((a) => {
    addPage(`/blog/${a.slug}`, 0.7, a.updatedAt ? new Date(a.updatedAt) : null, 'monthly');
  });

  return Array.from(urlMap.values());
}
