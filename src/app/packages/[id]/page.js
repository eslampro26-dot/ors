import Link from 'next/link';
import { notFound } from 'next/navigation';
import Navbar from '@/components/navigation/Navbar';
import { internalPackages, getLocalizedPackage, cities } from '@/lib/data';
import { loadPackageItems, priceOf, durationOf, imageOf, descriptionOf } from '@/lib/package-items';
import { packagePath } from '@/lib/package-url';
import { tripPath } from '@/lib/trip-url';
import { cleanTitle } from '@/lib/text';

export const dynamic = 'force-dynamic';

const SITE_URL = 'https://www.orluxus.com';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const pkg = internalPackages.find((p) => p.id === id);
  if (!pkg) return { title: 'Not found | ORLUXUS' };
  const locPkg = getLocalizedPackage(pkg, 'en');
  const items = await loadPackageItems(id);
  const name = cleanTitle(locPkg.name || id);
  const cityName = cityNameOf(items);
  const isEmptyMeta = items.length === 0;
  const title = isEmptyMeta
    ? `${name} | ORLUXUS`
    : `${name}${cityName ? ` in ${cityName}` : ''}: ${countLabel(items)} | ORLUXUS`;
  const description = isEmptyMeta
    ? `${name}, curated by ORLUXUS.`
    : `${name}: ${countLabel(items)}${cityName ? ` in ${cityName}` : ''}, each with its own price, duration and what is included.`;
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

  const items = await loadPackageItems(id);

  const locPkg = getLocalizedPackage(pkg, 'en');
  const name = cleanTitle(locPkg.name || id);
  const cityName = cityNameOf(items);
  const isEmpty = items.length === 0;

  const cardStyle = {
    display: 'flex',
    flexDirection: 'column',
    textDecoration: 'none',
    background: 'var(--surface-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: 'var(--radius-md)',
    overflow: 'hidden',
    boxShadow: 'var(--shadow-sm)',
  };

  return (
    <main style={{ minHeight: '100vh', background: 'var(--bg-primary)', paddingBottom: '4rem' }}>
      <Navbar />

      <header style={{ paddingTop: 'calc(var(--nav-height) + 3rem)', paddingBottom: '2rem' }}>
        <div className="container">
          <nav aria-label="Breadcrumb" style={{ fontSize: '0.85rem', marginBottom: '1.25rem', color: 'var(--text-tertiary)' }}>
            <Link href="/">Home</Link>
            <span> / </span>
            {/* There is no /packages index page; a link here 404s. */}
            <span>Packages</span>
            <span> / </span>
            <span style={{ color: 'var(--text-secondary)' }}>{name}</span>
          </nav>
          <span style={{ color: 'var(--gold-600)', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase', fontSize: '0.72rem' }}>
            {cityName ? `Curated by ORLUXUS in ${cityName}` : 'Curated by ORLUXUS'}
          </span>
          <h1 style={{ fontFamily: 'var(--font-title)', fontSize: 'clamp(1.9rem, 4vw, 2.8rem)', margin: '0.5rem 0 0.75rem', color: 'var(--text-primary)' }}>
            {name}
          </h1>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '720px', lineHeight: 1.7, margin: 0 }}>
            {isEmpty
              ? 'Nothing is listed in this package yet.'
              : `${countLabel(items)}${cityName ? ` in ${cityName}` : ''}, each with its own price, duration and inclusions.`}
          </p>
        </div>
      </header>

      <section className="container">
        {isEmpty ? (
          <p style={{ color: 'var(--text-secondary)' }}>Nothing is listed in this package yet.</p>
        ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 'var(--space-lg)' }}>
          {items.map((item) => {
            const source = item.kind === 'trip' ? item.trip : item.pkg;
            const price = priceOf(source);
            const duration = durationOf(source);
            const image = imageOf(source);
            const title = cleanTitle(source.titleEn || source.title || '');
            const body = (
              <>
                <div style={{ position: 'relative', width: '100%', aspectRatio: '4 / 3', background: 'var(--bg-tertiary)' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image} alt={title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>
                    {duration || (item.kind === 'package' ? 'Package' : 'Trip')}
                  </span>
                  <span style={{ fontFamily: 'var(--font-title)', fontSize: '1.02rem', lineHeight: 1.3, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {title}
                  </span>
                  {item.kind === 'package' ? (
                    <>
                      {descriptionOf(source) ? (
                        <span style={{ fontSize: '0.85rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                          {descriptionOf(source).slice(0, 220)}{descriptionOf(source).length > 220 ? '…' : ''}
                        </span>
                      ) : null}
                      {source.isHotel && source.hotelAddress ? (
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                          📍 {cleanTitle(source.hotelAddress)}
                        </span>
                      ) : null}
                      {source.isHotel && Array.isArray(source.hotelRooms) && source.hotelRooms.length > 0 ? (
                        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          {source.hotelRooms.slice(0, 4).map((room, roomIndex) => (
                            <li key={`${item.id}-room-${roomIndex}`} style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                              {cleanTitle(room.nameEn || room.nameAr || 'Room')}
                              {Number(room.priceDouble) > 0 ? ` · €${Number(room.priceDouble)} / night` : ''}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </>
                  ) : null}
                  {price ? (
                    <span style={{ marginTop: 'auto', paddingTop: '6px', color: 'var(--emerald-600)', fontWeight: 800, fontSize: '1.05rem' }}>
                      {item.kind === 'trip' ? `from €${price}` : `€${price}`}
                    </span>
                  ) : null}
                </div>
              </>
            );
            return item.kind === 'trip' ? (
              <Link key={item.id} href={tripPath(item.trip)} style={cardStyle}>
                {body}
              </Link>
            ) : (
              <Link key={item.id} href={packagePath(id, source)} style={cardStyle}>
                {body}
              </Link>
            );
          })}
        </div>
        )}
      </section>
    </main>
  );
}
