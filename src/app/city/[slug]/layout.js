import { cities } from '@/lib/data';
import { getCitySeoMetadata } from '@/lib/seo-city';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const city = cities.find(c => c.slug === slug);
  if (!city) notFound();

  const locale = 'en';
  const meta = getCitySeoMetadata(slug, locale);
  if (!meta) {
    // Cities without a hand-written SEO entry (Cairo, Luxor) still need their
    // own canonical, or they inherit the homepage's and read as duplicates.
    const canonical = `${SITE_URL}/city/${slug}`;
    const fallbackTitle = `${city.nameEn} Tours & Trips | ORLUXUS`;
    const fallbackDescription = city.descriptionEn?.slice(0, 158) || `Discover the best tours and activities in ${city.nameEn} with ORLUXUS.`;
    return {
      title: fallbackTitle,
      description: fallbackDescription,
      metadataBase: new URL(SITE_URL),
      alternates: { canonical, languages: { en: canonical, 'x-default': canonical } },
      openGraph: {
        title: fallbackTitle,
        description: fallbackDescription,
        url: canonical,
        siteName: 'ORLUXUS',
        images: [{ url: `${SITE_URL}/og-image.jpg`, width: 1200, height: 630, alt: fallbackTitle }],
        type: 'website',
      },
      twitter: { card: 'summary_large_image', title: fallbackTitle, description: fallbackDescription, images: [`${SITE_URL}/og-image.jpg`] },
      robots: { index: true, follow: true },
    };
  }

  return meta;
}

export default async function CityLayout({ children, params }) {
  const nonce = (await headers()).get('x-nonce') || undefined;
  const { slug } = await params;
  const city = cities.find(c => c.slug === slug);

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
