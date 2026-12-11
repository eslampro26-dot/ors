const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';
const canonical = `${SITE_URL}/city/luxor/tours`;

// This page is a static route, so without its own canonical it inherited the
// homepage canonical and Google treated it as a duplicate of the home page.
export const metadata = {
  title: 'Luxor Aswan Tours: Complete Guide to Temples & Nile Cruises | Orluxus',
  description: 'Discover the best Luxor Aswan tours, Nile cruises, and ancient temples. Valley of Kings, Karnak Temple, Abu Simbel. Book your historical adventure today.',
  keywords: 'ORLUXUS tours, Egypt excursions, guided day trips, Egypt activities',
  metadataBase: new URL(SITE_URL),
  alternates: {
    canonical,
    languages: { en: canonical, 'x-default': canonical },
  },
  openGraph: {
    title: 'Luxor Aswan Tours: Complete Guide to Temples & Nile Cruises | Orluxus',
    description: 'Discover the best Luxor Aswan tours, Nile cruises, and ancient temples. Valley of Kings, Karnak Temple, Abu Simbel.',
    url: canonical,
    siteName: 'ORLUXUS',
    type: 'website',
    locale: 'en_US',
    images: [{ url: `${SITE_URL}/og-image.jpg`, width: 1200, height: 630, alt: 'Luxor Aswan Tours: Complete Guide to Temples & Nile Cruises | Orluxus' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Luxor Aswan Tours: Complete Guide to Temples & Nile Cruises | Orluxus',
    description: 'Discover the best Luxor Aswan tours, Nile cruises, and ancient temples. Valley of Kings, Karnak Temple, Abu Simbel.',
    images: [`${SITE_URL}/og-image.jpg`],
  },
};

export default function ToursLayout({ children }) {
  return children;
}
