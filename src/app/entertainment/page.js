'use client';

import { useState, useEffect } from 'react';
import Navbar from '@/components/navigation/Navbar';
import { useLanguage } from '@/context/LanguageContext';
import { useCurrency } from '@/context/CurrencyContext';
import OptimizedImage from '@/components/OptimizedImage';

const pickLocalized = (obj, locale, fallbacks = []) => {
  if (!obj || typeof obj !== 'object') return '';
  const cap = locale ? locale.charAt(0).toUpperCase() + locale.slice(1) : 'En';
  const keys = [
    `title${cap}`, `title${locale}`, `name${cap}`, `name${locale}`,
    'titleEn', 'titleAr', 'title', 'nameEn', 'nameAr', 'name',
    ...fallbacks,
  ];
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v;
  }
  return '';
};

const pickDesc = (obj, locale) => {
  if (!obj || typeof obj !== 'object') return '';
  const cap = locale ? locale.charAt(0).toUpperCase() + locale.slice(1) : 'En';
  const keys = [`description${cap}`, `description${locale}`, 'descriptionEn', 'descriptionAr', 'description', 'desc'];
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v;
  }
  return '';
};


// Server-rendered intro. The page used to return a bare "Loading..." screen
// until the language context and the events fetch resolved, so a crawler saw no
// H1 and about a hundred words. This block renders on the server in both states.
function EntertainmentIntro() {
  return (
    <section className="container" style={{ marginTop: '3rem', maxWidth: '900px' }}>
      <h2 style={{ fontSize: 'var(--font-size-xl)', marginBottom: '1rem' }}>What an evening in Egypt actually looks like</h2>
      <p style={{ marginBottom: '1rem', lineHeight: 1.8 }}>
        Egypt after sunset is a different country. In Hurghada and Sharm El Sheikh the night starts on a
        boat or on a beach: dinner cruises along the Red Sea coast, live music in the marina, and Bedouin
        camps out in the desert where dinner is cooked under the sand and the entertainment is music,
        fire and stars. In Cairo the evening belongs to the Nile, with dinner cruises, rooftop terraces
        and the sound and light shows that run against the Giza pyramids.
      </p>
      <h2 style={{ fontSize: 'var(--font-size-xl)', margin: '2rem 0 1rem' }}>Shows, dinner and live music</h2>
      <p style={{ marginBottom: '1rem', lineHeight: 1.8 }}>
        The classic Egyptian night out is a dinner show: a buffet or set menu with folkloric dance,
        tanoura spinning, and the kind of loud, warm, family-oriented entertainment that runs late into
        the night. Resort towns add beach parties, pool parties with DJs, and hotel entertainment that
        guests can walk to. Cairo and Luxor add the historical shows, where the monuments themselves are
        the stage.
      </p>
      <h2 style={{ fontSize: 'var(--font-size-xl)', margin: '2rem 0 1rem' }}>Desert evenings and Bedouin dinners</h2>
      <p style={{ marginBottom: '1rem', lineHeight: 1.8 }}>
        Outside the cities, the desert evening is the one most guests remember. You are driven out in the
        late afternoon, usually by 4x4 or quad bike, and you eat in a camp: bread baked in the sand,
        grilled meat, sweet tea, and shisha if you want it. Afterwards there is music around a fire, and
        on a clear night the sky is the main event. Families book these constantly because the format
        works for children as well as adults.
      </p>
      <h2 style={{ fontSize: 'var(--font-size-xl)', margin: '2rem 0 1rem' }}>How to book an evening</h2>
      <p style={{ marginBottom: '1rem', lineHeight: 1.8 }}>
        Everything below is booked through ORLUXUS with pickup from your hotel where the operator offers
        it. Tell us the date, the city and how many people, and we confirm the timing and the transfer
        before you pay. If a show is not running on your dates we will say so rather than sell you a
        ticket for an empty room.
      </p>
    </section>
  );
}

export default function EntertainmentPage() {
  // Prices print in the currency the guest picked, at the admin's rates.
  const { format } = useCurrency();
  const { locale, isReady, t } = useLanguage();
  const [events, setEvents] = useState(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/events')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
      .then(data => { if (!cancelled) setEvents(Array.isArray(data) ? data : []); })
      .catch(() => { if (!cancelled) { setLoadError(true); setEvents([]); } });
    return () => { cancelled = true; };
  }, []);

  if (!isReady || events === null) {
    return (
      <main style={{ minHeight: '100vh', paddingBottom: '4rem', background: 'transparent' }}>
        <Navbar />
        <div style={{
          paddingTop: 'calc(var(--nav-height) + 4rem)',
          paddingBottom: '4rem',
          textAlign: 'center',
          background: 'var(--gradient-hero)',
          borderBottom: '1px solid var(--border-subtle)'
        }}>
          <div className="container">
            <h1 className="section-title">Nightlife, Shows and Entertainment in Egypt</h1>
            <p className="section-subtitle">
              Bedouin dinner shows, beach parties, Nile dinner cruises and live music in Hurghada,
              Sharm El Sheikh, Cairo and Luxor.
            </p>
          </div>
        </div>
        <EntertainmentIntro />
        <div className="container" style={{ marginTop: '2rem', opacity: 0.7 }}>Loading the current show list...</div>
      </main>
    );
  }

  const isAr = locale === 'ar';
  const titleOf = (e) => pickLocalized(e, locale) || e.title || e.name || '';
  const descOf = (e) => pickDesc(e, locale);
  const dateOf = (e) => e.date || e.startDate || e.eventDate || '';
  const locOf = (e) => e.location || e.city || e.venue || '';
  const imgOf = (e) => e.image || (Array.isArray(e.images) ? e.images[0] : '') || '';
  const priceOf = (e) => e.price ?? null;
  const linkOf = (e) => e.url || e.link || e.bookingUrl || '';

  return (
    <main style={{ minHeight: '100vh', paddingBottom: '4rem', background: 'transparent' }}>
      <Navbar />
      
      {/* Hero */}
      <div style={{
        paddingTop: 'calc(var(--nav-height) + 4rem)',
        paddingBottom: '4rem',
        textAlign: 'center',
        background: 'var(--gradient-hero)',
        borderBottom: '1px solid var(--border-subtle)'
      }}>
        <div className="container animate-fade-in-up">
          <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>🎭</div>
          <h1 className="section-title">{t('entertainment.title')}</h1>
          <p className="section-subtitle">
            {t('entertainment.subtitle')}
          </p>
        </div>
      </div>

      <EntertainmentIntro />

      <div className="container" style={{ marginTop: '3rem' }}>
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          marginBottom: '2rem',
          flexDirection: isAr ? 'row-reverse' : 'row'
        }}>
          <h2 style={{ fontSize: 'var(--font-size-xl)' }}>{t('entertainment.available')}</h2>
        </div>

        {loadError ? (
          <div className="glass-card" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
            <span style={{ fontSize: '4rem', display: 'block', marginBottom: '1rem', opacity: 0.5 }}>⚠️</span>
            <h3 style={{ marginBottom: '1rem', color: 'var(--text-primary)' }}>
              {isAr ? 'تعذر تحميل الفعاليات. حاول مرة أخرى لاحقاً.' : 'Could not load events. Please try again later.'}
            </h3>
          </div>
        ) : events.length === 0 ? (
          <div className="glass-card" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
            <span style={{ fontSize: '4rem', display: 'block', marginBottom: '1rem', opacity: 0.5 }}>🎟️</span>
            <h3 style={{ marginBottom: '1rem', color: 'var(--text-primary)' }}>
              {t('entertainment.noEvents')}
            </h3>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
            gap: 'var(--space-xl)'
          }}>
            {events.map((ev, idx) => {
              const title = titleOf(ev);
              const desc = descOf(ev);
              const img = imgOf(ev);
              const inner = (
                <div className="glass-card" style={{
                  padding: 0,
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  height: '100%',
                  textDecoration: 'none',
                  color: 'inherit',
                  transition: 'transform 0.2s ease, box-shadow 0.2s ease'
                }}>
                  {img && (
                    <div style={{ width: '100%', height: '180px', overflow: 'hidden', flexShrink: 0 }}>
                      <OptimizedImage src={img} alt={title} width={600} height={360} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                  )}
                  <div style={{ padding: '1.2rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
                    <h3 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', fontWeight: '700', margin: 0 }}>{title}</h3>
                    {desc && (
                      <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                        {desc.length > 160 ? desc.slice(0, 160) + '…' : desc}
                      </p>
                    )}
                    <div style={{ marginTop: 'auto', display: 'flex', flexWrap: 'wrap', gap: '0.6rem', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                      {dateOf(ev) && <span>📅 {dateOf(ev)}</span>}
                      {locOf(ev) && <span>📍 {locOf(ev)}</span>}
                      {priceOf(ev) !== null && <span style={{ color: 'var(--gold-500)', fontWeight: 700 }}>{format(priceOf(ev))}</span>}
                    </div>
                  </div>
                </div>
              );
              return linkOf(ev) ? (
                <a key={ev.id || idx} href={linkOf(ev)} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>{inner}</a>
              ) : (
                <div key={ev.id || idx}>{inner}</div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
