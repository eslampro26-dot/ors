'use client';

import { useContext } from 'react';
import Link from 'next/link';
import { LanguageContext } from '@/context/LanguageContext';

const FALLBACK = {
  title: 'Page Not Found',
  desc: 'The page you are looking for does not exist or has been moved. Let us take you back home.',
  back: 'Back to Home',
};

export default function NotFound() {
  const ctx = useContext(LanguageContext);
  const t = ctx && typeof ctx.t === 'function' ? ctx.t : null;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '80vh',
      padding: '3rem',
      textAlign: 'center',
      background: 'var(--bg-primary)'
    }}>
      <div style={{ fontSize: '6rem', fontWeight: '900', marginBottom: '1rem', background: 'linear-gradient(135deg, var(--gold-400), var(--gold-700))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>404</div>
      <h1 style={{
        fontSize: '2rem',
        fontWeight: '800',
        color: 'var(--text-primary)',
        marginBottom: '1rem'
      }}>
        {t ? t('common.pageNotFound') : FALLBACK.title}
      </h1>
      <p style={{
        color: 'var(--text-secondary)',
        fontSize: '1.1rem',
        lineHeight: '1.6',
        maxWidth: '500px',
        marginBottom: '2rem'
      }}>
        {t ? t('common.pageNotFoundDesc') : FALLBACK.desc}
      </p>
      <Link
        href="/"
        style={{
          padding: '12px 28px',
          background: 'linear-gradient(135deg, var(--gold-400), var(--gold-700))',
          color: 'white',
          border: 'none',
          borderRadius: '999px',
          fontWeight: 'bold',
          fontSize: '1rem',
          cursor: 'pointer',
          textDecoration: 'none',
          boxShadow: '0 4px 15px rgba(251, 191, 36, 0.3)'
        }}
      >
        {t ? t('common.backHome') : FALLBACK.back}
      </Link>
    </div>
  );
}
