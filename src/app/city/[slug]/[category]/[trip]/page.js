import NaturalImage from '@/components/NaturalImage';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cities, getCategoryName, getTripTiers, displayDuration } from '@/lib/data';
import { getTripsCached, getSettingsCached, withFallback } from '@/lib/data-cache';
import { findTripBySlug, tripPath, tripPageOutcome } from '@/lib/trip-url';
import Navbar from '@/components/navigation/Navbar';
import GroupPriceGrid from '@/components/GroupPriceGrid';
import RichText from '@/components/RichText';
import { cleanTitle, tripTierExcerpt, plainText } from '@/lib/text';
import { fromPriceOf, unitPriceFor } from '@/lib/pricing';
import { storedPriceLadder } from '@/lib/personPricing';
import { normalizeGroupPricing, lowestGroupRate } from '@/lib/groupPricing';
import { getServerLocale, localizedField } from '@/lib/serverLocale';
import { tripDescriptionSource, tripDescriptionText } from '@/lib/tripDescription';
import { getServerCurrency, getManagedRates } from '@/lib/serverRates';
import { ratesOf } from '@/lib/rates';
import { convertFromEur, formatMoney } from '@/lib/currency';
import { detailLabel, cityNameFor, categoryInCityLabel, personLabel } from '@/lib/detailLabels';

// Places, not products: no price, no offer, no booking handoff.
const VENUE_CATEGORIES = new Set(['restaurants', 'cafes']);

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';

async function loadTrip(slug, category, tripSlugParam) {
  let trips = [];
  let stale = false;
  try {
    // The same fallback the home page and the sitemap use: when the catalogue
    // read fails (Firestore quota, a cold instance) the deployment snapshot is
    // served, so a real trip page keeps answering instead of 404ing for a
    // visitor. A bare read here turned every trip page into a 404 in exactly
    // the outage the snapshot exists for.
    const catalogue = await withFallback('trips', () => getTripsCached());
    trips = Array.isArray(catalogue?.data) ? catalogue.data : [];
    stale = Boolean(catalogue?.stale);
  } catch (err) {
    console.warn('[trip page] catalogue unavailable:', err?.message || err);
    return { trips: [], trip: null, stale: true };
  }
  const inCity = (trips || []).filter(
    (t) => String(t?.slug || t?.citySlug || '') === String(slug) && String(t?.category || t?.catId || '') === String(category)
  );
  return { trips: inCity, trip: findTripBySlug(inCity, tripSlugParam), stale };
}

function absoluteImage(image) {
  if (!image || typeof image !== 'string') return `${SITE_URL}/og-image.jpg`;
  if (image.startsWith('data:')) return `${SITE_URL}/og-image.jpg`;
  if (image.startsWith('http')) return image;
  return `${SITE_URL}${image.startsWith('/') ? '' : '/'}${image}`;
}

export async function generateMetadata({ params }) {
  const { slug, category, trip: tripSlugParam } = await params;
  const city = cities.find((c) => c.slug === slug);
  const { trip, stale } = await loadTrip(slug, category, tripSlugParam);
  const outcome = tripPageOutcome({ trip, stale });
  // 404 from here, not from the component: the status has to be decided before
  // the response starts streaming, or an unknown trip answers 200 with a soft 404.
  // A failed read is not a 404: the trip may exist, so it stays out of the index
  // instead of being reported as permanently gone.
  if (outcome === 'unavailable') {
    return {
      title: 'Trip temporarily unavailable | ORLUXUS',
      description: 'This trip page could not be loaded just now. Please try again in a moment.',
      robots: { index: false, follow: false },
    };
  }
  if (outcome === 'missing') notFound();

  const locale = await getServerLocale();
  const cityName = cityNameFor(city, locale) || slug;
  const title = cleanTitle(trip.titleEn || trip.title || 'Trip');
  // Restaurants and cafes are places, not products: the stored 1 is a
  // placeholder, not a price, so it never appears in a title or description.
  const isVenue = VENUE_CATEGORIES.has(String(category || '').toLowerCase());
  const tiers = getTripTiers(trip);
  // The "from" price in the title is the first person's price in the cheapest
  // category: the same number the listing card carries. The per-person ladder
  // is stated on the page itself.
  const fromPrice = fromPriceOf({ tiers, record: trip });
  const canonical = `${SITE_URL}/city/${slug}/${category}/${tripSlugParam}`;
  // The description the visitor reads: his own stored text, in their language,
  // including a record whose text lives only in the category description box.
  // Plain words here, because a meta description cannot carry markup.
  const description = (tripDescriptionText(trip, locale, { tierId: 'economy' })
    || `Book ${title} in ${cityName} with ORLUXUS.`).slice(0, 158);
  const pageTitle = !isVenue && Number.isFinite(fromPrice) && fromPrice > 0
    ? `${title} in ${cityName} from €${fromPrice} | ORLUXUS`
    : `${title} in ${cityName} | ORLUXUS`;

  return {
    title: pageTitle,
    description,
    metadataBase: new URL(SITE_URL),
    alternates: { canonical, languages: { en: canonical, 'x-default': canonical } },
    openGraph: {
      title: pageTitle,
      description,
      url: canonical,
      siteName: 'ORLUXUS',
      images: [{ url: absoluteImage((Array.isArray(trip.images) && trip.images[0]) || trip.image), width: 1200, height: 630, alt: title }],
      type: 'article',
    },
    twitter: { card: 'summary_large_image', title: pageTitle, description, images: [absoluteImage(trip.image)] },
    robots: { index: true, follow: true },
  };
}

export default async function TripPage({ params, searchParams }) {
  const { slug, category, trip: tripSlugParam } = await params;
  const city = cities.find((c) => c.slug === slug);
  if (!city) notFound();

  const catInfo = city.categories?.find((c) => c.id === category);
  if (!catInfo) notFound();

  const { trip, trips, stale } = await loadTrip(slug, category, tripSlugParam);
  const outcome = tripPageOutcome({ trip, stale });
  if (outcome === 'missing') notFound();

  if (outcome === 'unavailable') {
    // The catalogue could not be read and the snapshot does not hold this trip.
    // It may well exist, so say "not right now" rather than "gone".
    const retryHref = `/city/${slug}/${category}/${tripSlugParam}`;
    return (
      <main style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '64px 24px' }}>
        <div style={{ maxWidth: '520px', textAlign: 'center' }}>
          <p style={{ color: 'var(--gold-500, #C59B27)', letterSpacing: '2px', fontSize: '12px', textTransform: 'uppercase' }}>
            ORLUXUS
          </p>
          <h1 style={{ fontSize: '26px', margin: '10px 0 12px' }}>This trip page is not loading right now</h1>
          <p style={{ color: 'var(--text-secondary, #555)', lineHeight: 1.7, marginBottom: '22px' }}>
            Something on our side is slow at the moment, so the details of this trip could not be shown.
            The trip itself has not been removed. Try again in a moment, or ask us on WhatsApp and we will
            send you the details straight away.
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <a className="btn btn-primary" href={retryHref} style={{ padding: '0.8rem 1.6rem' }}>Try again</a>
            <a className="btn btn-secondary" href="https://wa.me/201038820019" target="_blank" rel="noopener noreferrer" style={{ padding: '0.8rem 1.6rem' }}>
              Ask on WhatsApp
            </a>
          </div>
        </div>
      </main>
    );
  }

  // The visitor's language, read from the cookie the switcher writes: a server
  // component cannot see the client's language context.
  const locale = await getServerLocale();
  const t = (key, params) => detailLabel(locale, key, params);
  const cityName = cityNameFor(city, locale);
  const categoryName = getCategoryName(category, locale);
  const title = cleanTitle(localizedField(trip, 'title', locale) || trip.titleEn || trip.title || 'Trip');
  const isVenue = VENUE_CATEGORIES.has(String(category || '').toLowerCase());
  const tiers = getTripTiers(trip);
  const selectedTier = (await searchParams)?.tier;
  const tier = tiers.find((choice) => choice.id === selectedTier) || tiers[0];
  const tierName = tier?.names?.[locale] || tier?.names?.en || 'Standard';
  // The price shown is the price charged: the tier price. A stored displayPrice
  // is not a charge, so it is shown next to that price as the offer, never in
  // its place.
  // The rail's number is the checkout's number: both read lib/pricing's
  // unitPriceFor, which is what the booking route charges. Reading the stored
  // field directly here is how a page and a charge start to disagree.
  const tierUnit = isVenue ? null : unitPriceFor({ tiers, record: trip, optionId: tier?.id });
  // A venue has no price to show: the stored 1 is a placeholder.
  const price = isVenue ? 0 : (tierUnit?.price || 0);
  const duration = displayDuration(trip, locale);
  // Prices print in the currency the visitor picked with the switcher, at the
  // admin's rates. The catalogue is priced in EUR; this is display only, and the
  // checkout states the EGP amount the card is charged.
  const displayCurrency = await getServerCurrency();
  const rateTable = await getManagedRates();
  const displayRates = ratesOf(rateTable);
  const money = (amountEur) => formatMoney(convertFromEur(amountEur, displayCurrency, displayRates), displayCurrency);
  // Group pricing, when the operator turned it on for the category being shown:
  // the page states the group price and the table behind it, the same numbers
  // the checkout charges. Nothing here runs for a service without the switch,
  // and the ladder below stays the page's price for every other service.
  const groupConfig = isVenue ? null : normalizeGroupPricing(trip, tier?.id);
  const groupLowest = groupConfig ? lowestGroupRate(trip, tier?.id) : null;
  const groupBandRows = groupConfig
    ? [
        { key: 'adult', label: detailLabel(locale, 'groupBandAdults') },
        { key: 'child', label: detailLabel(locale, 'groupBandChildren') },
        { key: 'infant', label: detailLabel(locale, 'groupBandInfants') },
      ].map(({ key, label }) => {
        const band = groupConfig.bands[key];
        // A band the operator left at zero is free, not a price of zero.
        if (!band || band.mode === 'free' || (band.mode === 'fixed' && !(band.fixedPrice > 0))) {
          return { key, label, value: detailLabel(locale, 'groupFree') };
        }
        if (band.mode === 'group' && band.table.length) {
          return {
            key,
            label,
            value: band.table
              .map((row) => `${detailLabel(locale, 'groupPeople', { count: row.size })}: ${detailLabel(locale, 'groupPerPerson', { price: money(row.price) })}`)
              .join(' · '),
          };
        }
        return { key, label, value: detailLabel(locale, 'groupPerPerson', { price: money(band.fixedPrice) }) };
      })
    : [];
  // The per-person prices the operator stored for this category: 1st person at
  // the category price, the 2nd at the category's extra-person price, then each
  // price of its own list. Same numbers the checkout charges, nothing filled in.
  const personRows = isVenue ? [] : storedPriceLadder({ tier, record: trip });
  const multiPerson = personRows.length > 1;
  const priceLines = multiPerson
    ? personRows.map((row) => `${personLabel(locale, row.person)}: ${money(row.rate)}`)
    : [];
  const priceSummary = groupConfig
    ? groupBandRows.map((row) => `${row.label}: ${row.value}`).join(' · ')
    : priceLines.length
      ? priceLines.join(' · ')
      : (price > 0 ? `${money(price)} ${t('perPerson')}` : '');
  const description = tripDescriptionSource(trip, locale, { tierId: tier?.id });
  const meetingPoint = trip.locationUrl || '';
  const extras = Array.isArray(trip.specialRequests) ? trip.specialRequests : [];
  const paidAddonIds = Array.isArray(trip.allowedAddons) ? trip.allowedAddons : [];
  // The extras the operator ticked for this service, named as the admin names
  // them. An extra whose id no longer exists in the settings list is dropped
  // rather than printed as a code.
  let extraNames = [];
  let paidAddonNames = [];
  if (extras.length || paidAddonIds.length) {
    try {
      const { settings } = await getSettingsCached();
      const catalogue = Array.isArray(settings?.specialRequestsList) ? settings.specialRequestsList : [];
      extraNames = extras.map((entry) => {
        const match = catalogue.find((req) => req && (req.id === entry || req.labelEn === entry || req.labelAr === entry));
        if (!match) return typeof entry === 'string' && /\s/.test(entry) ? entry : null;
        return locale === 'ar' ? (match.labelAr || match.labelEn) : (match.labelEn || match.labelAr);
      }).filter(Boolean);
      // The paid extras the operator ticked for this service, from the same list
      // the checkout charges from.
      const paidCatalogue = Array.isArray(settings?.checkoutAddons) ? settings.checkoutAddons : [];
      paidAddonNames = paidAddonIds.map((id) => {
        const match = paidCatalogue.find((addon) => addon && String(addon.id) === String(id));
        if (!match) return null;
        return locale === 'ar' ? (match.nameAr || match.nameEn) : (match.nameEn || match.nameAr);
      }).filter(Boolean);
    } catch (err) {
      console.warn('[trip page] extras list unavailable:', err?.message || err);
      extraNames = [];
      paidAddonNames = [];
    }
  }
  // The days the operator set for this service, from the admin record. A record
  // with no stored days states nothing: the page never claims a service runs
  // every day on its own.
  const availableDays = (Array.isArray(trip.availableDays) ? trip.availableDays : [])
    .map((day) => Number(day))
    .filter((day) => day >= 1 && day <= 7);
  const weekDayName = (day) => new Intl.DateTimeFormat(locale || 'en', { weekday: 'long' }).format(new Date(2024, 0, day));
  const availabilityText = availableDays.length
    ? (new Set(availableDays).size === 7
      ? t('everyDay')
      : [...new Set(availableDays)].sort((a, b) => a - b).map(weekDayName).join(', '))
    : '';
  const includedNames = [...paidAddonNames, ...extraNames];
  // The FAQ answers are the operator's own stored details: his prices, his
  // duration, the extras he ticked and the description he typed. A question with
  // no stored answer is not asked at all.
  const descriptionText = plainText(description, 320);
  // Largest rendition first. `trip.image` is the 600px card variant; the gallery
  // entries are the full-size ones (up to 1600px). The hero used to open with the
  // card variant and was then stretched across the page, which is why the gallery
  // looked degraded. The card variant stays as a fallback when there is no
  // gallery image, and nothing is re-encoded.
  const gallerySources = [
    ...(Array.isArray(trip.images) ? trip.images : []),
    trip.image,
  ];
  const images = [...new Set(gallerySources)]
    .filter((i) => typeof i === 'string' && i && !i.startsWith('data:'))
    .slice(0, 4);

  const faqs = [];
  if (duration) {
    faqs.push({ q: t('faqDurationQ', { title }), a: t('faqDurationA', { duration }) });
  }
  if (price > 0) {
    faqs.push({ q: t('faqPriceQ', { title }), a: priceSummary });
  }
  if (includedNames.length) {
    faqs.push({ q: t('faqIncludedQ', { title }), a: includedNames.join(' · ') });
  }
  if (descriptionText) {
    faqs.push({ q: t('faqDetailsQ', { title }), a: descriptionText });
  }
  if (meetingPoint) {
    faqs.push({ q: t('faqMeetingQ', { title }), a: t('faqMeetingA') });
  }

  const checkoutParams = new URLSearchParams({
    tripId: String(trip.id || ''),
    price: String(groupConfig ? (groupLowest || price) : price),
    titleEn: title,
    titleAr: trip.titleAr || title,
    type: 'trip',
    city: cityName,
    category,
    tier: tier?.id || 'economy',
    tierDesc: tiers.length > 1 ? tripTierExcerpt(trip, tier?.id) : '',
    childPrice: String(tier?.childPrice ?? trip.childPrice ?? 0),
    infantPrice: String(tier?.infantPrice ?? trip.infantPrice ?? 0),
    childPrice2: String(tier?.childPrice2 ?? trip.childPrice2 ?? ''),
    extraPersonTiers: JSON.stringify(trip.extraPersonTiers || []),
    additionalPersonPrice: String(tier?.additionalPersonPrice ?? trip.additionalPersonPrice ?? 0),
    allowedRequests: JSON.stringify(extras),
    // The paid extras the operator ticked for this service.
    allowedAddons: JSON.stringify(paidAddonIds),
    // The days this service may be booked on, so the checkout can refuse a closed
    // day before the customer reaches payment.
    availDays: availableDays.join(','),
    availDates: (Array.isArray(trip.availableDates) ? trip.availableDates : []).join(','),
    stopOn: trip.stopSale?.on === true ? '1' : '0',
    stopFrom: trip.stopSale?.from || '',
    stopTo: trip.stopSale?.to || '',
    policy: trip.customCancellationPolicy || '',
  });
  const checkoutHref = `/checkout?${checkoutParams.toString()}`;

  const breadcrumbJson = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: cityName, item: `${SITE_URL}/city/${slug}` },
      { '@type': 'ListItem', position: 3, name: categoryName, item: `${SITE_URL}/city/${slug}/${category}` },
      { '@type': 'ListItem', position: 4, name: title, item: `${SITE_URL}/city/${slug}/${category}/${tripSlugParam}` },
    ],
  };
  const faqJson = faqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  } : null;

  // The small facts line under the price card, and the one-line note under the
  // button. Every value is one the page already holds: the operator's duration,
  // his availability, his group limit, his child and infant prices. Nothing new
  // is written for this line.
  const railPill = {
    display: 'inline-block', fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-secondary)',
    background: 'var(--bg-secondary, #fff)', border: '1px solid var(--border-medium)',
    borderRadius: '999px', padding: '5px 10px', whiteSpace: 'nowrap',
    marginRight: '6px', marginBottom: '6px',
  };
  const railFacts = (duration || availabilityText || (!groupConfig && (tier?.childPrice > 0 || tier?.infantPrice > 0))) ? (
    <div style={{ margin: '0.9rem 0' }}>
      {duration && <span style={railPill}>{duration}</span>}
      {availabilityText && <span style={railPill}>{availabilityText}</span>}
      {!groupConfig && tier?.childPrice > 0 && <span style={railPill}>{t('childPrice', { price: money(tier.childPrice) })}</span>}
      {!groupConfig && tier?.infantPrice > 0 && <span style={railPill}>{t('infantPrice', { price: money(tier.infantPrice) })}</span>}
    </div>
  ) : null;
  const railNote = groupConfig ? (
    <p style={{ margin: '0.6rem 0 0', fontSize: '0.72rem', color: 'var(--text-tertiary)', textAlign: 'center', lineHeight: 1.5 }}>
      {detailLabel(locale, 'groupNote')}
    </p>
  ) : trip.confirmationType === 'on-request' ? (
    <p style={{ margin: '0.6rem 0 0', fontSize: '0.72rem', color: 'var(--text-tertiary)', textAlign: 'center', lineHeight: 1.5 }}>
      Not confirmed yet: we check availability and come back to you.
    </p>
  ) : null;

  // The line under the title. It is the selected tier's own first line from the
  // record (the same excerpt the category card prints), and the operator's
  // duration when that record carries no tier text. Nothing is written here.
  const railSubtitle = (tiers.length > 1 ? tripTierExcerpt(trip, tier?.id, locale) : '') || duration || '';

  const related = trips.filter((t) => String(t.id) !== String(trip.id)).slice(0, 4);

  return (
    <main style={{ minHeight: '100vh', background: 'transparent' }}>
      <Navbar />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJson) }} />
      {faqJson && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJson) }} />}

      <div className="container" style={{ paddingTop: 'calc(var(--nav-height) + 2.5rem)', paddingBottom: '4rem' }}>
        <nav aria-label="Breadcrumb" style={{ fontSize: '0.85rem', marginBottom: '1.5rem', opacity: 0.8 }}>
          <Link href="/">{t('home')}</Link> / <Link href={`/city/${slug}`}>{cityName}</Link> /{' '}
          <Link href={`/city/${slug}/${category}`}>{categoryName}</Link>
        </nav>

        <p style={{ margin: '0 0 0.4rem', fontSize: '0.72rem', letterSpacing: '0.16em', textTransform: 'uppercase', fontWeight: 600, color: 'var(--gold-600, #9E7B14)' }}>
          {cityName} · {categoryName}
        </p>
        <h1 style={{ fontFamily: 'var(--font-title)', fontSize: 'clamp(1.9rem, 4vw, 3rem)', marginBottom: railSubtitle ? '0.4rem' : '1.5rem' }}>
          {title}
        </h1>
        {railSubtitle ? (
          <p style={{ fontSize: '0.98rem', color: 'var(--text-secondary)', lineHeight: 1.5, margin: '0 0 1.5rem' }}>{railSubtitle}</p>
        ) : null}

        {images[0] && (
          // The photo keeps its own pixels. A blurred copy of it fills the frame
          // behind, so a small upload does not leave a flat band on both sides.
          <div className="trip-hero">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="trip-hero-backdrop" src={images[0]} alt="" aria-hidden="true" />
            <div className="trip-hero-photo">
              <NaturalImage
                src={images[0]}
                alt={title}
                wrapStyle={{ background: 'transparent' }}
                style={{ maxHeight: '460px', objectFit: 'cover' }}
              />
            </div>
          </div>
        )}

        <div className="trip-layout">
          <div className="trip-main">
            {description && (
              <section style={{ marginBottom: '1.75rem' }}>
                <h2 style={{ fontSize: '1.4rem', marginBottom: '0.6rem' }}>{isVenue ? t('aboutThisPlace') : t('aboutThisTrip')}</h2>
                <RichText content={description} prose />
              </section>
            )}

            <section style={{ marginBottom: '1.75rem' }}>
              <h2 style={{ fontSize: '1.4rem', marginBottom: '0.6rem' }}>{isVenue ? t('goodToKnow') : t('priceAndWhatYouGet')}</h2>
              <ul style={{ lineHeight: 1.9, paddingLeft: '1.2rem' }}>
                {tiers.length > 1 && tierName ? (
                  <li style={{ listStyle: 'none', marginLeft: '-1.2rem', fontWeight: 700 }}>{tierName}</li>
                ) : null}
                {groupConfig ? (
                  <>
                    <li style={{ listStyle: 'none', marginLeft: '-1.2rem', fontWeight: 700 }}>{detailLabel(locale, 'groupPrice')}</li>
                    {groupBandRows.map((row) => <li key={row.key}>{row.label}: {row.value}</li>)}
                    {groupConfig.maxPerBooking > 0 && (
                      <li>{detailLabel(locale, 'groupMaxPeople', { count: groupConfig.maxPerBooking })}</li>
                    )}
                    <li>{detailLabel(locale, 'groupNote')}</li>
                  </>
                ) : (
                  <>
                    {multiPerson
                      ? priceLines.map((line) => <li key={line}>{line}</li>)
                      : (price > 0 ? <li>{`${money(price)} ${t('perPerson')}`}</li> : null)}
                    {tier?.childPrice > 0 && <li>{t('childPrice', { price: money(tier.childPrice) })}</li>}
                    {tier?.infantPrice > 0 && <li>{t('infantPrice', { price: money(tier.infantPrice) })}</li>}
                  </>
                )}
                {duration && <li>{t('duration')}: {duration}</li>}
                {availabilityText && <li>{t('availability')}: {availabilityText}</li>}
                {extraNames.length > 0
                  ? <li>{t('optionalExtrasTitle')}: {extraNames.join(' · ')}</li>
                  : (extras.length > 0 ? <li>{t('optionalExtras')}</li> : null)}
              </ul>
            </section>

            {meetingPoint && (
              <section style={{ marginBottom: '1.75rem' }}>
                <h2 style={{ fontSize: '1.4rem', marginBottom: '0.6rem' }}>{t('meetingPoint')}</h2>
                <p style={{ lineHeight: 1.8 }}>
                  <a href={meetingPoint} target="_blank" rel="noopener noreferrer">{t('openMeetingPoint')}</a>
                </p>
              </section>
            )}

            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '2.5rem' }}>
              {/* The booking handoff lives in the price rail, so it is stated once. */}
              <Link href={`/city/${slug}/${category}`} className="btn btn-secondary">{categoryInCityLabel(locale, 'seeAll', { categoryId: category, categoryName, citySlug: slug, cityName })}</Link>
            </div>

            {faqs.length > 0 && (
              <section style={{ marginBottom: '2.5rem' }}>
                <h2 style={{ fontSize: '1.4rem', marginBottom: '0.8rem' }}>{t('questionsPeopleAsk')}</h2>
                {faqs.map((f) => (
                  <div key={f.q} style={{ marginBottom: '1rem' }}>
                    <h3 style={{ fontSize: '1.05rem', marginBottom: '0.3rem' }}>{f.q}</h3>
                    <p style={{ lineHeight: 1.7 }}>{f.a}</p>
                  </div>
                ))}
              </section>
            )}

            {related.length > 0 && (
              <section>
                <h2 style={{ fontSize: '1.4rem', marginBottom: '0.8rem' }}>{categoryInCityLabel(locale, 'moreIn', { categoryId: category, categoryName, citySlug: slug, cityName })}</h2>
                <ul style={{ lineHeight: 2 }}>
                  {related.map((t) => (
                    <li key={t.id}>
                      <Link href={tripPath(t)}>{localizedField(t, 'title', locale) || t.titleEn || t.title}</Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* The price rail: the approved layout. Tier pills above the card, the
              price card with the group grid, the small facts line, the full-width
              book button and one line under it. Every number comes from the
              record; nothing here is written copy. */}
          {!isVenue && (
            <aside className="trip-rail" aria-label={t('priceAndWhatYouGet')}>
              {tiers.length > 1 && (
                <nav aria-label="Price tiers" style={{ display: 'grid', gridTemplateColumns: `repeat(${tiers.length}, minmax(0, 1fr))`, gap: '6px', marginBottom: '0.6rem' }}>
                  {tiers.map((choice) => {
                    const active = choice.id === tier?.id;
                    return (
                      <Link
                        key={choice.id}
                        href={`?tier=${encodeURIComponent(choice.id)}`}
                        aria-current={active ? 'true' : undefined}
                        style={{
                          display: 'block',
                          width: '100%',
                          textAlign: 'center',
                          padding: '8px 4px',
                          borderRadius: '999px',
                          fontSize: '0.7rem',
                          letterSpacing: 0,
                          lineHeight: 1.15,
                          fontWeight: active ? 600 : 500,
                          textDecoration: 'none',
                          whiteSpace: 'normal',
                          background: active ? 'linear-gradient(135deg, #0F2942 0%, #163A5F 100%)' : 'var(--bg-secondary, #fff)',
                          color: active ? '#fff' : 'var(--text-secondary)',
                          border: active ? '1px solid #0F2942' : '1px solid var(--border-medium)',
                          boxShadow: active ? '0 6px 16px rgba(15,41,66,0.18)' : 'none',
                        }}>
                        {choice.names?.[locale] || choice.names?.en || choice.id}
                      </Link>
                    );
                  })}
                </nav>
              )}

              {groupConfig ? (
                <GroupPriceGrid
                  locale={locale}
                  bands={groupConfig.bands}
                  maxPerBooking={groupConfig.maxPerBooking}
                  checkoutHref={checkoutHref}
                  initial={{ adults: 1, children: 0, infants: 0 }}
                  bookLabel={trip.confirmationType === 'on-request' ? 'Request to book' : t('bookThisTrip')}
                  facts={railFacts}
                  note={railNote}
                  wrapCard
                  cardClassName="trip-rail-card"
                />
              ) : (
                <>
                  <div className="trip-rail-card">
                    {price > 0 ? (
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{ fontFamily: 'var(--font-title)', fontSize: '1.8rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.1 }}>
                          {money(price)}
                        </span>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{t('perPerson')}</span>
                      </div>
                    ) : null}
                  </div>
                  {railFacts}
                  <Link href={checkoutHref} className="btn btn-primary" style={{ display: 'block', width: '100%', textAlign: 'center', padding: '0.9rem 1rem' }}>
                    {trip.confirmationType === 'on-request' ? 'Request to book' : t('bookThisTrip')}
                  </Link>
                  {railNote}
                </>
              )}

              {meetingPoint && (
                <p style={{ margin: '0.9rem 0 0', fontSize: '0.8rem', textAlign: 'center' }}>
                  <a href={meetingPoint} target="_blank" rel="noopener noreferrer">{t('openMeetingPoint')}</a>
                </p>
              )}
            </aside>
          )}

        </div>
      </div>
    </main>
  );
}
