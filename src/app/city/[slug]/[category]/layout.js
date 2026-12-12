import { cities } from '@/lib/data';
import { getCategorySeoMetadata } from '@/lib/seo-city';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';

export async function generateMetadata({ params }) {
  const { slug, category } = await params;
  const city = cities.find(c => c.slug === slug);
  if (!city) notFound();
  const mergedVenues = category === 'restaurants-cafes';
  const supported = city.categories?.some(c => mergedVenues ? ['restaurants', 'cafes'].includes(c.id) : c.id === category);
  if (!supported) notFound();

  const locale = 'en';

  const meta = getCategorySeoMetadata(
    slug,
    category,
    city.nameEn,
    city.nameAr,
    locale
  );

  if (!meta) {
    const canonical = `${SITE_URL}/city/${slug}/${category}`;
    const label = mergedVenues ? 'Restaurants & Cafés' : category.replace(/-/g, ' ');
    const fallbackTitle = `${city.nameEn} ${label} | ORLUXUS`;
    const fallbackDescription = mergedVenues
      ? `Explore restaurants and cafés in ${city.nameEn}.`
      : `Book the best ${label} in ${city.nameEn} with ORLUXUS. Competitive prices, family-friendly experiences, instant booking.`;
    return {
      title: fallbackTitle,
      description: fallbackDescription,
      metadataBase: new URL(SITE_URL),
      alternates: {
        canonical,
        languages: { en: canonical, 'x-default': canonical },
      },
      openGraph: {
        title: fallbackTitle,
        description: fallbackDescription,
        url: canonical,
        siteName: 'ORLUXUS',
        images: [{ url: `${SITE_URL}/og-image.jpg`, width: 1200, height: 630, alt: fallbackTitle }],
        type: 'website',
      },
      twitter: {
        card: 'summary_large_image',
        title: fallbackTitle,
        description: fallbackDescription,
        images: [`${SITE_URL}/og-image.jpg`],
      },
      robots: { index: true, follow: true },
    };
  }

  return meta;
}

export default async function CategoryLayout({ children, params }) {
  const nonce = (await headers()).get('x-nonce') || undefined;
  const { slug, category } = await params;
  const city = cities.find(c => c.slug === slug);
  const categoryTitle = category.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

  const breadcrumbJson = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: SITE_URL
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: city?.nameEn || slug,
        item: `${SITE_URL}/city/${slug}`
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: categoryTitle,
        item: `${SITE_URL}/city/${slug}/${category}`
      }
    ]
  };

  return (
    <>
      <script nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJson) }}
      />
      {children}
    </>
  );
}
