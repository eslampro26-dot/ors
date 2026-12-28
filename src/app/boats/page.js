import Link from 'next/link';
import Navbar from '@/components/navigation/Navbar';
import { getBoats } from '@/lib/db.admin';
import { BOAT_KINDS } from '@/lib/boats';
import { boatSectionLabel } from '@/lib/boatPublic';
import { boatCitySlugs } from '@/lib/boatCities';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Boats: diving liveaboards and Nile cruise ships | ORLUXUS',
  description: 'The fleet: Red Sea diving liveaboards and Nile cruise ships, each with its own cabins, itinerary and price.',
};

// The fleet index. Two sections, the same two the admin controls: diving
// liveaboards and Nile cruise ships. A boat that is hidden in the panel does not
// appear here, and its own page is closed too.
export default async function BoatsPage({ searchParams }) {
  const params = (await searchParams) || {};
  const citySlug = String(params.city || '').trim().toLowerCase();

  let boats = [];
  try {
    boats = await getBoats();
  } catch {
    boats = [];
  }
  const active = (boats || []).filter((b) => b.active !== false);
  // A city link from the menu keeps the visitor in that city: only the boats that
  // sail from it are shown. Without the parameter the whole fleet is listed.
  const shown = citySlug ? active.filter((b) => boatCitySlugs(b).includes(citySlug)) : active;
  const cityName = citySlug ? citySlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '';

  return (
    <>
      <Navbar />
      <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '7.5rem 1.25rem 4rem' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: '0.4rem' }}>
          {cityName ? `Boats from ${cityName}` : 'Our boats'}
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: 0 }}>
          {cityName
            ? `The boats that sail from ${cityName}.`
            : 'Liveaboards and Nile cruise ships, described once and sold by the trip.'}
        </p>
        {cityName && shown.length > 0 ? (
          <p style={{ marginTop: 0 }}>
            <Link href="/boats" style={{ color: '#1d4ed8', fontSize: '0.9rem' }}>See the whole fleet</Link>
          </p>
        ) : null}

        {cityName && shown.length === 0 ? (
          <div style={{ marginTop: '1.5rem', padding: '1.2rem 1.4rem', border: '1px solid var(--border-subtle)', borderRadius: '1rem' }}>
            <p style={{ margin: 0, fontWeight: 700 }}>No boats from {cityName} yet.</p>
            <p style={{ margin: '0.4rem 0 0', color: 'var(--text-secondary)' }}>
              The fleet sails from other ports too.{' '}
              <Link href="/boats" style={{ color: '#1d4ed8' }}>See the whole fleet</Link>
            </p>
          </div>
        ) : (
        <div style={{ display: 'grid', gap: '1.5rem', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', marginTop: '1.5rem' }}>
          {BOAT_KINDS.map((kind) => {
            const list = shown.filter((b) => String(b.kind) === kind);
            return (
              <section key={kind} style={{ border: '1px solid var(--border-subtle)', borderRadius: '1rem', padding: '1.25rem' }}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: 0 }}>{boatSectionLabel(kind)}</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  {kind === 'liveaboard' ? 'Cabins, crew and dive routes.' : 'Cabins, stops and routes on the Nile.'}
                </p>
                <p style={{ fontSize: '0.9rem' }}>{list.length} {list.length === 1 ? 'boat' : 'boats'}</p>
                <Link
                  href={citySlug ? `/boats/${kind}?city=${encodeURIComponent(citySlug)}` : `/boats/${kind}`}
                  style={{ display: 'inline-block', marginTop: '0.5rem', fontWeight: 700, color: '#1d4ed8' }}
                >
                  See the boats
                </Link>
              </section>
            );
          })}
        </div>
        )}
      </main>
    </>
  );
}
