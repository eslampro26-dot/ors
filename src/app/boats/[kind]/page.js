import Link from 'next/link';
import { notFound } from 'next/navigation';
import Navbar from '@/components/navigation/Navbar';
import { getBoats } from '@/lib/db.admin';
import { boatSectionLabel, publicBoat, boatPath, isBoatKind } from '@/lib/boatPublic';
import { boatCitySlugs } from '@/lib/boatCities';

export const dynamic = 'force-dynamic';

// One section: the diving liveaboards, or the Nile cruise ships.
export async function generateMetadata({ params }) {
  const { kind } = await params;
  if (!isBoatKind(kind)) return { title: 'Boats | ORLUXUS' };
  return { title: `${boatSectionLabel(kind)} | ORLUXUS` };
}

export default async function BoatSectionPage({ params, searchParams }) {
  const { kind } = await params;
  if (!isBoatKind(kind)) notFound();

  const query = (await searchParams) || {};
  const citySlug = String(query.city || '').trim().toLowerCase();
  const cityName = citySlug ? citySlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '';

  let boats = [];
  try {
    boats = await getBoats();
  } catch {
    boats = [];
  }
  const list = (boats || [])
    .filter((b) => b.active !== false && String(b.kind) === kind)
    // A city link keeps the visitor in that city here too, so the section never
    // drops the context the menu gave it.
    .filter((b) => (citySlug ? boatCitySlugs(b).includes(citySlug) : true))
    .map(publicBoat)
    .sort((a, b) => a.nameEn.localeCompare(b.nameEn));

  return (
    <>
      <Navbar />
      <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '7.5rem 1.25rem 4rem' }}>
        <Link href={citySlug ? `/boats?city=${encodeURIComponent(citySlug)}` : '/boats'} style={{ color: '#1d4ed8', fontSize: '0.9rem' }}>
          {citySlug ? `Boats from ${cityName}` : 'All boats'}
        </Link>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: '0.4rem 0' }}>
          {cityName ? `${boatSectionLabel(kind)} from ${cityName}` : boatSectionLabel(kind)}
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: 0 }}>
          {kind === 'liveaboard' ? 'The diving fleet, sold by the trip or on its own.' : 'Nile cruise ships, sold by the trip or on its own.'}
        </p>

        {list.length === 0 ? (
          <p style={{ marginTop: '2rem' }}>
            {cityName ? `No ${boatSectionLabel(kind).toLowerCase()} boats from ${cityName} yet.` : 'No boats in this section yet.'}
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', marginTop: '1.5rem' }}>
            {list.map((boat) => (
              <Link
                key={boat.id}
                href={boatPath(boat)}
                style={{ display: 'block', border: '1px solid var(--border-subtle)', borderRadius: '1rem', padding: '1rem', color: 'inherit', textDecoration: 'none' }}
              >
                {boat.coverImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={boat.coverImage} alt={boat.nameEn} style={{ width: '100%', height: '160px', objectFit: 'cover', borderRadius: '0.6rem' }} />
                ) : null}
                <h2 style={{ fontSize: '1.1rem', fontWeight: 800, margin: '0.6rem 0 0.2rem' }}>{boat.nameEn}</h2>
                {boat.summaryEn ? <p style={{ fontSize: '0.9rem', marginTop: '0.4rem' }}>{boat.summaryEn}</p> : null}
                <p style={{ fontWeight: 800, marginTop: '0.5rem', marginBottom: 0 }}>
                  {boat.pricePerPerson > 0
                    ? `from €${boat.pricePerPerson} ${boat.priceMode === 'per-person-per-night' ? 'per person / night' : 'per person'}`
                    : 'Price on request'}
                </p>
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
