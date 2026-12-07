
'use client';

import { useEffect } from 'react';

export default function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Register Service Worker safely
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          // Check for SW updates silently
          registration.update?.().catch(() => {});
        })
        .catch(() => {});
    }

    // Auto-recover once if a stale deployment causes a ChunkLoadError / failed dynamic import
    const handleChunkFailure = (err) => {
      const msg = String(err?.message || err?.reason?.message || err || '');
      if (
        msg.includes('ChunkLoadError') ||
        msg.includes('Loading chunk') ||
        msg.includes('Failed to fetch dynamically imported module')
      ) {
        try {
          const key = 'orluxus_chunk_reload';
          if (!sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, '1');
            window.location.reload();
          }
        } catch {
          window.location.reload();
        }
      }
    };

    window.addEventListener('error', handleChunkFailure);
    window.addEventListener('unhandledrejection', handleChunkFailure);
    return () => {
      window.removeEventListener('error', handleChunkFailure);
      window.removeEventListener('unhandledrejection', handleChunkFailure);
    };
  }, []);

  return null;
}
