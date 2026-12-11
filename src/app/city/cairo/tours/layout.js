const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';
const canonical = `${SITE_URL}/city/cairo/tours`;

// This page is a static route, so without its own canonical it inherited the
// homepage canonical and Google treated it as a duplicate of the home page.
export const metadata = {
  title: 'Cairo Tours: Complete Guide to Pyramids, Museums & Sightseeing | Orluxus',
  description: 'Discover the best Cairo tours, day tours, and sightseeing. Pyramids tours, Egyptian Museum, Islamic Cairo, Khan El Khalili. Book your cultural adventure today.',
  keywords: 'ORLUXUS tours, Egypt excursions, guided day trips, Egypt activities',
  metadataBase: new URL(SITE_URL),
  alternates: {
    canonical,
    languages: { en: canonical, 'x-default': canonical },
  },
  openGraph: {
    title: 'Cairo Tours: Complete Guide to Pyramids, Museums & Sightseeing | Orluxus',
    description: 'Discover the best Cairo tours, day tours, and sightseeing. Pyramids tours, Egyptian Museum, Islamic Cairo, Khan El Khalili.',
    url: canonical,
    siteName: 'ORLUXUS',
    type: 'website',
    locale: 'en_US',
    images: [{ url: `${SITE_URL}/og-image.jpg`, width: 1200, height: 630, alt: 'Cairo Tours: Complete Guide to Pyramids, Museums & Sightseeing | Orluxus' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Cairo Tours: Complete Guide to Pyramids, Museums & Sightseeing | Orluxus',
    description: 'Discover the best Cairo tours, day tours, and sightseeing. Pyramids tours, Egyptian Museum, Islamic Cairo, Khan El Khalili.',
    images: [`${SITE_URL}/og-image.jpg`],
  },
};

export default function ToursLayout({ children }) {
  return children;
}
