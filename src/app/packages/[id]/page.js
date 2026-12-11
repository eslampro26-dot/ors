import Link from 'next/link';
import { notFound } from 'next/navigation';
import Navbar from '@/components/navigation/Navbar';
import { internalPackages, getLocalizedPackage, cities } from '@/lib/data';
import { getAllTrips, getPackages } from '@/lib/db.admin';
import { tripPath } from '@/lib/trip-url';
import { cleanTitle } from '@/lib/text';
import catalogueSnapshot from '@/lib/catalogue-snapshot.json';

export const dynamic = 'force-dynamic';

const SITE_URL = 'https://www.orluxus.com';

// A package is a curated set of trips, not a hotel and not a room. The page
// lists the trips it actually contains, each one linking to its own trip page,
// and the booking happens on the trip checkout like every other trip.

function priceOf(trip) {
  const candidates = [trip.price, trip.economyPrice, trip.displayPrice]
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (candidates.length > 0) return Math.min(...candidates);
  return null;
}

function durationOf(trip) {
  return cleanTitle(trip.duration || trip.durationEn || '');
}

async function loadPackageItems(id) {
  const [liveItems, liveTrips] = await Promise.all([getPackages(id), getAllTrips()]);
  // A quota outage must not empty these pages: fall back to the catalogue
  // snapshot that ships with the deployment.
  const packageItems = (liveItems && liveItems.length > 0)
    ? liveItems
    : (catalogueSnapshot.packages || []).filter((p) => String(p.pkgId || '') === String(id));
  const trips = (liveTrips && liveTrips.length > 0) ? liveTrips : (catalogueSnapshot.trips || []);
  const byId = new Map();
  trips.forEach((t) => { if (t && t.id) byId.set(String(t.id), t); });

  const resolved = [];
  const seen = new Set();
  (packageItems || []).forEach((item) => {
    if (!item || item.deleted) return;
    const sourceId = item.seededFromTrip || item.tripId || item.sourceTripId;
    const trip = sourceId ? byId.get(String(sourceId)) : null;
    if (!trip || trip.deleted) return;
    const key = String(trip.id);
    if (seen.has(key)) return;
    seen.add(key);
    resolved.push(trip);
  });
  return resolved;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const pkg = internalPackages.find((p) => p.id === id);
  if (!pkg) return { title: 'Not found | ORLUXUS' };
  const locPkg = getLocalizedPackage(pkg, 'en');
  const trips = await loadPackageItems(id);
  const name = cleanTitle(locPkg.name || id);
  const cityName = cleanTitle(cities.find((c) => c.slug === (trips[0]?.slug || ''))?.nameEn || 'Hurghada');
  const isEmptyMeta = trips.length === 0;
  const title = isEmptyMeta
    ? `${name} | ORLUXUS`
    : `${name} in ${cityName}: ${trips.length} Trips | ORLUXUS`;
  const description = isEmptyMeta
    ? `${name} is a curated set of trips in ${cityName}. The set is being updated.`
    : `${name} is a curated set of ${trips.length} trips in ${cityName}. Each one lists its own price, duration and what is included.`;
  const canonical = `${SITE_URL}/packages/${id}`;
  return {
    title,
    description,
    metadataBase: new URL(SITE_URL),
    alternates: { canonical, languages: { en: canonical, 'x-default': canonical } },
    openGraph: { title, description, url: canonical, type: 'website' },
    // An empty set stays reachable (the menu links here) but must not be indexed.
    ...(isEmptyMeta ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function PackagePage({ params }) {
  const { id } = await params;
  const pkg = internalPackages.find((p) => p.id === id);
  if (!pkg) notFound();

  const trips = await loadPackageItems(id);

  const locPkg = getLocalizedPackage(pkg, 'en');
  const name = cleanTitle(locPkg.name || id);
  const cityName = cleanTitle(cities.find((c) => c.slug === (trips[0]?.slug || ''))?.nameEn || 'Hurghada');
  const isEmpty = trips.length === 0;

  return (
    <main style={{ minHeight: '100vh', background: 'var(--bg-primary)', paddingBottom: '4rem' }}>
      <Navbar />

      <header style={{ paddingTop: 'calc(var(--nav-height) + 3rem)', paddingBottom: '2rem' }}>
        <div className="container">
          <nav aria-label="Breadcrumb" style={{ fontSize: '0.85rem', marginBottom: '1.25rem', color: 'var(--text-tertiary)' }}>
            <Link href="/">Home</Link>
            <span> / </span>
            <Link href="/packages">Packages</Link>
            <span> / </span>
            <span style={{ color: 'var(--text-secondary)' }}>{name}</span>
          </nav>
          <span style={{ color: 'var(--gold-600)', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase', fontSize: '0.72rem' }}>
            Curated trips in {cityName}
          </span>
          <h1 style={{ fontFamily: 'var(--font-title)', fontSize: 'clamp(1.9rem, 4vw, 2.8rem)', margin: '0.5rem 0 0.75rem', color: 'var(--text-primary)' }}>
            {name}
          </h1>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '720px', lineHeight: 1.7, margin: 0 }}>
            {isEmpty
              ? `This set of trips in ${cityName} is being updated. Browse the trips by category in the meantime.`
              : `${trips.length} ${trips.length === 1 ? 'trip' : 'trips'} in ${cityName}, each with its own price, duration and inclusions. Open a trip to see the full description and book it.`}
          </p>
        </div>
      </header>

      <section className="container">
        {isEmpty ? (
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            {['sea-trips', 'desert-trips', 'city-tours'].map((cat) => (
              <Link
                key={cat}
                href={`/city/${(trips[0]?.slug) || 'hurghada'}/${cat}`}
                style={{
                  padding: '10px 18px',
                  borderRadius: '999px',
                  border: '1px solid var(--border-gold-subtle)',
                  color: 'var(--gold-600)',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                {cat === 'sea-trips' ? 'Sea Trips' : cat === 'desert-trips' ? 'Desert Trips' : 'City Tours'}
              </Link>
            ))}
          </div>
        ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 'var(--space-lg)' }}>
          {trips.map((trip) => {
            const price = priceOf(trip);
            const duration = durationOf(trip);
            const image = trip.image || (Array.isArray(trip.images) ? trip.images[0] : '') || '/egypt_bg.jpg';
            return (
              <Link
                key={trip.id}
                href={tripPath(trip)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  textDecoration: 'none',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <div style={{ position: 'relative', width: '100%', aspectRatio: '4 / 3', background: 'var(--bg-tertiary)' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image} alt={cleanTitle(trip.titleEn || trip.title)} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>
                    {duration || 'Trip'}
                  </span>
                  <span style={{ fontFamily: 'var(--font-title)', fontSize: '1.02rem', lineHeight: 1.3, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {cleanTitle(trip.titleEn || trip.title)}
                  </span>
                  {price ? (
                    <span style={{ marginTop: 'auto', paddingTop: '6px', color: 'var(--emerald-600)', fontWeight: 800, fontSize: '1.05rem' }}>
                      from €{price}
                    </span>
                  ) : null}
                </div>
              </Link>
            );
          })}
        </div>
        )}
      </section>
    </main>
  );
}
