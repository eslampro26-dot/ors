import { cities } from '@/lib/data';
import { cityArticles } from '@/lib/cityArticles';
import { notFound } from 'next/navigation';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';

// The guide page is a client component, so it had no metadata of its own and
// inherited the city page title, description and canonical. Google read that as
// a duplicate of /city/[slug] and dropped the guide. This layout gives the
// guide its own canonical, title and description.
export async function generateMetadata({ params }) {
  const { slug } = await params;
  const city = cities.find((c) => c.slug === slug);
  if (!city) notFound();
  if (!cityArticles[slug]?.en) notFound();
  const cityName = city?.nameEn || slug.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());

  const canonical = `${SITE_URL}/city/${slug}/guide`;
  const title = `${cityName} Travel Guide: Best Trips, Prices and When to Go | ORLUXUS`;
  const description = (
    city?.descriptionEn
      ? `${cityName} travel guide from ORLUXUS: ${city.descriptionEn}`
      : `Plan ${cityName} with the ORLUXUS travel guide: the best day trips, what they cost, the best months to visit, and how to book.`
  ).slice(0, 158);

  return {
    title,
    description,
    metadataBase: new URL(SITE_URL),
    alternates: {
      canonical,
      languages: { en: canonical, 'x-default': canonical },
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: 'ORLUXUS',
      images: [{ url: `${SITE_URL}/og-image.jpg`, width: 1200, height: 630, alt: title }],
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [`${SITE_URL}/og-image.jpg`],
    },
    robots: { index: true, follow: true },
  };
}

export default function CityGuideLayout({ children }) {
  return children;
}
