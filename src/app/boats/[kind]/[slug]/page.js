import Link from 'next/link';
import DescriptionBlocks from '@/components/DescriptionBlocks';
import GroupPriceGrid from '@/components/GroupPriceGrid';
import { normalizeGroupPricing } from '@/lib/groupPricing';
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
    title: `${boat.nameEn || boat.slug || 'Boat'} | ORLUXUS`,
    description: boat.summaryEn || undefined,
  };
}

export default async function BoatPage({ params }) {
  const { kind, slug } = await params;
  const boat = await loadBoat(kind, slug);
  if (!boat) notFound();

  const view = publicBoat(boat);

  // A boat that carries a group table gets the same card the trip page has: the
  // tiles on top, then the price. A boat without one keeps exactly the card it
  // shows today, so nothing changes for a record that prices a single person.
  const groupConfig = normalizeGroupPricing(boat);
  const boatCheckoutHref = boatCheckoutPath(boat, { nights: view.priceMode === 'per-person-per-night' ? 1 : 0 });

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
      <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '7.5rem 1.25rem 4rem' }}>
        <Link href={`/boats/${view.kind}`} style={{ color: '#1d4ed8', fontSize: '0.9rem' }}>
          {boatSectionLabel(view.kind)}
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
            {/* The same shape the trip and package pages carry: the section as a
                kicker above the title, the price card, the facts row on its own
                line under it, then the full-width gold call to action. Every
                value is the boat record's own. */}
            <p style={{ margin: '0 0 0.4rem', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--gold-600, #9E7B14)' }}>
              {boatSectionLabel(view.kind)}
            </p>
            <h1 style={{ fontFamily: 'var(--font-title)', fontSize: 'clamp(1.9rem, 4vw, 2.6rem)', margin: 0 }}>{view.nameEn}</h1>
            {view.summaryEn ? <p style={{ margin: '0.5rem 0 0', color: 'var(--text-secondary)' }}>{view.summaryEn}</p> : null}

            {groupConfig ? (
              <div style={{ marginTop: '1rem' }}>
                <GroupPriceGrid
                  bands={groupConfig.bands}
                  maxPerBooking={groupConfig.maxPerBooking}
                  checkoutHref={boatCheckoutHref}
                  initial={{ adults: 1, children: 0, infants: 0 }}
                  bookLabel="Book this boat"
                  facts={specs.length > 0 ? (
                    <div>
                      {specs.map((s) => (
                        <span key={s} style={{ display: 'inline-block', fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-secondary)', background: 'var(--bg-secondary, #fff)', border: '1px solid var(--border-medium)', borderRadius: '999px', padding: '5px 10px', whiteSpace: 'nowrap', marginRight: '6px', marginBottom: '6px' }}>{s}</span>
                      ))}
                    </div>
                  ) : null}
                  wrapCard
                  cardClassName="trip-rail-card"
                  gridFirst
                />
              </div>
            ) : (
              <>
                <div className="trip-rail-card" style={{ padding: '16px 16px 14px', marginTop: '1rem' }}>
                  <p style={{ fontFamily: 'var(--font-title)', fontSize: '1.5rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>{priceLine}</p>
                  {view.childPrice > 0 ? <p style={{ margin: '4px 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Children €{view.childPrice}</p> : null}
                </div>

                {specs.length > 0 ? (
                  <div style={{ margin: '10px 0 0' }}>
                    {specs.map((s) => (
                      <span key={s} style={{ display: 'inline-block', fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-secondary)', background: 'var(--bg-secondary, #fff)', border: '1px solid var(--border-medium)', borderRadius: '999px', padding: '5px 10px', whiteSpace: 'nowrap', marginRight: '6px', marginBottom: '6px' }}>{s}</span>
                    ))}
                  </div>
                ) : null}

                {view.pricePerPerson > 0 ? (
                  <Link
                    href={boatCheckoutHref}
                    className="btn btn-primary"
                    style={{ display: 'block', width: '100%', textAlign: 'center', padding: '0.9rem 1rem', marginTop: '6px' }}
                  >
                    Book this boat
                  </Link>
                ) : (
                  <p style={{ marginTop: '0.9rem', color: 'var(--text-secondary)' }}>Booking opens once the boat has a price.</p>
                )}
              </>
            )}
          </div>
        </div>

        {departures.length > 0 ? (
          <section style={{ marginTop: '2.5rem' }}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>Departures on this boat</h2>
            <div style={{ display: 'grid', gap: '0.6rem' }}>
              {departures.map((d) => (
                <Link key={d.id} href={d.path} style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.8rem', padding: '0.8rem 1rem', color: 'inherit', textDecoration: 'none' }}>
                  <strong>{d.titleEn}</strong>
                  {d.nights ? <span style={{ color: 'var(--text-secondary)' }}> · {d.nights} nights</span> : null}
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {view.descriptionEn ? (
          <section style={{ marginTop: '2.5rem' }}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>About the boat</h2>
            <DescriptionBlocks text={view.descriptionEn} />
          </section>
        ) : null}

        {view.itinerary.length > 0 ? (
          <section style={{ marginTop: '2.5rem' }}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>Itinerary</h2>
            <ol style={{ paddingInlineStart: '1.2rem' }}>
              {view.itinerary.map((day) => (
                <li key={day.day} style={{ marginBottom: '0.6rem' }}>
                  <strong>Day {day.day}: {day.titleEn}</strong>
                  {day.textEn ? <DescriptionBlocks text={day.textEn} /> : null}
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
                  {r.nameEn}{r.nights ? ` (${r.nights} nights)` : ''}{r.fromPort ? ` from ${r.fromPort}` : ''}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </>
  );
}
