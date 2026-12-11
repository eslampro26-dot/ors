import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BLOG_ARTICLES, getArticle } from '@/lib/blog-articles';
import { cities } from '@/lib/data';
import Navbar from '@/components/navigation/Navbar';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';

// Static article pages: the copy is in the HTML, no Firestore read, no hydration
// needed for the text to be indexable.
export const dynamicParams = false;

export function generateStaticParams() {
  return BLOG_ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) return { title: 'Article not found | ORLUXUS', robots: { index: false, follow: true } };
  const canonical = `${SITE_URL}/blog/${article.slug}`;
  return {
    title: article.title,
    description: article.description,
    metadataBase: new URL(SITE_URL),
    alternates: { canonical, languages: { en: canonical, 'x-default': canonical } },
    openGraph: {
      title: article.title,
      description: article.description,
      url: canonical,
      siteName: 'ORLUXUS',
      type: 'article',
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      images: [{ url: `${SITE_URL}/og-image.jpg`, width: 1200, height: 630, alt: article.h1 }],
    },
    twitter: { card: 'summary_large_image', title: article.title, description: article.description, images: [`${SITE_URL}/og-image.jpg`] },
    robots: { index: true, follow: true },
  };
}


// Article tables are wider than a phone column. Wrap every table in a scroll
// container here, in the renderer, so no article has to carry its own markup.
function withScrollableTables(html) {
  if (!html) return html;
  return String(html)
    .replace(/<table/g, '<div class="article-table-wrap"><table')
    .replace(/<\/table>/g, '</table></div>');
}

function breadcrumbItems(article) {
  // Home / Hurghada / Blog / <article>. The city step comes from the writer's
  // breadcrumb line; the third step is the blog index, which is where the URL
  // actually lives now.
  const city = article.breadcrumb[1] || '';
  const citySlug = city.toLowerCase().replace(/\s+/g, '-');
  const isRealCity = cities.some((c) => c.slug === citySlug);
  const items = [{ name: 'Home', path: '/' }];
  if (city && isRealCity) items.push({ name: city, path: `/city/${citySlug}` });
  items.push({ name: 'Blog', path: '/blog' });
  items.push({ name: article.h1, path: `/blog/${article.slug}` });
  return items;
}

export default async function BlogArticlePage({ params }) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();

  const canonical = `${SITE_URL}/blog/${article.slug}`;
  const crumbs = breadcrumbItems(article);

  const articleJson = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.h1,
    description: article.description,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    image: [`${SITE_URL}/og-image.jpg`],
    author: { '@type': 'Organization', name: 'ORLUXUS', url: SITE_URL },
    publisher: {
      '@type': 'Organization',
      name: 'ORLUXUS',
      logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo_gold_full.png` },
    },
  };
  const breadcrumbJson = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: `${SITE_URL}${c.path}`,
    })),
  };
  const faqJson = article.faqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: article.faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  } : null;

  return (
    <main style={{ minHeight: '100vh', background: 'transparent' }}>
      <Navbar />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJson) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJson) }} />
      {faqJson && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJson) }} />}

      <article className="container" style={{ paddingTop: 'calc(var(--nav-height) + 2.5rem)', paddingBottom: '4rem', maxWidth: '820px' }}>
        <nav aria-label="Breadcrumb" style={{ fontSize: '0.85rem', marginBottom: '1.5rem', opacity: 0.8 }}>
          {crumbs.map((c, i) => (
            <span key={c.path}>
              {i > 0 && ' / '}
              {i === crumbs.length - 1 ? c.name : <Link href={c.path}>{c.name}</Link>}
            </span>
          ))}
        </nav>

        <h1 style={{ fontFamily: 'var(--font-title)', fontSize: 'clamp(1.9rem, 4vw, 2.8rem)', lineHeight: 1.2, marginBottom: '1rem' }}>
          {article.h1}
        </h1>
        <p style={{ fontSize: '0.85rem', opacity: 0.7, marginBottom: '2rem' }}>
          Checked {new Date(article.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>

        <div className="article-body" dangerouslySetInnerHTML={{ __html: withScrollableTables(article.html) }} />

        {article.faqHtml && (
          <section style={{ marginTop: '2.5rem' }}>
            <div className="article-body" dangerouslySetInnerHTML={{ __html: withScrollableTables('<h2>Questions people ask</h2>' + article.faqHtml.replace(/^<h2>Questions people ask<\/h2>\s*/, '')) }} />
          </section>
        )}

        <section style={{ marginTop: '3rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1.5rem' }}>
          <h2 style={{ fontSize: '1.2rem', marginBottom: '0.8rem' }}>More Hurghada guides</h2>
          <ul style={{ lineHeight: 2 }}>
            {BLOG_ARTICLES.filter((a) => a.slug !== article.slug).map((a) => (
              <li key={a.slug}><Link href={`/blog/${a.slug}`}>{a.h1}</Link></li>
            ))}
          </ul>
        </section>
      </article>

    </main>
  );
}
