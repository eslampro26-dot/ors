import { cities, internalPackages } from '@/lib/data';
import { getAdminDb } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function sitemap() {
  const SITE_URL = 'https://www.orluxus.com';
  const urlMap = new Map();
  
  // Helper to add canonical real entries
  const addPage = (path, priority = 0.5, lastMod = new Date(), changeFrequency = 'weekly') => {
    const cleanPath = path === '' ? '/' : (path.startsWith('/') ? path : `/${path}`);
    const fullUrl = `${SITE_URL}${cleanPath === '/' ? '' : cleanPath}`;
    const finalUrl = fullUrl.endsWith('/') && fullUrl !== `${SITE_URL}/` && !fullUrl.endsWith('.xml') ? fullUrl.slice(0, -1) : fullUrl;
    
    // Store in map to prevent any duplicate URLs
    urlMap.set(finalUrl, {
      url: finalUrl,
      lastModified: lastMod,
      changeFrequency: path === '' ? 'daily' : changeFrequency,
      priority,
    });
  };

  // 1. Static Core Routes
  addPage('', 1.0, new Date(), 'daily');
  addPage('/our-story', 0.8, new Date(), 'weekly');
  addPage('/reviews', 0.8, new Date(), 'weekly');
  addPage('/entertainment', 0.8, new Date(), 'weekly');
  addPage('/terms', 0.6, new Date(), 'monthly');
  addPage('/privacy', 0.6, new Date(), 'monthly');
  addPage('/service-delivery', 0.6, new Date(), 'monthly');

  // Fetch live trips first so empty city/category tabs are not advertised.
  const availableCats = new Set();
  const tripEntries = [];
  try {
    const adminDb = getAdminDb();
    if (adminDb) {
      const tripsSnap = await adminDb.collection('trips').get();
      tripsSnap.forEach((docSnap) => {
        const tripData = docSnap.data();
        if (tripData.deleted || docSnap.id.startsWith('del_')) return;
        const slug = tripData.slug || tripData.citySlug || '';
        const category = tripData.category || tripData.catId || '';
        if (slug && category) {
          availableCats.add(`${slug}|${category}`);
          tripEntries.push({ slug, category, updatedAt: tripData.updatedAt });
        }
      });
    }
  } catch (err) {
    console.warn('[sitemap] Failed to fetch trips from Firestore:', err.message);
  }

  // 2. City Destination Pages, Tours, Guides, and Categories
  cities.forEach((city) => {
    addPage(`/city/${city.slug}`, 0.9, new Date(), 'weekly');
    
    // Dedicated city tour pages
    addPage(`/city/${city.slug}/tours`, 0.85, new Date(), 'weekly');

    // Dedicated comprehensive city guide pages
    addPage(`/city/${city.slug}/guide`, 0.85, new Date(), 'weekly');
    
    if (city.categories && Array.isArray(city.categories)) {
      city.categories.forEach((cat) => {
        // Only advertise tabs that actually have offers.
        if (availableCats.size === 0 || availableCats.has(`${city.slug}|${cat.id}`)) {
          addPage(`/city/${city.slug}/${cat.id}`, 0.8, new Date(), 'weekly');
        }
      });
    }
  });

  // Dedicated specialized tour landing pages
  const specificTours = ['cairo', 'luxor', 'sharm-el-sheikh', 'hurghada'];
  specificTours.forEach((tourCity) => {
    addPage(`/city/${tourCity}/tours`, 0.85, new Date(), 'weekly');
  });

  // 3. Static Packages from Lib Data
  internalPackages.forEach((pkg) => {
    if (pkg.id) {
      addPage(`/packages/${pkg.id}`, 0.9, new Date(), 'weekly');
    }
  });

  // 4. Dynamic Live Packages from Firestore
  try {
    const adminDb = getAdminDb();
    if (adminDb) {
      const packagesSnap = await adminDb.collection('packages').get();
      packagesSnap.forEach((docSnap) => {
        const pkgData = docSnap.data();
        const pkgId = pkgData.pkgId || pkgData.id || docSnap.id;
        if (pkgId && !pkgData.deleted) {
          addPage(`/packages/${pkgId}`, 0.9, pkgData.updatedAt ? new Date(pkgData.updatedAt) : new Date(), 'weekly');
        }
      });
    }
  } catch (err) {
    console.warn('[sitemap] Failed to fetch dynamic packages from Firestore:', err.message);
  }

  // 5. Dynamic Live Trips & Categories from Firestore (collected above)
  tripEntries.forEach((t) => {
    addPage(`/city/${t.slug}/${t.category}`, 0.8, t.updatedAt ? new Date(t.updatedAt) : new Date(), 'weekly');
  });

  return Array.from(urlMap.values());
}
