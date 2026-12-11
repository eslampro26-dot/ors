const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';
const canonical = `${SITE_URL}/city/sharm-el-sheikh/tours`;

// This page is a static route, so without its own canonical it inherited the
// homepage canonical and Google treated it as a duplicate of the home page.
export const metadata = {
  title: 'Sharm El Sheikh Tours: Complete Guide to Activities & Excursions | Orluxus',
  description: 'Discover the best Sharm El Sheikh tours, excursions, and activities. Glass boat tours, snorkeling, diving, desert safaris, and city tours. Book your adventure today.',
  keywords: 'ORLUXUS tours, Egypt excursions, guided day trips, Egypt activities',
  metadataBase: new URL(SITE_URL),
  alternates: {
    canonical,
    languages: { en: canonical, 'x-default': canonical },
  },
  openGraph: {
    title: 'Sharm El Sheikh Tours: Complete Guide to Activities & Excursions | Orluxus',
    description: 'Discover the best Sharm El Sheikh tours, excursions, and activities. Glass boat tours, snorkeling, diving, desert safaris, and city tours.',
    url: canonical,
    siteName: 'ORLUXUS',
    type: 'website',
    locale: 'en_US',
    images: [{ url: `${SITE_URL}/og-image.jpg`, width: 1200, height: 630, alt: 'Sharm El Sheikh Tours: Complete Guide to Activities & Excursions | Orluxus' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Sharm El Sheikh Tours: Complete Guide to Activities & Excursions | Orluxus',
    description: 'Discover the best Sharm El Sheikh tours, excursions, and activities. Glass boat tours, snorkeling, diving, desert safaris, and city tours.',
    images: [`${SITE_URL}/og-image.jpg`],
  },
};

export default function ToursLayout({ children }) {
  return children;
}
