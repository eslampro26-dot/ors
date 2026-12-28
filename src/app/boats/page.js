import Link from 'next/link';
import Navbar from '@/components/navigation/Navbar';
import { getBoats } from '@/lib/db.admin';
import { BOAT_KINDS } from '@/lib/boats';
import { boatSectionLabel } from '@/lib/boatPublic';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Boats: diving liveaboards and Nile cruise ships | ORLUXUS',
  description: 'The fleet: Red Sea diving liveaboards and Nile cruise ships, each with its own cabins, itinerary and price.',
};

// The fleet index. Two sections, the same two the admin controls: diving
// liveaboards and Nile cruise ships. A boat that is hidden in the panel does not
// appear here, and its own page is closed too.
export default async function BoatsPage() {
  let boats = [];
  try {
    boats = await getBoats();
  } catch {
    boats = [];
  }
  const active = (boats || []).filter((b) => b.active !== false);

  return (
    <>
      <Navbar />
      <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '2.5rem 1.25rem 4rem' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: '0.4rem' }}>Our boats</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: 0 }}>
          Liveaboards and Nile cruise ships, described once and sold by the trip.
        </p>

        <div style={{ display: 'grid', gap: '1.5rem', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', marginTop: '1.5rem' }}>
          {BOAT_KINDS.map((kind) => {
            const list = active.filter((b) => String(b.kind) === kind);
            return (
              <section key={kind} style={{ border: '1px solid var(--border-subtle)', borderRadius: '1rem', padding: '1.25rem' }}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: 0 }}>{boatSectionLabel(kind)}</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  {kind === 'liveaboard' ? 'Cabins, crew and dive routes.' : 'Cabins, stops and routes on the Nile.'}
                </p>
                <p style={{ fontSize: '0.9rem' }}>{list.length} {list.length === 1 ? 'boat' : 'boats'}</p>
                <Link href={`/boats/${kind}`} style={{ display: 'inline-block', marginTop: '0.5rem', fontWeight: 700, color: '#1d4ed8' }}>
                  See the boats
                </Link>
              </section>
            );
          })}
        </div>
      </main>
    </>
  );
}
