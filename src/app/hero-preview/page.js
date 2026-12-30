'use client';

const CANDIDATES = [
  { key: 'a', label: 'Candidate A', file: '/hero-candidates/candidate-a.jpg', dims: '2400 x 1601', note: 'Red Sea horizon, desert headland and a day boat, late light' },
  { key: 'b', label: 'Candidate B', file: '/hero-candidates/candidate-b.jpg', dims: '2400 x 1600', note: 'Aerial: resort pools meeting turquoise reef and sand' },
  { key: 'c', label: 'Candidate C', file: '/hero-candidates/candidate-c.jpg', dims: '2400 x 1800', note: 'Aerial: palms, pool and beach with jetty' },
  { key: 'd', label: 'Candidate D', file: '/hero-candidates/candidate-d.jpg', dims: '2400 x 3200 portrait', note: 'Aerial: reef edge against golden desert coast, phone-shaped' },
  { key: 'e', label: 'Candidate E', file: '/hero-candidates/candidate-e.jpg', dims: '2400 x 4261 portrait', note: 'Shade canopy over turquoise water, phone-shaped' },
];

export default function HeroPreviewPage() {
  return (
    <main style={{ background: 'var(--bg-primary)', minHeight: '100vh' }}>
      <div style={{ padding: '18px 24px', textAlign: 'center', color: 'var(--text-secondary)', fontFamily: 'var(--font-en)', fontSize: 14, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        PREVIEW ONLY - candidate hero photographs. Nothing here is published on the live site.
      </div>
      {CANDIDATES.map((c) => (
        <div key={c.key} id={'candidate-' + c.key}>
          <section style={{
            position: 'relative',
            height: 'clamp(520px, 80svh, 760px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            padding: '0 24px',
            overflow: 'hidden',
            backgroundImage: `linear-gradient(rgba(11,11,11,0.35), rgba(11,11,11,0.6)), url(${c.file})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}>
            <div style={{ maxWidth: 900, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
              <div style={{ color: 'var(--gold-400)', letterSpacing: 4, fontSize: 13, fontFamily: 'var(--font-en)' }}>{c.label.toUpperCase()}</div>
              <h1 style={{ fontSize: 'clamp(1.8rem, 4.6vw, 3.4rem)', fontWeight: 700, color: '#fff', lineHeight: 1.2, letterSpacing: 1, fontFamily: 'var(--font-title)', textShadow: '0 4px 20px rgba(0,0,0,0.6)', textTransform: 'uppercase', margin: 0 }}>
                ORLUXUS | UNVEIL EXCLUSIVE LUXURY
              </h1>
              <p style={{ fontSize: 'clamp(0.95rem, 2vw, 1.15rem)', color: '#F5F5F5', fontFamily: 'var(--font-en)', lineHeight: 1.5, textShadow: '0 2px 10px rgba(0,0,0,0.6)', maxWidth: 650, margin: 0 }}>
                Curated experiences for the discerning traveler, where sophistication meets unparalleled adventure.
              </p>
              <span className="lux-btn lux-btn-gold" style={{ marginTop: 12 }}>DISCOVER YOUR JOURNEY</span>
            </div>
          </section>
          <div style={{ padding: '14px 24px 34px', color: 'var(--text-secondary)', fontFamily: 'var(--font-en)', fontSize: 13, textAlign: 'center' }}>
            {c.label} - {c.dims} px - {c.note}
          </div>
        </div>
      ))}
    </main>
  );
}
