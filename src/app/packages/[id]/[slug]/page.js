import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import Navbar from '@/components/navigation/Navbar';
import { internalPackages, getLocalizedPackage, cities } from '@/lib/data';
import { loadPackageItems, priceOf, durationOf, imageOf, descriptionOf } from '@/lib/package-items';
import { packagePath, packageSlug, findPackageBySlug } from '@/lib/package-url';
import { tripPath } from '@/lib/trip-url';
import { cleanTitle } from '@/lib/text';

export const dynamic = 'force-dynamic';

const SITE_URL = 'https://www.orluxus.com';

// A package that was created in the admin panel is a product in its own right
// and had no page anywhere: the card on /packages/<pkgId> was a plain div, so
// the package could not be opened or booked. This page is that product page.
//
// A package that is only a copy of a trip has a product page already (the trip
// page), so this route sends the visitor there instead of publishing a second
// page for the same product.

function categoryOf(id) {
  return internalPackages.find((p) => p.id === id) || null;
}

function cityNameOf(pkg) {
  if (!pkg || !pkg.isHotel) return '';
  const city = cities.find((c) => c.slug === String(pkg.hotelCity || ''));
  return city ? cleanTitle(city.nameEn) : '';
}

function nightsOf(pkg) {
  const explicit = Number(pkg?.hotelNights || pkg?.nights);
  if (Number.isFinite(explicit) && explicit > 0) return Math.floor(explicit);
  const match = String(durationOf(pkg || {})).match(/(\d+)\s*night/i);
  if (match) {
    const n = Number(match[1]);
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
  }
  return 1;
}

function roomsOf(pkg) {
  return Array.isArray(pkg?.hotelRooms) ? pkg.hotelRooms.filter(Boolean) : [];
}

function roomPrice(room, occupancy) {
  const single = Number(room?.priceSingle) || 0;
  const double = Number(room?.priceDouble) || 0;
  const triple = Number(room?.priceTriple) || 0;
  if (occupancy === 'single') return single || double || triple || 0;
  if (occupancy === 'triple') return triple || Math.round(double * 1.3) || Math.round(single * 1.7) || 0;
  return double || Math.round(single * 1.35) || triple || 0;
}

function bookingHref(id, item, pkg, room, occupancy, nights) {
  const isHotel = roomsOf(pkg).length > 0;
  const params = new URLSearchParams();
  params.set('type', isHotel ? 'hotel' : 'package');
  params.set('itemId', item.id);
  params.set('category', isHotel ? 'hotels' : 'packages');
  params.set('tier', isHotel ? String(room?.id || '') : 'economy');
  if (isHotel) {
    params.set('occupancy', occupancy);
    params.set('nights', String(nights));
  }
  const titleEn = cleanTitle(pkg.titleEn || pkg.title || '');
  const titleAr = pkg.titleAr || pkg.title || '';
  if (titleEn) params.set('titleEn', titleEn);
  if (titleAr) params.set('titleAr', titleAr);
  return `/checkout?${params.toString()}`;
}

export async function generateMetadata({ params }) {
  const { id, slug } = await params;
  const category = categoryOf(id);
  const items = await loadPackageItems(id);
  const item = findPackageBySlug(items, slug);
  if (!category || !item) {
    return { title: 'Not found | ORLUXUS', robots: { index: false, follow: true } };
  }
  const pkg = item.pkg;
  const name = cleanTitle(pkg.titleEn || pkg.title || '') || cleanTitle(getLocalizedPackage(category, 'en').name || id);
  const canonical = `${SITE_URL}${packagePath(id, pkg)}`;
  const description = (descriptionOf(pkg) || `${name}, curated by ORLUXUS.`).slice(0, 300);
  const image = imageOf(pkg);
  return {
    title: `${name} | ORLUXUS`,
    description,
    metadataBase: new URL(SITE_URL),
    alternates: { canonical, languages: { en: canonical, 'x-default': canonical } },
    openGraph: {
      title: name,
      description,
      url: canonical,
      type: 'website',
      images: [{ url: image.startsWith('http') ? image : `${SITE_URL}${image}` }],
    },
  };
}

export default async function PackageDetailPage({ params, searchParams }) {
  const { id, slug } = await params;
  const query = (await searchParams) || {};
  const category = categoryOf(id);
  if (!category) notFound();

  const items = await loadPackageItems(id);
  const item = findPackageBySlug(items, slug);
  if (!item) notFound();

  // A trip-backed copy has its own product page already.
  if (item.kind === 'trip') redirect(tripPath(item.trip));

  const pkg = item.pkg;
  const name = cleanTitle(pkg.titleEn || pkg.title || '');
  const categoryName = cleanTitle(getLocalizedPackage(category, 'en').name || id);
  const canonicalPath = packagePath(id, pkg);
  if (`/packages/${id}/${slug}` !== canonicalPath) redirect(canonicalPath);

  const rooms = roomsOf(pkg);
  const isHotel = rooms.length > 0;
  const nights = nightsOf(pkg);
  const requestedRoom = String(query.room || '');
  const room = rooms.find((r) => String(r.id) === requestedRoom) || rooms[0] || null;
  const requestedOccupancy = String(query.occupancy || '').toLowerCase();
  const occupancy = ['single', 'double', 'triple'].includes(requestedOccupancy) ? requestedOccupancy : 'double';
  const nightly = isHotel ? roomPrice(room, occupancy) : 0;
  const total = isHotel ? nightly * nights : priceOf(pkg);
  const duration = durationOf(pkg);
  const image = imageOf(pkg);
  const description = descriptionOf(pkg);
  const cityName = cityNameOf(pkg);
  const bookHref = bookingHref(id, item, pkg, room, occupancy, nights);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    description: description || `${name}, curated by ORLUXUS.`,
    image: image.startsWith('http') ? image : `${SITE_URL}${image}`,
    brand: { '@type': 'Brand', name: 'ORLUXUS' },
    url: `${SITE_URL}${canonicalPath}`,
    ...(total
      ? {
          offers: {
            '@type': 'Offer',
            price: String(total),
            priceCurrency: 'EUR',
            availability: 'https://schema.org/InStock',
            url: `${SITE_URL}${canonicalPath}`,
          },
        }
      : {}),
  };

  const panel = {
    background: 'var(--surface-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: 'var(--radius-md)',
    boxShadow: 'var(--shadow-sm)',
  };

  return (
    <main style={{ minHeight: '100vh', background: 'var(--bg-primary)', paddingBottom: '4rem' }}>
      <Navbar />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <header style={{ paddingTop: 'calc(var(--nav-height) + 3rem)', paddingBottom: '1.5rem' }}>
        <div className="container">
          <nav aria-label="Breadcrumb" style={{ fontSize: '0.85rem', marginBottom: '1.25rem', color: 'var(--text-tertiary)' }}>
            <Link href="/">Home</Link>
            <span> / </span>
            <Link href={`/packages/${id}`}>{categoryName}</Link>
            <span> / </span>
            <span style={{ color: 'var(--text-secondary)' }}>{name}</span>
          </nav>
        </div>
      </header>

      <section className="container">
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 'var(--space-lg)', alignItems: 'start' }}>
          <div style={{ ...panel, overflow: 'hidden' }}>
            <div style={{ width: '100%', aspectRatio: '16 / 10', background: 'var(--bg-tertiary)' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
            <div style={{ padding: '20px 22px 24px' }}>
              <span style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>
                {duration || 'Package'}
              </span>
              <h1 style={{ fontFamily: 'var(--font-title)', fontSize: 'clamp(1.7rem, 3.4vw, 2.4rem)', margin: '0.35rem 0 0.6rem', color: 'var(--text-primary)' }}>
                {name}
              </h1>
              {cityName ? (
                <p style={{ margin: '0 0 0.8rem', fontSize: '0.9rem', color: 'var(--text-tertiary)' }}>📍 {cityName}</p>
              ) : null}
              {description ? (
                <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.75, whiteSpace: 'pre-line' }}>{description}</p>
              ) : null}
            </div>
          </div>

          <aside style={{ ...panel, padding: '22px', position: 'sticky', top: 'calc(var(--nav-height) + 1rem)' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>
              {isHotel ? 'From, per night' : 'Price'}
            </span>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', margin: '0.35rem 0 0.9rem' }}>
              <span style={{ fontFamily: 'var(--font-title)', fontSize: '2rem', fontWeight: 800, color: 'var(--emerald-600)' }}>
                {isHotel ? (nightly ? `€${nightly}` : 'On request') : (total ? `€${total}` : 'On request')}
              </span>
              {isHotel ? <span style={{ color: 'var(--text-tertiary)', fontSize: '0.9rem' }}>/ night</span> : null}
            </div>

            {isHotel ? (
              <div style={{ marginBottom: '1rem' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Stay</span>
                <p style={{ margin: '0.2rem 0 0.8rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                  {nights} {nights === 1 ? 'night' : 'nights'}
                  {total ? ` · €${total} total` : ''}
                </p>
                {rooms.length > 1 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Room</span>
                    {rooms.map((r) => {
                      const active = String(r.id) === String(room?.id);
                      return (
                        <Link
                          key={String(r.id || r.nameEn)}
                          href={`${canonicalPath}?room=${encodeURIComponent(String(r.id || ''))}&occupancy=${occupancy}`}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: '10px',
                            padding: '8px 10px',
                            borderRadius: 'var(--radius-sm)',
                            border: `1px solid ${active ? 'var(--gold-500)' : 'var(--border-subtle)'}`,
                            background: active ? 'rgba(212,175,55,0.08)' : 'transparent',
                            textDecoration: 'none',
                            color: 'var(--text-primary)',
                            fontSize: '0.88rem',
                          }}
                        >
                          <span>{cleanTitle(r.nameEn || r.nameAr || 'Room')}</span>
                          <span style={{ color: 'var(--emerald-600)', fontWeight: 700 }}>
                            {roomPrice(r, occupancy) ? `€${roomPrice(r, occupancy)}` : '—'}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
                <div style={{ display: 'flex', gap: '6px', marginTop: '10px', flexWrap: 'wrap' }}>
                  {['single', 'double', 'triple'].map((occ) => {
                    const active = occ === occupancy;
                    return (
                      <Link
                        key={occ}
                        href={`${canonicalPath}?room=${encodeURIComponent(String(room?.id || ''))}&occupancy=${occ}`}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '9999px',
                          border: `1px solid ${active ? 'var(--gold-500)' : 'var(--border-subtle)'}`,
                          background: active ? 'rgba(212,175,55,0.12)' : 'transparent',
                          textDecoration: 'none',
                          color: 'var(--text-primary)',
                          fontSize: '0.82rem',
                          textTransform: 'capitalize',
                        }}
                      >
                        {occ}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <Link
              href={bookHref}
              style={{
                display: 'block',
                textAlign: 'center',
                padding: '14px 18px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--gradient-gold)',
                color: '#fff',
                fontWeight: 800,
                letterSpacing: '0.4px',
                textDecoration: 'none',
              }}
            >
              Book this package
            </Link>
            <p style={{ margin: '0.7rem 0 0', fontSize: '0.78rem', color: 'var(--text-tertiary)', textAlign: 'center' }}>
              Pay online or reserve now and pay on arrival.
            </p>
          </aside>
        </div>
      </section>
    </main>
  );
}
