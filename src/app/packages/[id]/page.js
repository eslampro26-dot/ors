import Link from 'next/link';
import { notFound } from 'next/navigation';
import Navbar from '@/components/navigation/Navbar';
import { internalPackages, getLocalizedPackage, cities, translateDuration } from '@/lib/data';
import { getPackagesCached } from '@/lib/data-cache';
import { slugifyTitle } from '@/lib/trip-url';
import { cleanTitle } from '@/lib/text';
import { fromPriceOf } from '@/lib/pricing';
import catalogueSnapshot from '@/lib/catalogue-snapshot.json';
import { currentCatalogueAssetUrls } from '@/lib/catalogue-asset';
import { getServerLocale, localizedField } from '@/lib/serverLocale';
import { getServerCurrency, getManagedRates } from '@/lib/serverRates';
import { ratesOf } from '@/lib/rates';
import { convertFromEur, formatMoney } from '@/lib/currency';
import { detailLabel, countLabel } from '@/lib/detailLabels';
import HotelFlow from './HotelFlow';

export const dynamic = 'force-dynamic';

// Prices print in the currency the visitor picked, at the admin's rates. The
// catalogue is priced in EUR; the checkout states the EGP amount charged.

const SITE_URL = 'https://www.orluxus.com';

// A package document has no slug of its own: the readable part comes from the
// English title and a short suffix from the package id keeps two packages with
// the same title apart. The card links to /packages/<pkgId>/<slug>.
function packageSlug(pkg) {
  const base = slugifyTitle(pkg?.titleEn || pkg?.title || 'package');
  const id = String(pkg?.id || pkg?.firestoreDocId || '');
  const suffix = id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toLowerCase();
  return suffix ? `${base}-${suffix}` : base;
}

function packagePath(pkgId, pkg) {
  return `/packages/${pkgId}/${packageSlug(pkg)}`;
}

function priceOf(item) {
  const candidates = [item.price, item.economyPrice]
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (candidates.length > 0) return Math.min(...candidates);
  return null;
}

function imageOf(item) {
  const raw = item.image || (Array.isArray(item.images) ? item.images[0] : '') || '';
  // Legacy documents still hold base64 images; those never reach the page.
  if (typeof raw !== 'string' || !raw || raw.startsWith('data:')) return '/egypt_bg.webp';
  return raw;
}

function descriptionOf(item) {
  const raw = item.descriptionEn || item.tripDescriptionEn || item.description || item.tripDescription || '';
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
}

function cityNameOf(items) {
  const hotel = items.find(item => item.pkg?.isHotel)?.pkg;
  const city = cities.find(c => c.slug === hotel?.hotelCity);
  return city ? cleanTitle(city.nameEn) : '';
}

/** The package set's own name in the visitor's language, from the stored fields. */
function packageName(pkg, locale) {
  return cleanTitle(localizedField(pkg, 'name', locale) || getLocalizedPackage(pkg, locale).name || '');
}

async function loadPackageItems(id) {
  let packages;
  try {
    packages = await getPackagesCached();
  } catch (error) {
    console.error('[packages] package read failed, using snapshot:', error?.message);
    packages = currentCatalogueAssetUrls(catalogueSnapshot.packages || []);
  }
  const items = new Map();
  for (const pkg of packages || []) {
    // Written by scripts/seed-packages.mjs only for copies of city trips.
    // Exclude these from the package listings, not from city pages or storage.
    if (!pkg || pkg.deleted || pkg.seededFromTrip || String(pkg.pkgId || '') !== String(id)) continue;
    const key = String(pkg.id || pkg.firestoreDocId || '');
    if (key && !items.has(key)) items.set(key, { id: key, pkg });
  }
  return [...items.values()];
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const locale = await getServerLocale();
  const t = (key, values) => detailLabel(locale, key, values);
  const pkg = internalPackages.find((p) => p.id === id);
  if (!pkg) return { title: 'Not found | ORLUXUS' };
  const items = await loadPackageItems(id);
  const name = packageName(pkg, locale) || cleanTitle(id);
  const cityName = cityNameOf(items);
  const isEmptyMeta = items.length === 0;
  const count = countLabel(locale, items.length, 'package');
  const title = isEmptyMeta
    ? `${name} | ORLUXUS`
    : `${name}${cityName ? ` in ${cityName}` : ''}: ${count} | ORLUXUS`;
  const description = isEmptyMeta
    ? `${name}, ${t('curatedBy')}.`
    : `${name}: ${t(cityName ? 'summaryCity' : 'summary', { count, city: cityName, eachWith: t('eachWith') })}`;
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
  const locale = await getServerLocale();
  const t = (key, values) => detailLabel(locale, key, values);
  // Prices print in the currency the visitor picked, at the admin's rates. The
  // catalogue is priced in EUR; the checkout states the EGP amount charged.
  const displayCurrency = await getServerCurrency();
  const displayRates = ratesOf(await getManagedRates());
  const moneyFromPrice = (amountEur) => formatMoney(convertFromEur(amountEur, displayCurrency, displayRates), displayCurrency);
  const pkg = internalPackages.find((p) => p.id === id);
  if (!pkg) notFound();

  // The Hotels category keeps its search-and-stay flow. Everything else is a
  // list of the trips in the set.
  if (id === 'relaxation') return <HotelFlow id={id} />;

  const items = await loadPackageItems(id);

  const name = packageName(pkg, locale) || cleanTitle(id);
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
            <Link href="/">{t('home')}</Link>
            <span> / </span>
            {/* There is no /packages index page; a link here 404s. */}
            <span>{t('packages')}</span>
            <span> / </span>
            <span style={{ color: 'var(--text-secondary)' }}>{name}</span>
          </nav>
          <span style={{ color: 'var(--gold-600)', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase', fontSize: '0.72rem' }}>
            {cityName ? t('curatedByIn', { city: cityName }) : t('curatedBy')}
          </span>
          <h1 style={{ fontFamily: 'var(--font-title)', fontSize: 'clamp(1.9rem, 4vw, 2.8rem)', margin: '0.5rem 0 0.75rem', color: 'var(--text-primary)' }}>
            {name}
          </h1>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '720px', lineHeight: 1.7, margin: 0 }}>
            {isEmpty
              ? t('nothingListed')
              : t(cityName ? 'summaryCity' : 'summary', { count: countLabel(locale, items.length, 'package'), city: cityName, eachWith: t('eachWith') })}
          </p>
        </div>
      </header>

      {!isEmpty && <section className="container">
        <div className="card-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 'var(--space-lg)' }}>
          {items.map((item) => {
            const source = item.pkg;
            const price = priceOf(source);
            const duration = translateDuration(source, locale);
            const image = imageOf(source);
            const title = cleanTitle(localizedField(source, 'title', locale) || source.titleEn || source.title || '');
            const cardText = localizedField(source, 'description', locale) || descriptionOf(source);
            const body = (
              <>
                <div style={{ position: 'relative', width: '100%', aspectRatio: '4 / 3', background: 'var(--bg-tertiary)' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image} alt={title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>
                    {duration}
                  </span>
                  <span style={{ fontFamily: 'var(--font-title)', fontSize: '1.02rem', lineHeight: 1.3, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {title}
                  </span>
                  {cardText ? (
                    <span style={{ fontSize: '0.85rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                      {cardText.slice(0, 220)}{cardText.length > 220 ? '…' : ''}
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
                          {cleanTitle(localizedField(room, 'name', locale) || room.nameEn || room.nameAr || t('room'))}
                          {Number(room.priceDouble) > 0 ? ` · ${moneyFromPrice(Number(room.priceDouble))} ${t('perNightShort')}` : ''}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {(() => {
                    // One number, and it is bookable: the cheapest price this
                    // record sells at, whether that is its own price or its
                    // cheapest room rate. The stored showcase price is not shown.
                    const fromPrice = fromPriceOf({ record: source });
                    if (!fromPrice) return null;
                    return (
                      <span style={{ marginTop: 'auto', paddingTop: '6px', color: 'var(--emerald-600)', fontWeight: 800, fontSize: '1.05rem' }}>
                        {t('fromPrice', { price: moneyFromPrice(fromPrice) })}
                      </span>
                    );
                  })()}

                  <span
                    style={{
                      marginTop: '10px',
                      display: 'block',
                      textAlign: 'center',
                      background: 'rgba(201,162,39,0.08)',
                      border: '1px solid rgba(201,162,39,0.4)',
                      color: 'var(--gold-600)',
                      fontSize: '0.8rem',
                      fontWeight: '700',
                      letterSpacing: '0.3px',
                      padding: '7px 14px',
                      borderRadius: '8px',
                    }}
                  >
                    {'\u{1F50D}'} {t('viewDetails')}
                  </span>
                </div>
              </>
            );
            return (
              <Link key={item.id} href={packagePath(id, source)} style={cardStyle}>
                {body}
              </Link>
            );
          })}
        </div>
      </section>}
    </main>
  );
}
