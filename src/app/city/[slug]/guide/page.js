import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cities } from '@/lib/data';
import { cityArticles } from '@/lib/cityArticles';
import { BLOG_ARTICLES } from '@/lib/blog-articles';
import Navbar from '@/components/navigation/Navbar';
import MainFooter from '@/components/MainFooter';

export const dynamic = 'force-dynamic';

function Paragraphs({ text }) {
  if (!text) return null;
  return String(text)
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((para, i) => (
      <p key={i} style={{ lineHeight: 1.9, marginBottom: '1.1rem' }}>{para}</p>
    ));
}

// Server-rendered on purpose: the guide used to be a client component, so the
// article text only existed after hydration and Google saw an empty page.
export default async function CityGuidePage({ params }) {
  const { slug } = await params;
  const city = cities.find((c) => c.slug === slug);
  if (!city) notFound();

  const article = cityArticles[slug]?.en;
  if (!article) notFound();

  // Articles written for this city, linked from the guide so the two families
  // of pages point at each other.
  const cityNameLower = (city.nameEn || '').toLowerCase();
  const blogForCity = BLOG_ARTICLES.filter(
    (a) => (a.breadcrumb[1] || '').toLowerCase() === cityNameLower
  );

  return (
    <main style={{ minHeight: '100vh', background: '#0B0B0B', color: '#FFFFFF', paddingBottom: '4rem' }}>
      <Navbar />

      <header style={{
        paddingTop: 'calc(var(--nav-height) + 4rem)',
        paddingBottom: '3rem',
        backgroundImage: `linear-gradient(to bottom, rgba(11,11,11,0.85) 0%, rgba(11,11,11,0.95) 100%), url(${city.image})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        borderBottom: '1px solid var(--border-subtle)',
      }}>
        <div className="container">
          <Link href={`/city/${slug}`} style={{ display: 'inline-block', color: 'var(--gold-500)', textDecoration: 'none', fontWeight: 600, marginBottom: '2rem' }}>
            ← Back to {city.nameEn}
          </Link>
          <span style={{ color: 'var(--gold-400)', fontWeight: 700, letterSpacing: '3px', textTransform: 'uppercase', fontSize: '0.75rem', display: 'block', marginBottom: '0.5rem' }}>
            Exclusive travel guide
          </span>
          <h1 style={{ fontSize: 'clamp(2rem, 5vw, 3rem)', fontFamily: 'var(--font-title)', fontWeight: 900, lineHeight: 1.2, margin: '0 0 1rem 0' }}>
            {article.title}
          </h1>
          <p style={{ color: 'var(--gold-500)', fontSize: '1.15rem', fontStyle: 'italic', margin: 0, fontFamily: 'var(--font-title)' }}>
            {article.subtitle}
          </p>
        </div>
      </header>

      <article className="container" style={{ maxWidth: '820px', marginTop: '3rem' }}>
        {article.introduction && (
          <section style={{ marginBottom: '2.5rem' }}>
            <Paragraphs text={article.introduction} />
          </section>
        )}

        {Array.isArray(article.chapters) && article.chapters.map((chapter, i) => (
          <section key={i} style={{ marginBottom: '2.5rem' }}>
            <h2 style={{ fontFamily: 'var(--font-title)', color: 'var(--gold-400)', fontSize: '1.5rem', marginBottom: '0.9rem' }}>
              {chapter.title}
            </h2>
            <Paragraphs text={chapter.content} />
          </section>
        ))}

        {article.conclusion && (
          <section style={{ marginBottom: '2.5rem' }}>
            <h2 style={{ fontFamily: 'var(--font-title)', color: 'var(--gold-400)', fontSize: '1.5rem', marginBottom: '0.9rem' }}>
              In short
            </h2>
            <Paragraphs text={article.conclusion} />
          </section>
        )}

        {Array.isArray(article.sources) && article.sources.length > 0 && (
          <section style={{ marginBottom: '2.5rem', opacity: 0.75, fontSize: '0.9rem' }}>
            <h2 style={{ fontSize: '1.1rem', marginBottom: '0.6rem' }}>Sources</h2>
            <ul style={{ lineHeight: 1.8, paddingLeft: '1.2rem' }}>
              {article.sources.map((s, i) => (
                <li key={i}>{typeof s === 'string' ? s : (s?.title || s?.name || '')}</li>
              ))}
            </ul>
          </section>
        )}

        {blogForCity.length > 0 && (
          <section style={{ marginTop: '2.5rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1.5rem' }}>
            <h2 style={{ fontFamily: 'var(--font-title)', color: 'var(--gold-400)', fontSize: '1.35rem', marginBottom: '0.8rem' }}>
              Practical guides for {city.nameEn}
            </h2>
            <ul style={{ lineHeight: 2 }}>
              {blogForCity.map((a) => (
                <li key={a.slug}>
                  <Link href={`/blog/${a.slug}`}>{a.h1}</Link>
                  <div style={{ opacity: 0.75, fontSize: '0.9rem' }}>{a.description}</div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '2rem' }}>
          <Link href={`/city/${slug}/tours`} className="btn btn-primary">See tours in {city.nameEn}</Link>
          <Link href={`/city/${slug}`} className="btn btn-secondary">Back to {city.nameEn}</Link>
        </div>
      </article>

      <MainFooter />
    </main>
  );
}
