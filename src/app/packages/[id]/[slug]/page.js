import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import Navbar from '@/components/navigation/Navbar';
import PackageMedia from './PackageMedia';
import RichText from '@/components/RichText';
import { internalPackages, getLocalizedPackage, translateDuration } from '@/lib/data';
import { getPackagesCached, getTripsCached } from '@/lib/data-cache';
import { tripPath, slugifyTitle } from '@/lib/trip-url';
import { cleanTitle } from '@/lib/text';
import { hasRealRoomRates, lowestRoomRate } from '@/lib/rooms';
import { priceStay, lowestNightlyPrice, todayIn } from '@/lib/hotelPricing';
import catalogueSnapshot from '@/lib/catalogue-snapshot.json';
import { currentCatalogueAssetUrls } from '@/lib/catalogue-asset';
import { getServerLocale, localizedField } from '@/lib/serverLocale';
import { getServerCurrency, getManagedRates } from '@/lib/serverRates';
import { ratesOf } from '@/lib/rates';
import { convertFromEur, formatMoney } from '@/lib/currency';
import { detailLabel, countLabel } from '@/lib/detailLabels';

export const dynamic = 'force-dynamic';

const SITE_URL = 'https://www.orluxus.com';

// A package created in the admin panel is a product with no page of its own:
// the card on /packages/<pkgId> was a plain div, so it could not be opened or
// booked. This is that product page. A package that is only a copy of a trip
// already has a product page (the trip page), so this route sends visitors
// there instead of publishing a second page for the same product.

function packageSlug(pkg) {
  const base = slugifyTitle(pkg?.titleEn || pkg?.title || 'package');
  const id = String(pkg?.id || pkg?.firestoreDocId || '');
  const suffix = id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toLowerCase();
  return suffix ? `${base}-${suffix}` : base;
}

function priceOf(item) {
  const candidates = [item.price, item.economyPrice]
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (candidates.length > 0) return Math.min(...candidates);
  return null;
}

function imageOf(item) {
  // No stock photo: a package without an image shows no image, rather than a
  // picture of something that is not in the package.
  const raw = item.image || (Array.isArray(item.images) ? item.images[0] : '') || '';
  if (typeof raw !== 'string' || !raw || raw.startsWith('data:')) return '';
  return raw;
}

function descriptionOf(item) {
  const raw = item.descriptionEn || item.tripDescriptionEn || item.description || item.tripDescription || '';
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
}

function roomsOf(pkg) {
  return Array.isArray(pkg?.hotelRooms) ? pkg.hotelRooms.filter(Boolean) : [];
}

function nightsOf(pkg) {
  const explicit = Number(pkg?.hotelNights || pkg?.nights);
  if (Number.isFinite(explicit) && explicit > 0) return Math.floor(explicit);
  const match = String(pkg?.duration || '').match(/(\d+)\s*night/i);
  if (match) {
    const n = Number(match[1]);
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
  }
  return 1;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** A calendar day N days after another, as 'YYYY-MM-DD'. */
function addDays(day, count) {
  const ts = Date.parse(`${day}T00:00:00Z`);
  return new Date(ts + count * DAY_MS).toISOString().slice(0, 10);
}

async function loadItem(pkgId, slug) {
  // Same tagged reads as the package page, and the same snapshot fallback only
  // when the cached read itself fails.
  const [pkgsRes, tripsRes] = await Promise.allSettled([getPackagesCached(), getTripsCached()]);
  const allPackages = pkgsRes.status === 'fulfilled' && Array.isArray(pkgsRes.value)
    ? pkgsRes.value
    : (currentCatalogueAssetUrls(catalogueSnapshot.packages || []));
  const trips = tripsRes.status === 'fulfilled' && Array.isArray(tripsRes.value)
    ? tripsRes.value
    : (currentCatalogueAssetUrls(catalogueSnapshot.trips || []));
  const byId = new Map();
  trips.forEach((t) => { if (t && t.id) byId.set(String(t.id), t); });

  const candidates = (allPackages || []).filter((p) => p && !p.deleted && String(p.pkgId || '') === String(pkgId));
  for (const p of candidates) {
    const sourceId = p.seededFromTrip || p.tripId || p.sourceTripId;
    if (sourceId) {
      const trip = byId.get(String(sourceId));
      if (!trip || trip.deleted) continue;
      if (String(slug) === packageSlug(trip)) return { kind: 'trip', trip, pkgId };
      continue;
    }
    if (String(slug) === packageSlug(p)) return { kind: 'package', pkg: p, pkgId };
  }
  return null;
}

export async function generateMetadata({ params }) {
  const { id, slug } = await params;
  const locale = await getServerLocale();
  const t = (key, values) => detailLabel(locale, key, values);
  const category = internalPackages.find((p) => p.id === id);
  const found = category ? await loadItem(id, slug) : null;
  if (!category || !found) {
    return { title: 'Not found | ORLUXUS', robots: { index: false, follow: true } };
  }
  const source = found.kind === 'trip' ? found.trip : found.pkg;
  const name = cleanTitle(localizedField(source, 'title', locale) || source.titleEn || source.title || '')
    || cleanTitle(localizedField(category, 'name', locale) || getLocalizedPackage(category, locale).name || id);
  const canonical = `${SITE_URL}/packages/${id}/${slug}`;
  const description = (localizedField(source, 'description', locale) || descriptionOf(source) || `${name}, ${t('curatedBy')}.`).slice(0, 300);
  const image = imageOf(source);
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
  const locale = await getServerLocale();
  // Every price on this page prints in the currency the visitor picked, at the
  // admin's rates: the headline, the per-night sentence, the stay total and each
  // room row. The catalogue is priced in EUR; the checkout states the EGP charge.
  const displayCurrency = await getServerCurrency();
  const displayRates = ratesOf(await getManagedRates());
  const money = (amountEur) => formatMoney(convertFromEur(amountEur, displayCurrency, displayRates), displayCurrency);
  const t = (key, values) => detailLabel(locale, key, values);
  const query = (await searchParams) || {};
  const category = internalPackages.find((p) => p.id === id);
  if (!category) notFound();

  const found = await loadItem(id, slug);
  if (!found) notFound();
  if (found.kind === 'trip') redirect(tripPath(found.trip));

  const pkg = found.pkg;
  const name = cleanTitle(localizedField(pkg, 'title', locale) || pkg.titleEn || pkg.title || '');
  const categoryName = cleanTitle(localizedField(category, 'name', locale) || getLocalizedPackage(category, locale).name || id);
  const canonicalPath = `/packages/${id}/${packageSlug(pkg)}`;

  const rooms = roomsOf(pkg);
  const isHotel = pkg.isHotel === true && !['nile-cruise', 'beach'].includes(id);
  // Only a room category with a real rate is a room option. The admin used to
  // write a list of empty room categories into every new package, and the page
  // then offered "Standard Room / Deluxe Room / Sea View Suite" on packages
  // that have nothing to do with rooms.
  const pricedRooms = hasRealRoomRates(rooms);
  // A Relaxation & Cultural package sells a programme, not room categories: a
  // seeded record can still carry hotelRooms, and the list then reads as if the
  // package were priced by room. Room rows stay for the categories that sell
  // rooms, and for a product that really is priced by room.
  const showRooms = pricedRooms && !(id === 'relaxation-cultural' && !isHotel);
  const nights = nightsOf(pkg);
  const roomParam = String(query.room || '');
  const room = rooms.find((r) => String(r.id) === roomParam) || rooms[0] || null;
  const occParam = String(query.occupancy || '').toLowerCase();
  const occupancy = ['single', 'double', 'triple'].includes(occParam) ? occParam : 'double';
  // A hotel is priced by its calendar, so the page prices the same stay it hands
  // to the checkout: one night from tomorrow, then the package's own night count.
  const stayFrom = isHotel ? addDays(todayIn(), 1) : null;
  const stayTo = isHotel ? addDays(stayFrom, nights) : null;
  const stayQuote = isHotel
    ? priceStay({ record: pkg, roomId: room?.id, checkIn: stayFrom, checkOut: stayTo, occupancy })
    : null;
  // "From" is the cheapest night this room can really be sold at, so an offer
  // that makes a high season cheaper than the low season is visible here.
  const nightly = isHotel
    ? lowestNightlyPrice({ record: pkg, roomId: room?.id, occupancy, today: todayIn() })
    : 0;
  const ownPrice = priceOf(pkg);
  // A package with no price of its own but with priced room categories sells at
  // its cheapest room rate, so that is the number the page shows.
  const roomOnlyNightly = !isHotel && !ownPrice && pricedRooms ? lowestRoomRate(rooms) : 0;
  // The total the guest will be charged, tax included: the checkout states the
  // same figure for the same dates, so the page cannot promise a different one.
  const total = isHotel
    ? (stayQuote?.ok ? Math.round(stayQuote.finalTotal * 1.14 * 100) / 100 : null)
    : ownPrice;
  const duration = translateDuration(pkg, locale);
  const image = imageOf(pkg);
  const description = localizedField(pkg, 'description', locale) || descriptionOf(pkg);

  const bookParams = new URLSearchParams();
  bookParams.set('type', isHotel ? 'hotel' : 'package');
  bookParams.set('itemId', String(pkg.id || pkg.firestoreDocId || ''));
  bookParams.set('category', isHotel ? 'hotels' : 'packages');
  if (isHotel) {
    bookParams.set('tier', String(room?.id || ''));
    bookParams.set('occupancy', occupancy);
    bookParams.set('nights', String(nights));
    if (stayFrom && stayTo) {
      bookParams.set('checkIn', stayFrom);
      bookParams.set('checkOut', stayTo);
    }
  }
  // The days this package may be booked on, as the operator set them.
  if (Array.isArray(pkg.availableDays) && pkg.availableDays.length) bookParams.set('availDays', pkg.availableDays.join(','));
  if (Array.isArray(pkg.availableDates) && pkg.availableDates.length) bookParams.set('availDates', pkg.availableDates.join(','));
  if (pkg.stopSale && pkg.stopSale.on === true) {
    bookParams.set('stopOn', '1');
    if (pkg.stopSale.from) bookParams.set('stopFrom', pkg.stopSale.from);
    if (pkg.stopSale.to) bookParams.set('stopTo', pkg.stopSale.to);
  }
  bookParams.set('section', categoryName);
  if (duration) bookParams.set('duration', duration);
  if (name) bookParams.set('titleEn', name);
  if (pkg.titleAr) bookParams.set('titleAr', pkg.titleAr);
  const bookHref = `/checkout?${bookParams.toString()}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    description: description || `${name}, ${t('curatedBy')}.`,
    image: image.startsWith('http') ? image : `${SITE_URL}${image}`,
    brand: { '@type': 'Brand', name: 'ORLUXUS' },
    url: `${SITE_URL}${canonicalPath}`,
    // No availability claim: the catalogue does not publish stock, so the
    // structured data carries the price only.
    ...(total ? { offers: { '@type': 'Offer', price: String(total), priceCurrency: 'EUR', url: `${SITE_URL}${canonicalPath}` } } : {}),
  };

  const panel = {
    background: 'var(--surface-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: 'var(--radius-md)',
    boxShadow: 'var(--shadow-sm)',
  };

  // The facts row under the price card. Every pill is a value the record
  // already carries: the operator's duration, his child and infant prices.
  // Nothing is written for this row, and nothing that the card already states
  // (the night count, the stay total) is repeated here.
  const factPills = [
    duration || '',
    Number(pkg.childPrice) > 0 ? t('childPrice', { price: money(Number(pkg.childPrice)) }) : '',
    Number(pkg.infantPrice) > 0 ? t('infantPrice', { price: money(Number(pkg.infantPrice)) }) : '',
  ].filter(Boolean);
  const factPillStyle = {
    display: 'inline-block',
    fontSize: '0.72rem',
    fontWeight: 500,
    color: 'var(--text-secondary)',
    background: 'var(--bg-secondary, #fff)',
    border: '1px solid var(--border-medium)',
    borderRadius: '999px',
    padding: '5px 10px',
    whiteSpace: 'nowrap',
    marginRight: '6px',
    marginBottom: '6px',
  };

  return (
    <main style={{ minHeight: '100vh', background: 'var(--bg-primary)', paddingBottom: '4rem' }}>
      <Navbar />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <header style={{ paddingTop: 'calc(var(--nav-height) + 2.5rem)', paddingBottom: '1.25rem' }}>
        <div className="container">
          <nav aria-label="Breadcrumb" style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)' }}>
            <Link href="/">{t('home')}</Link>
            <span> / </span>
            <Link href={`/packages/${id}`}>{categoryName}</Link>
            <span> / </span>
            <span style={{ color: 'var(--text-secondary)' }}>{name}</span>
          </nav>
        </div>
      </header>

      <section className="container">
        {/* The same opening the trip page has: the section as a kicker above the
            title, then the title, then the price card beside the photo. */}
        <p style={{ margin: '0 0 0.4rem', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--gold-600, #9E7B14)' }}>
          {categoryName}
        </p>
        <h1 style={{ fontFamily: 'var(--font-title)', fontSize: 'clamp(1.9rem, 4vw, 2.6rem)', margin: '0 0 1.1rem', color: 'var(--text-primary)' }}>
          {name}
        </h1>

        <div className="pkg-layout">
          <div style={{ ...panel, overflow: 'hidden' }}>
            {/* Hero image plus the same play button and video section the trip
                page uses, from the fields the admin form already saves. Renders
                nothing extra when the package has no video. */}
            <PackageMedia image={image} name={name} videoUrl={pkg.videoUrl} videos={pkg.videos} />
          </div>

          <aside className="pkg-rail" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="trip-rail-card" style={{ padding: '20px 18px' }}>
            {(isHotel ? nightly : (total || roomOnlyNightly)) ? (
              <>
                {(() => {
                  // A per-night price is one sentence ("от €100 за ночь", "ab €100
                  // pro Nacht"), not a heading glued to a number and a suffix: in
                  // Russian the fragments read as broken grammar.
                  const perNight = isHotel || (!total && roomOnlyNightly > 0);
                  const amount = isHotel ? nightly : (total || roomOnlyNightly);
                  if (perNight) {
                    return (
                      <div style={{ fontFamily: 'var(--font-title)', fontSize: '1.55rem', fontWeight: 800, color: 'var(--emerald-600)', margin: '0.35rem 0 0.9rem', lineHeight: 1.25 }}>
                        {t('perNightFrom', { price: money(amount) })}
                      </div>
                    );
                  }
                  return (
                    <>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>
                        {t('price')}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', margin: '0.35rem 0 0.9rem' }}>
                        <span style={{ fontFamily: 'var(--font-title)', fontSize: '2rem', fontWeight: 800, color: 'var(--emerald-600)' }}>
                          {money(amount)}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </>
            ) : null}

            {isHotel ? (
              <p style={{ margin: '0 0 0.9rem', color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.92rem' }}>
                {countLabel(locale, nights, 'night')}{total ? ` · ${t('totalOf', { total: money(total) })}` : ''}
              </p>
            ) : null}

            {showRooms ? (
              <div style={{ marginBottom: '1rem' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{isHotel ? t('chooseRoom') : t('roomOptions')}</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                  {rooms.map((r) => {
                    const active = isHotel && String(r.id) === String(room?.id);
                    const label = cleanTitle(localizedField(r, 'name', locale) || r.nameEn || r.nameAr || '');
                    // A package that sells by the room shows each room's own
                    // rate, resolved with the same helper the from-price uses
                    // (lowestRoomRate), so the cheapest room always equals it.
                    const nightlyPrice = isHotel
                      ? lowestNightlyPrice({ record: pkg, roomId: r.id, occupancy, today: todayIn() })
                      : lowestRoomRate([r]);
                    const roomNote = cleanTitle(localizedField(r, 'description', locale) || r.descriptionEn || '');
                    const content = (
                      <>
                        <span style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          {label ? <span>{label}</span> : null}
                          {roomNote && (!nightlyPrice || !isHotel) ? (
                            <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>{roomNote}</span>
                          ) : null}
                        </span>
                        {nightlyPrice ? (
                          <span style={{ color: 'var(--emerald-600)', fontWeight: 700, whiteSpace: 'nowrap' }}>{`${money(nightlyPrice)} ${t('perNightShort')}`}</span>
                        ) : null}
                      </>
                    );
                    const rowStyle = {
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)',
                      border: `1px solid ${active ? 'var(--gold-500)' : 'var(--border-subtle)'}`,
                      background: active ? 'rgba(212,175,55,0.08)' : 'transparent',
                      textDecoration: 'none',
                      color: 'var(--text-primary)',
                      fontSize: '0.86rem',
                    };
                    return isHotel ? (
                      <Link key={String(r.id || label)} href={`${canonicalPath}?room=${encodeURIComponent(String(r.id || ''))}&occupancy=${occupancy}`} style={rowStyle}>
                        {content}
                      </Link>
                    ) : (
                      <div key={String(r.id || label)} style={rowStyle}>{content}</div>
                    );
                  })}
                </div>
                {isHotel ? (
                  <div style={{ display: 'flex', gap: '6px', marginTop: '10px', flexWrap: 'wrap' }}>
                    {['single', 'double', 'triple'].map((occ) => (
                      <Link
                        key={occ}
                        href={`${canonicalPath}?room=${encodeURIComponent(String(room?.id || ''))}&occupancy=${occ}`}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '9999px',
                          border: `1px solid ${occ === occupancy ? 'var(--gold-500)' : 'var(--border-subtle)'}`,
                          background: occ === occupancy ? 'rgba(212,175,55,0.12)' : 'transparent',
                          textDecoration: 'none',
                          color: 'var(--text-primary)',
                          fontSize: '0.82rem',
                          textTransform: 'capitalize',
                        }}
                      >
                        {t(occ === 'single' ? 'occSingle' : occ === 'triple' ? 'occTriple' : 'occDouble')}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            </div>

            {factPills.length > 0 ? (
              <div style={{ margin: '2px 0' }}>
                {factPills.map((pill) => (
                  <span key={pill} style={factPillStyle}>{pill}</span>
                ))}
              </div>
            ) : null}

            {(isHotel ? nightly : total) ? (
              <Link
                href={bookHref}
                className="btn btn-primary"
                style={{ display: 'block', width: '100%', textAlign: 'center', padding: '0.9rem 1rem' }}
              >
                {t('bookThisPackage')}
              </Link>
            ) : null}
          </aside>
        </div>

        {description ? (
          <section style={{ ...panel, padding: '20px 22px 26px', marginTop: 'var(--space-lg)' }}>
            <RichText content={description} prose />
          </section>
        ) : null}
      </section>
    </main>
  );
}
