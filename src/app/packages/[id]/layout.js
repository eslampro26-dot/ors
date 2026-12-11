import { internalPackages } from '@/lib/data';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { headers } from 'next/headers';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';

// The static catalogue stores localized fields as names.en / descriptions.en,
// which the metadata below never read, so every package page fell back to the
// generic "Luxury Package" title. Normalise both shapes here.
function normalizePkg(pkg) {
  if (!pkg) return null;
  const nameEn = pkg.nameEn || pkg.names?.en || '';
  const descriptionEn = pkg.descriptionEn || pkg.descriptions?.en || '';
  return {
    ...pkg,
    nameEn,
    descriptionEn: descriptionEn || pkg.descriptionEn || '',
  };
}

async function fetchPackage(id) {
  // 1. Check static data first
  const staticPkg = internalPackages.find(p => String(p.id) === String(id));
  if (staticPkg) return normalizePkg(staticPkg);

  // 2. Check Firestore via Admin SDK (server-side only)
  try {
    const adminDb = getAdminDb();
    if (adminDb) {
      const snap = await adminDb.collection('packages').doc(String(id)).get();
      if (snap.exists) {
        return normalizePkg({ id: snap.id, ...snap.data() });
      }
    }
  } catch (e) {
    console.warn('[Package Layout] Error loading package for metadata:', e.message);
  }
  return null;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const pkg = await fetchPackage(id);

  if (!pkg) {
    return {
      title: 'Luxury Egypt Tour Package | ORLUXUS',
      description: 'Discover luxury Egypt travel packages with ORLUXUS. Unforgettable experiences, 5-star service and VIP excursions.',
      robots: { index: true, follow: true }
    };
  }

  const title = `${pkg.nameEn || pkg.nameAr || 'Luxury Package'} | ORLUXUS Egypt Tours`;
  const description = (pkg.descriptionEn || pkg.descriptionAr || `Book ${pkg.nameEn || 'your Egypt package'} with ORLUXUS. VIP transfers, guided tours and premium experiences.`).slice(0, 160);
  const image = pkg.image || `${SITE_URL}/og-image.jpg`;
  const canonical = `${SITE_URL}/packages/${id}`;

  return {
    title,
    description,
    keywords: `${pkg.nameEn || ''}, ${pkg.nameAr || ''}, Egypt vacation package, luxury Egypt tour, Red Sea package, Cairo Luxor package, ORLUXUS`,
    metadataBase: new URL(SITE_URL),
    alternates: {
      canonical,
      languages: {
        en: `${SITE_URL}/packages/${id}`,
        'x-default': `${SITE_URL}/packages/${id}`,
      },
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: 'ORLUXUS',
      images: [{ url: image, width: 1200, height: 630, alt: title }],
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function PackageLayout({ children, params }) {
  const nonce = (await headers()).get('x-nonce') || undefined;
  const { id } = await params;
  const pkg = await fetchPackage(id);

  // Real price only. An offer with an invented price is worse than no offer.
  const priceValue = typeof pkg?.price === 'number' ? pkg.price : null;
  const currency = pkg?.currency || 'EUR';
  const pkgName = pkg?.nameEn || pkg?.nameAr || 'ORLUXUS Tour Package';
  const pkgDesc = pkg?.descriptionEn || pkg?.descriptionAr || 'Premium tour experience in Egypt';

  const schemaJson = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: pkgName,
    description: pkgDesc,
    image: pkg?.image ? [pkg.image] : [`${SITE_URL}/logo_gold_full.png`],
    ...(priceValue !== null ? {
      offers: {
        '@type': 'Offer',
        price: priceValue,
        priceCurrency: currency === '€' ? 'EUR' : currency,
        availability: 'https://schema.org/InStock',
        url: `${SITE_URL}/packages/${id}`,
        seller: {
          '@type': 'TravelAgency',
          name: 'ORLUXUS'
        }
      }
    } : {})
    // No aggregateRating: there are no per-package reviews, and inventing a
    // 5.0 out of 12 reviews is a Google manual-action risk.
  };

  return (
    <>
      <script nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaJson) }}
      />
      {children}
    </>
  );
}
