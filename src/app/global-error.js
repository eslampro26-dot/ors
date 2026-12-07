'use client';

import { useEffect } from 'react';

export default function GlobalError({ error, reset }) {
  useEffect(() => {
    const msg = String(error?.message || '');
    if (
      msg.includes('ChunkLoadError') ||
      msg.includes('Loading chunk') ||
      msg.includes('Failed to fetch dynamically imported module')
    ) {
      try {
        if (!sessionStorage.getItem('orluxus_global_reload')) {
          sessionStorage.setItem('orluxus_global_reload', '1');
          window.location.reload();
        }
      } catch {}
    }
  }, [error]);

  return (
    <html lang="en">
      <body style={{
        margin: 0,
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#FAF8F3',
        color: '#0F2942',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        padding: '24px',
        textAlign: 'center'
      }}>
        <div style={{
          maxWidth: '460px',
          width: '100%',
          background: '#FFFFFF',
          borderRadius: '18px',
          padding: '32px 24px',
          border: '1px solid rgba(201, 162, 39, 0.3)',
          boxShadow: '0 20px 50px rgba(15, 41, 66, 0.08)'
        }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}>✨</div>
          <h2 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 800 }}>
            ORLUXUS
          </h2>
          <p style={{ margin: '0 0 20px 0', color: '#4A5568', fontSize: '0.95rem', lineHeight: 1.6 }}>
            A temporary connection refresh is needed. Click below to reload the page smoothly.
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: '12px 22px',
                borderRadius: '10px',
                border: 'none',
                background: 'linear-gradient(135deg, #D4AF37, #B8860B)',
                color: '#FFFFFF',
                fontWeight: 700,
                cursor: 'pointer',
                fontSize: '0.95rem'
              }}
            >
              🔄 Reload Page
            </button>
            {typeof reset === 'function' && (
              <button
                type="button"
                onClick={() => reset()}
                style={{
                  padding: '12px 18px',
                  borderRadius: '10px',
                  border: '1px solid rgba(15, 41, 66, 0.2)',
                  background: '#FAF8F3',
                  color: '#0F2942',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontSize: '0.95rem'
                }}
              >
                Try Again
              </button>
            )}
          </div>
        </div>
      </body>
    </html>
  );
}
