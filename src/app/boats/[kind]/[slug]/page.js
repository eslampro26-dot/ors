import Link from 'next/link';
import { notFound } from 'next/navigation';
import Navbar from '@/components/navigation/Navbar';
import { getBoats } from '@/lib/db.admin';
import { getPackagesCached } from '@/lib/data-cache';
import { publicBoat, boatCheckoutPath, departurePath, boatSectionLabel, isBoatKind } from '@/lib/boatPublic';

export const dynamic = 'force-dynamic';

// A boat's own page: what the vessel is, what it costs, the departures that sail
// on it, and a way to book the boat itself with no package in between.
async function loadBoat(kind, slug) {
  if (!isBoatKind(kind)) return null;
  let boats = [];
  try {
    boats = await getBoats();
  } catch {
    return null;
  }
  const boat = (boats || []).find((b) => String(b.slug) === String(slug) && String(b.kind) === kind);
  if (!boat || boat.active === false) return null;
  return boat;
}

export async function generateMetadata({ params }) {
  const { kind, slug } = await params;
  const boat = await loadBoat(kind, slug);
  if (!boat) return { title: 'Boat | ORLUXUS' };
  return {
    title: `${boat.nameEn || boat.nameAr} | ORLUXUS`,
    description: boat.summaryEn || boat.summaryAr || undefined,
  };
}

export default async function BoatPage({ params }) {
  const { kind, slug } = await params;
  const boat = await loadBoat(kind, slug);
  if (!boat) notFound();

  const view = publicBoat(boat);

  // The departures that sail on this boat. Linking a departure to a boat is
  // optional, so an empty list is normal: the boat is still sold on its own.
  let departures = [];
  try {
    const packages = await getPackagesCached();
    departures = (packages || [])
      .filter((p) => String(p.boatId || '') === view.id && !p.deleted)
      .map((p) => ({
        id: String(p.id || ''),
        titleEn: p.titleEn || p.title || '',
        titleAr: p.titleAr || '',
        nights: Number(p.nights) || 0,
        path: departurePath(p),
      }));
  } catch {
    departures = [];
  }

  const priceLine = view.pricePerPerson > 0
    ? `€${view.pricePerPerson} ${view.priceMode === 'per-person-per-night' ? 'per person / night' : 'per person'}`
    : 'Price on request';

  const specs = [
    view.lengthM ? `${view.lengthM} m` : '',
    view.cabins ? `${view.cabins} cabins` : '',
    view.guests ? `${view.guests} guests` : '',
    view.crew ? `${view.crew} crew` : '',
    view.builtYear ? `Built ${view.builtYear}` : '',
  ].filter(Boolean);

  return (
    <>
      <Navbar />
      <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '2.5rem 1.25rem 4rem' }}>
        <Link href={`/boats/${view.kind}`} style={{ color: '#1d4ed8', fontSize: '0.9rem' }}>
          {boatSectionLabel(view.kind, 'en')}
        </Link>

        <div style={{ display: 'grid', gap: '2rem', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', marginTop: '0.6rem' }}>
          <div>
            {view.coverImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={view.coverImage} alt={view.nameEn} style={{ width: '100%', borderRadius: '1rem', objectFit: 'cover' }} />
            ) : null}
            {view.images.length > 0 ? (
              <div style={{ display: 'grid', gap: '0.5rem', gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))', marginTop: '0.6rem' }}>
                {view.images.slice(0, 8).map((src, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={`${src}-${i}`} src={src} alt={`${view.nameEn} ${i + 1}`} style={{ width: '100%', height: '70px', objectFit: 'cover', borderRadius: '0.5rem' }} />
                ))}
              </div>
            ) : null}
          </div>

          <div>
            <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: 0 }}>{view.nameEn}</h1>
            <p style={{ color: 'var(--text-secondary)', marginTop: '0.2rem' }}>{view.nameAr}</p>
            {view.summaryEn ? <p>{view.summaryEn}</p> : null}
            {view.summaryAr ? <p style={{ color: 'var(--text-secondary)' }} dir="rtl">{view.summaryAr}</p> : null}

            {specs.length > 0 ? (
              <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', listStyle: 'none', padding: 0, margin: '0.8rem 0' }}>
                {specs.map((s) => (
                  <li key={s} style={{ border: '1px solid var(--border-subtle)', borderRadius: '999px', padding: '0.25rem 0.7rem', fontSize: '0.85rem' }}>{s}</li>
                ))}
              </ul>
            ) : null}

            <p style={{ fontSize: '1.4rem', fontWeight: 800, margin: '0.8rem 0 0.2rem' }}>{priceLine}</p>
            {view.childPrice > 0 ? <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Children €{view.childPrice}</p> : null}

            {view.pricePerPerson > 0 ? (
              <Link
                href={boatCheckoutPath(view, { nights: view.priceMode === 'per-person-per-night' ? 1 : 0 })}
                style={{ display: 'inline-block', marginTop: '1rem', background: '#0f766e', color: '#fff', padding: '0.8rem 1.4rem', borderRadius: '0.7rem', fontWeight: 800, textDecoration: 'none' }}
              >
                Book this boat
              </Link>
            ) : (
              <p style={{ marginTop: '1rem', color: 'var(--text-secondary)' }}>Booking opens once the boat has a price.</p>
            )}
          </div>
        </div>

        {departures.length > 0 ? (
          <section style={{ marginTop: '2.5rem' }}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>Departures on this boat</h2>
            <div style={{ display: 'grid', gap: '0.6rem' }}>
              {departures.map((d) => (
                <Link key={d.id} href={d.path} style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.8rem', padding: '0.8rem 1rem', color: 'inherit', textDecoration: 'none' }}>
                  <strong>{d.titleEn || d.titleAr}</strong>
                  {d.nights ? <span style={{ color: 'var(--text-secondary)' }}> · {d.nights} nights</span> : null}
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {view.descriptionEn || view.descriptionAr ? (
          <section style={{ marginTop: '2.5rem' }}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>About the boat</h2>
            {view.descriptionEn ? <p style={{ whiteSpace: 'pre-line' }}>{view.descriptionEn}</p> : null}
            {view.descriptionAr ? <p style={{ whiteSpace: 'pre-line', color: 'var(--text-secondary)' }} dir="rtl">{view.descriptionAr}</p> : null}
          </section>
        ) : null}

        {view.itinerary.length > 0 ? (
          <section style={{ marginTop: '2.5rem' }}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>Itinerary</h2>
            <ol style={{ paddingInlineStart: '1.2rem' }}>
              {view.itinerary.map((day) => (
                <li key={day.day} style={{ marginBottom: '0.6rem' }}>
                  <strong>Day {day.day}: {day.titleEn || day.titleAr}</strong>
                  {day.textEn ? <div style={{ whiteSpace: 'pre-line' }}>{day.textEn}</div> : null}
                  {day.textAr ? <div style={{ whiteSpace: 'pre-line', color: 'var(--text-secondary)' }} dir="rtl">{day.textAr}</div> : null}
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {view.amenities.length > 0 ? (
          <section style={{ marginTop: '2.5rem' }}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>On board</h2>
            <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', listStyle: 'none', padding: 0 }}>
              {view.amenities.map((a) => (
                <li key={a} style={{ border: '1px solid var(--border-subtle)', borderRadius: '999px', padding: '0.3rem 0.8rem', fontSize: '0.9rem' }}>{a}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {view.diveSites.length > 0 || view.stops.length > 0 ? (
          <section style={{ marginTop: '2.5rem' }}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>{view.kind === 'liveaboard' ? 'Dive sites' : 'Stops'}</h2>
            <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', listStyle: 'none', padding: 0 }}>
              {(view.diveSites.length > 0 ? view.diveSites : view.stops).map((s) => (
                <li key={s} style={{ border: '1px solid var(--border-subtle)', borderRadius: '999px', padding: '0.3rem 0.8rem', fontSize: '0.9rem' }}>{s}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {view.routes.length > 0 ? (
          <section style={{ marginTop: '2.5rem' }}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>Routes</h2>
            <ul>
              {view.routes.map((r, i) => (
                <li key={`${r.nameEn}-${i}`}>
                  {r.nameEn || r.nameAr}{r.nights ? ` (${r.nights} nights)` : ''}{r.fromPort ? ` from ${r.fromPort}` : ''}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </>
  );
}
