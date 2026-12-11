import Link from 'next/link';
import { BLOG_ARTICLES } from '@/lib/blog-articles';
import Navbar from '@/components/navigation/Navbar';
import MainFooter from '@/components/MainFooter';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';

export const metadata = {
  title: 'Hurghada and Egypt Travel Guides | ORLUXUS',
  description: 'Practical guides to Hurghada and Egypt: what every excursion costs, which boat trip to book, whether the Luxor day trip is worth it, and quad or jeep safari.',
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: `${SITE_URL}/blog`, languages: { en: `${SITE_URL}/blog`, 'x-default': `${SITE_URL}/blog` } },
  openGraph: {
    title: 'Hurghada and Egypt Travel Guides | ORLUXUS',
    description: 'Practical guides to Hurghada and Egypt: prices, boat trips, day trips and desert safaris.',
    url: `${SITE_URL}/blog`,
    siteName: 'ORLUXUS',
    type: 'website',
    images: [{ url: `${SITE_URL}/og-image.jpg`, width: 1200, height: 630, alt: 'ORLUXUS travel guides' }],
  },
  robots: { index: true, follow: true },
};

export default function BlogIndexPage() {
  return (
    <main style={{ minHeight: '100vh', background: 'transparent' }}>
      <Navbar />
      <div className="container" style={{ paddingTop: 'calc(var(--nav-height) + 2.5rem)', paddingBottom: '4rem', maxWidth: '820px' }}>
        <h1 style={{ fontFamily: 'var(--font-title)', fontSize: 'clamp(1.9rem, 4vw, 2.8rem)', marginBottom: '1rem' }}>Egypt travel guides</h1>
        <p style={{ marginBottom: '2rem', lineHeight: 1.8 }}>
          What things cost, which trip to pick, and what the booking page does not tell you. Every price here was read from the live trip pages.
        </p>
        <ul style={{ lineHeight: 2 }}>
          {BLOG_ARTICLES.map((a) => (
            <li key={a.slug}>
              <Link href={`/blog/${a.slug}`} style={{ fontWeight: 600 }}>{a.h1}</Link>
              <div style={{ opacity: 0.8, fontSize: '0.9rem' }}>{a.description}</div>
            </li>
          ))}
        </ul>
      </div>
      <MainFooter />
    </main>
  );
}
