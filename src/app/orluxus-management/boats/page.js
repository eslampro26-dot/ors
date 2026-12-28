'use client';

import { useCallback, useEffect, useState } from 'react';

// The boat sections: one screen for the diving liveaboards and the Nile cruise
// ships. A boat is described once here (cabins, crew, itinerary, dive sites or
// stops, photos) and the departures sell from it.

const card = {
  background: 'var(--bg-card, rgba(255,255,255,0.03))',
  border: '1px solid var(--border-subtle)',
  borderRadius: '12px',
  padding: '1.5rem',
};

const label = { display: 'block', marginBottom: '0.4rem', color: 'var(--text-secondary)', fontWeight: 'bold', fontSize: '0.82rem' };
const input = {
  width: '100%',
  padding: '9px 12px',
  background: 'rgba(255,255,255,0.04)',
  color: 'inherit',
  border: '1px solid var(--border-medium)',
  borderRadius: '6px',
  outline: 'none',
  textAlign: 'left',
  fontFamily: 'var(--font-en)',
};

const EMPTY = {
  kind: 'liveaboard',
  nameEn: '',
  nameAr: '',
  slug: '',
  summaryEn: '',
  summaryAr: '',
  descriptionEn: '',
  descriptionAr: '',
  lengthM: '',
  cabins: '',
  guests: '',
  crew: '',
  builtYear: '',
  speedKnots: '',
  amenitiesText: '',
  diveSitesText: '',
  stopsText: '',
  imagesText: '',
  coverImage: '',
  priceMode: 'per-person-per-trip',
  pricePerPerson: '',
  childPrice: '',
  infantPrice: '',
  active: true,
  itinerary: [],
};

function toForm(boat) {
  return {
    ...EMPTY,
    ...boat,
    lengthM: boat.lengthM ? String(boat.lengthM) : '',
    cabins: boat.cabins ? String(boat.cabins) : '',
    guests: boat.guests ? String(boat.guests) : '',
    crew: boat.crew ? String(boat.crew) : '',
    builtYear: boat.builtYear ? String(boat.builtYear) : '',
    speedKnots: boat.speedKnots ? String(boat.speedKnots) : '',
    amenitiesText: (boat.amenities || []).join(', '),
    diveSitesText: (boat.diveSites || []).join(', '),
    stopsText: (boat.stops || []).join(', '),
    imagesText: (boat.images || []).join(', '),
    itinerary: Array.isArray(boat.itinerary) ? boat.itinerary : [],
  };
}

const splitList = (text) => String(text || '').split(',').map((v) => v.trim()).filter(Boolean);

export default function AdminBoats() {
  const [kind, setKind] = useState('liveaboard');
  const [boats, setBoats] = useState([]);
  const [blocked, setBlocked] = useState(null); // { boat, references } when a delete is refused
  const [counts, setCounts] = useState({ liveaboard: { total: 0, active: 0 }, 'nile-cruise': { total: 0, active: 0 } });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);
  const [editing, setEditing] = useState(null); // { id?, form }
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/boats', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        setMessage({ type: 'err', text: data.error || 'Could not read the boats.' });
        return;
      }
      setBoats(Array.isArray(data.boats) ? data.boats : []);
      if (data.counts) setCounts(data.counts);
    } catch (e) {
      setMessage({ type: 'err', text: e?.message || 'Could not read the boats.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    const f = editing.form;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/boats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: editing.id ? 'update' : 'create',
          id: editing.id,
          boat: {
            ...f,
            amenities: splitList(f.amenitiesText),
            diveSites: splitList(f.diveSitesText),
            stops: splitList(f.stopsText),
            images: splitList(f.imagesText),
            active: f.active !== false,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        setMessage({ type: 'err', text: data.error || 'Could not save the boat.' });
        return;
      }
      setEditing(null);
      setMessage({ type: 'ok', text: 'Saved.' });
      await load();
    } catch (e) {
      setMessage({ type: 'err', text: e?.message || 'Could not save the boat.' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (boat) => {
    if (!window.confirm(`Delete ${boat.nameEn || boat.nameAr}? This only works when no trip uses it.`)) return;
    setBusy(true);
    setBlocked(null);
    try {
      const res = await fetch('/api/admin/boats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id: boat.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        setMessage({ type: 'err', text: data.error || 'Could not delete the boat.' });
        // A boat that trips still sell cannot be deleted. Name the trips, with a
        // link to each, so he can unlink or hide instead of losing them.
        if (Array.isArray(data.references) && data.references.length) {
          setBlocked({ boat, references: data.references });
        }
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  };

  const list = boats.filter((b) => String(b.kind) === kind);

  const blockedPanel = blocked ? (
    <div style={{ background: '#fff7ed', border: '1px solid #fdba74', borderRadius: '0.75rem', padding: '1rem' }}>
      <div style={{ fontWeight: 800, color: '#9a3412', marginBottom: '0.5rem' }}>
        {blocked.boat?.nameEn || blocked.boat?.nameAr} cannot be deleted: these trips use it
      </div>
      <div style={{ fontSize: '0.85rem', color: '#7c2d12', marginBottom: '0.5rem' }}>
        Hide the boat instead, or unlink it from each trip first. Nothing was deleted.
      </div>
      <ul style={{ margin: 0, paddingInlineStart: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
        {blocked.references.map((ref) => (
          <li key={`${ref.type}-${ref.id}`} style={{ fontSize: '0.85rem' }}>
            <a href={ref.href} style={{ color: '#1d4ed8', textDecoration: 'underline' }}>{ref.title || ref.id}</a>
            <span style={{ color: '#7c2d12' }}> — {ref.type === 'trip' ? 'trip' : 'package'}{ref.pkgId ? ` / ${ref.pkgId}` : ''}</span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setBlocked(null)} style={{ marginTop: '0.6rem', ...btnGhost }}>Close</button>
    </div>
  ) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', textAlign: 'left' }}>
      <div>
        <h2 style={{ color: 'var(--text-primary)', fontWeight: '800', margin: 0 }}>Boats</h2>
        <p style={{ color: 'var(--text-secondary)', marginTop: '0.4rem', lineHeight: 1.7 }}>
          The diving liveaboards and the Nile cruise ships. Describe a boat once here, then sell its departures as packages.
        </p>
      </div>

      {message && (
        <div
          style={{
            background: message.type === 'ok' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
            border: `1px solid ${message.type === 'ok' ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`,
            color: message.type === 'ok' ? '#34d399' : '#f87171',
            padding: '0.8rem 1rem',
            borderRadius: '8px',
            fontSize: '0.85rem',
            fontWeight: '600',
          }}
        >
          {message.text}
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
        {[
          { key: 'liveaboard', label: 'Diving Liveaboard' },
          { key: 'nile-cruise', label: 'Nile Cruise' },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setKind(tab.key)}
            className={kind === tab.key ? 'btn btn-primary' : 'btn btn-secondary'}
            style={{ padding: '0.6rem 1.1rem' }}
          >
            {tab.label} · {counts[tab.key]?.total ?? 0} ({counts[tab.key]?.active ?? 0} active)
          </button>
        ))}
        <button
          className="btn btn-secondary"
          style={{ marginLeft: 'auto', padding: '0.6rem 1.1rem' }}
          onClick={() => setEditing({ form: { ...EMPTY, kind } })}
        >
          ➕ Add a boat
        </button>
      </div>

      {blockedPanel}

      <div style={card}>
        {loading ? (
          <p style={{ color: 'var(--text-secondary)' }}>Loading…</p>
        ) : list.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)' }}>
            No boats in this section yet. Add the first one and its details, then attach its departures from the packages screen.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '0.7rem' }}>
            {list.map((b) => (
              <div key={b.id} style={{ display: 'flex', gap: '0.8rem', alignItems: 'center', flexWrap: 'wrap', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.6rem' }}>
                <strong>{b.nameEn || b.nameAr}</strong>
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  {[b.cabins ? `${b.cabins} cabins` : '', b.guests ? `${b.guests} guests` : '', b.lengthM ? `${b.lengthM} m` : '']
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span style={{ color: b.active === false ? '#f87171' : '#34d399', fontSize: '0.8rem', fontWeight: 'bold' }}>
                  {b.active === false ? 'hidden' : 'active'}
                </span>
                <span style={{ marginLeft: 'auto', display: 'flex', gap: '0.4rem' }}>
                  <button className="btn btn-secondary btn-sm" style={{ padding: '4px 12px' }} onClick={() => setEditing({ id: b.id, form: toForm(b) })}>
                    ✏️ Edit
                  </button>
                  <button className="btn btn-secondary btn-sm" style={{ padding: '4px 12px', borderColor: 'rgba(239,68,68,0.5)', color: '#f87171' }} onClick={() => remove(b)}>
                    Delete
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {editing && (
        <div style={{ ...card, border: '1px solid rgba(56,189,248,0.35)' }}>
          <h3 style={{ margin: '0 0 1rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.5rem' }}>
            {editing.id ? 'Edit boat' : 'New boat'}
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div>
              <label style={label}>Section</label>
              <select style={input} value={editing.form.kind} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, kind: e.target.value } })}>
                <option value="liveaboard">Diving Liveaboard</option>
                <option value="nile-cruise">Nile Cruise</option>
              </select>
            </div>
            <div>
              <label style={label}>Name (English)</label>
              <input style={input} value={editing.form.nameEn} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, nameEn: e.target.value } })} />
            </div>
            <div>
              <label style={label}>Name (Arabic)</label>
              <input style={input} value={editing.form.nameAr} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, nameAr: e.target.value } })} />
            </div>
            <div>
              <label style={label}>Link (slug)</label>
              <input style={input} value={editing.form.slug} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, slug: e.target.value } })} placeholder="left empty, it is built from the name" />
            </div>
            <div>
              <label style={label}>Length (m)</label>
              <input style={input} type="number" value={editing.form.lengthM} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, lengthM: e.target.value } })} />
            </div>
            <div>
              <label style={label}>Cabins</label>
              <input style={input} type="number" value={editing.form.cabins} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, cabins: e.target.value } })} />
            </div>
            <div>
              <label style={label}>Guests</label>
              <input style={input} type="number" value={editing.form.guests} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, guests: e.target.value } })} />
            </div>
            <div>
              <label style={label}>Crew</label>
              <input style={input} type="number" value={editing.form.crew} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, crew: e.target.value } })} />
            </div>
            <div>
              <label style={label}>Built (year)</label>
              <input style={input} type="number" value={editing.form.builtYear} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, builtYear: e.target.value } })} />
            </div>
            <div>
              <label style={label}>Speed (knots)</label>
              <input style={input} type="number" value={editing.form.speedKnots} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, speedKnots: e.target.value } })} />
            </div>
            <div>
              <label style={label}>How the boat is priced</label>
              <select style={input} value={editing.form.priceMode || 'per-person-per-trip'} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, priceMode: e.target.value } })}>
                <option value="per-person-per-trip">Per person, per trip</option>
                <option value="per-person-per-night">Per person, per night</option>
              </select>
            </div>
            <div>
              <label style={label}>Price per person (EUR)</label>
              <input style={input} type="number" value={editing.form.pricePerPerson} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, pricePerPerson: e.target.value } })} />
            </div>
            <div>
              <label style={label}>Child price (EUR, 0 = free)</label>
              <input style={input} type="number" value={editing.form.childPrice} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, childPrice: e.target.value } })} />
            </div>
            <div>
              <label style={label}>Infant price (EUR, 0 = free)</label>
              <input style={input} type="number" value={editing.form.infantPrice} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, infantPrice: e.target.value } })} />
            </div>
          </div>

          <div style={{ marginTop: '1rem' }}>
            <label style={label}>Summary (English)</label>
            <input style={input} value={editing.form.summaryEn} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, summaryEn: e.target.value } })} />
          </div>
          <div style={{ marginTop: '0.7rem' }}>
            <label style={label}>Summary (Arabic)</label>
            <input style={input} value={editing.form.summaryAr} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, summaryAr: e.target.value } })} />
          </div>
          <div style={{ marginTop: '0.7rem' }}>
            <label style={label}>Description (English)</label>
            <textarea style={{ ...input, minHeight: '90px' }} value={editing.form.descriptionEn} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, descriptionEn: e.target.value } })} />
          </div>
          <div style={{ marginTop: '0.7rem' }}>
            <label style={label}>Description (Arabic)</label>
            <textarea style={{ ...input, minHeight: '90px' }} value={editing.form.descriptionAr} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, descriptionAr: e.target.value } })} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
            <div>
              <label style={label}>Amenities (comma separated)</label>
              <input style={input} value={editing.form.amenitiesText} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, amenitiesText: e.target.value } })} />
            </div>
            {editing.form.kind === 'liveaboard' ? (
              <div>
                <label style={label}>Dive sites (comma separated)</label>
                <input style={input} value={editing.form.diveSitesText} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, diveSitesText: e.target.value } })} />
              </div>
            ) : (
              <div>
                <label style={label}>Stops (comma separated)</label>
                <input style={input} value={editing.form.stopsText} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, stopsText: e.target.value } })} />
              </div>
            )}
            <div>
              <label style={label}>Images (comma separated URLs)</label>
              <input style={input} value={editing.form.imagesText} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, imagesText: e.target.value } })} />
            </div>
            <div>
              <label style={label}>Cover image URL</label>
              <input style={input} value={editing.form.coverImage} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, coverImage: e.target.value } })} />
            </div>
          </div>

          <div style={{ marginTop: '1.2rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
              <strong style={{ fontSize: '0.9rem' }}>Day by day</strong>
              <button
                className="btn btn-secondary btn-sm"
                style={{ padding: '3px 10px' }}
                onClick={() => setEditing({ ...editing, form: { ...editing.form, itinerary: [...editing.form.itinerary, { day: editing.form.itinerary.length + 1, titleEn: '', titleAr: '', textEn: '', textAr: '' }] } })}
              >
                ➕ Add a day
              </button>
            </div>
            {(editing.form.itinerary || []).map((row, idx) => (
              <div key={idx} style={{ display: 'grid', gridTemplateColumns: '60px 1fr 1fr auto', gap: '0.5rem', alignItems: 'center', marginTop: '0.5rem' }}>
                <input style={input} type="number" value={row.day ?? idx + 1} onChange={(e) => {
                  const list = [...editing.form.itinerary];
                  list[idx] = { ...list[idx], day: e.target.value };
                  setEditing({ ...editing, form: { ...editing.form, itinerary: list } });
                }} />
                <input style={input} placeholder="Title (EN)" value={row.titleEn || ''} onChange={(e) => {
                  const list = [...editing.form.itinerary];
                  list[idx] = { ...list[idx], titleEn: e.target.value };
                  setEditing({ ...editing, form: { ...editing.form, itinerary: list } });
                }} />
                <input style={input} placeholder="Title (AR)" value={row.titleAr || ''} onChange={(e) => {
                  const list = [...editing.form.itinerary];
                  list[idx] = { ...list[idx], titleAr: e.target.value };
                  setEditing({ ...editing, form: { ...editing.form, itinerary: list } });
                }} />
                <button className="btn btn-secondary btn-sm" style={{ padding: '3px 10px' }} onClick={() => {
                  const list = editing.form.itinerary.filter((_, i) => i !== idx);
                  setEditing({ ...editing, form: { ...editing.form, itinerary: list } });
                }}>✕</button>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '1.2rem' }}>
            <input type="checkbox" checked={editing.form.active !== false} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, active: e.target.checked } })} />
            <span style={{ fontSize: '0.85rem' }}>Show this boat on the site</span>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', marginTop: '1.2rem' }}>
            <button className="btn btn-primary" onClick={save} disabled={busy} style={{ padding: '0.7rem 1.2rem' }}>
              {busy ? '⏳ Saving…' : '💾 Save boat'}
            </button>
            <button className="btn btn-secondary" onClick={() => setEditing(null)} disabled={busy} style={{ padding: '0.7rem 1.2rem' }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
