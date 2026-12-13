import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cities, getCategoryName, getTripTiers } from '@/lib/data';
import { getTripsCached } from '@/lib/data-cache';
import { findTripBySlug, tripPath } from '@/lib/trip-url';
import Navbar from '@/components/navigation/Navbar';
import { cleanTitle, tripTierExcerpt } from '@/lib/text';
import { offerPriceOf } from '@/lib/offers';

// Places, not products: no price, no offer, no booking handoff.
const VENUE_CATEGORIES = new Set(['restaurants', 'cafes']);

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';

async function loadTrip(slug, category, tripSlugParam) {
  let trips = [];
  try {
    trips = await getTripsCached();
  } catch (err) {
    console.warn('[trip page] catalogue unavailable:', err?.message || err);
    return { trips: [], trip: null };
  }
  const inCity = (trips || []).filter(
    (t) => String(t?.slug || t?.citySlug || '') === String(slug) && String(t?.category || t?.catId || '') === String(category)
  );
  return { trips: inCity, trip: findTripBySlug(inCity, tripSlugParam) };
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
  const { trip } = await loadTrip(slug, category, tripSlugParam);
  // 404 from here, not from the component: the status has to be decided before
  // the response starts streaming, or an unknown trip answers 200 with a soft 404.
  if (!trip) notFound();

  const cityName = city?.nameEn || slug;
  const title = cleanTitle(trip.titleEn || trip.title || 'Trip');
  // Restaurants and cafes are places, not products: the stored 1 is a
  // placeholder, not a price, so it never appears in a title or description.
  const isVenue = VENUE_CATEGORIES.has(String(category || '').toLowerCase());
  const tiers = getTripTiers(trip);
  const tierPrices = tiers.map((t) => Number(t.price) || 0).filter(Boolean);
  const fromPrice = Math.min(...tierPrices);
  const canonical = `${SITE_URL}/city/${slug}/${category}/${tripSlugParam}`;
  const description = (trip.tripDescriptionEn || `Book ${title} in ${cityName} with ORLUXUS.`).slice(0, 158);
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

  const { trip, trips } = await loadTrip(slug, category, tripSlugParam);
  if (!trip) notFound();

  const cityName = city.nameEn;
  const categoryName = getCategoryName(category, 'en');
  const title = cleanTitle(trip.titleEn || trip.title || 'Trip');
  const isVenue = VENUE_CATEGORIES.has(String(category || '').toLowerCase());
  const tiers = getTripTiers(trip);
  const selectedTier = (await searchParams)?.tier;
  const tier = tiers.find((choice) => choice.id === selectedTier) || tiers[0];
  const tierName = tier?.names?.en || 'Standard';
  // The price shown is the price charged: the tier price. A stored displayPrice
  // is not a charge, so it is shown next to that price as the offer, never in
  // its place.
  const tierPrice = Number(tier?.price) || 0;
  // A venue has no price to show: the stored 1 is a placeholder.
  const price = isVenue ? 0 : tierPrice;
  const offerPrice = isVenue ? null : offerPriceOf(trip, tierPrice);
  const duration = trip.duration || '';
  const description = trip.tripDescriptionEn || '';
  const meetingPoint = trip.locationUrl || '';
  const extras = Array.isArray(trip.specialRequests) ? trip.specialRequests : [];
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
    faqs.push({
      q: `How long does ${title} take?`,
      a: `It runs for ${duration}. Pickup and drop-off are confirmed with you before you pay.`,
    });
  }
  if (price > 0) {
    faqs.push({
      q: `How much does ${title} cost?`,
      a: `The ${tierName.toLowerCase()} price is €${price} per person. Child and infant prices, where the operator offers them, are shown at checkout before payment.`,
    });
  }
  if (meetingPoint) {
    faqs.push({
      q: `Where does ${title} start?`,
      a: `The meeting point is listed on this page with a map link. Tell us your hotel when you book and we confirm the pickup point.`,
    });
  }
  if (extras.length > 0) {
    faqs.push({
      q: `Can I add extras to ${title}?`,
      a: `Yes. Extras such as special requests can be selected during checkout, subject to the operator's availability on your date.`,
    });
  }

  const checkoutParams = new URLSearchParams({
    tripId: String(trip.id || ''),
    price: String(price),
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

  const related = trips.filter((t) => String(t.id) !== String(trip.id)).slice(0, 4);

  return (
    <main style={{ minHeight: '100vh', background: 'transparent' }}>
      <Navbar />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJson) }} />
      {faqJson && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJson) }} />}

      <div className="container" style={{ paddingTop: 'calc(var(--nav-height) + 2.5rem)', paddingBottom: '4rem' }}>
        <nav aria-label="Breadcrumb" style={{ fontSize: '0.85rem', marginBottom: '1.5rem', opacity: 0.8 }}>
          <Link href="/">Home</Link> / <Link href={`/city/${slug}`}>{cityName}</Link> /{' '}
          <Link href={`/city/${slug}/${category}`}>{categoryName}</Link>
        </nav>

        <h1 style={{ fontFamily: 'var(--font-title)', fontSize: 'clamp(1.9rem, 4vw, 3rem)', marginBottom: '0.75rem' }}>
          {title}
        </h1>
        <p style={{ fontSize: '1.05rem', marginBottom: '1.5rem', opacity: 0.9 }}>
          {cityName} · {categoryName}
          {duration ? ` · ${duration}` : ''}
          {price > 0 ? ` · €${price} per person` : ''}
        </p>

        {images[0] && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={images[0]} alt={title} style={{ width: '100%', maxHeight: '460px', objectFit: 'cover', borderRadius: '14px', marginBottom: '1.5rem' }} />
        )}

        {description && (
          <section style={{ marginBottom: '1.75rem', maxWidth: '820px' }}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: '0.6rem' }}>{isVenue ? 'About this place' : 'About this trip'}</h2>
            <p style={{ lineHeight: 1.8 }}>{description}</p>
          </section>
        )}

        <section style={{ marginBottom: '1.75rem', maxWidth: '820px' }}>
          <h2 style={{ fontSize: '1.4rem', marginBottom: '0.6rem' }}>{isVenue ? 'Good to know' : 'Price and what you get'}</h2>
          {!isVenue && tiers.length > 1 && (
            <nav aria-label="Price tiers" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
              {tiers.map(choice => (
                <Link key={choice.id} href={`?tier=${encodeURIComponent(choice.id)}`}
                  aria-current={choice.id === tier?.id ? 'true' : undefined}
                  className={choice.id === tier?.id ? 'btn btn-primary' : 'btn btn-secondary'}>
                  {choice.names?.en || choice.id} · €{choice.price}
                </Link>
              ))}
            </nav>
          )}
          <ul style={{ lineHeight: 1.9, paddingLeft: '1.2rem' }}>
            {price > 0 && <li>{tierName} price: €{price} per person</li>}
            {offerPrice !== null && <li>Offer price: €{offerPrice} (the price you pay is the {tierName.toLowerCase()} price above)</li>}
            {duration && <li>{isVenue ? 'Opening hours' : 'Duration'}: {duration}</li>}
            {tier?.childPrice > 0 && <li>Child price: €{tier.childPrice}</li>}
            {tier?.infantPrice > 0 && <li>Infant price: €{tier.infantPrice}</li>}
            {extras.length > 0 && <li>Optional extras can be requested during checkout</li>}
          </ul>
        </section>

        {meetingPoint && (
          <section style={{ marginBottom: '1.75rem', maxWidth: '820px' }}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: '0.6rem' }}>Meeting point</h2>
            <p style={{ lineHeight: 1.8 }}>
              <a href={meetingPoint} target="_blank" rel="noopener noreferrer">Open the meeting point on the map</a>
              {' '}— we confirm the pickup point with you after you book.
            </p>
          </section>
        )}

        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '2.5rem' }}>
          {/* A venue has no price to charge, so it has no checkout handoff. */}
          {!isVenue && <Link href={checkoutHref} className="btn btn-primary">Book this trip</Link>}
          <Link href={`/city/${slug}/${category}`} className="btn btn-secondary">See all {categoryName.toLowerCase()} in {cityName}</Link>
        </div>

        {faqs.length > 0 && (
          <section style={{ marginBottom: '2.5rem', maxWidth: '820px' }}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: '0.8rem' }}>Questions people ask</h2>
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
            <h2 style={{ fontSize: '1.4rem', marginBottom: '0.8rem' }}>More {categoryName.toLowerCase()} in {cityName}</h2>
            <ul style={{ lineHeight: 2 }}>
              {related.map((t) => (
                <li key={t.id}>
                  <Link href={tripPath(t)}>{t.titleEn || t.title}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
