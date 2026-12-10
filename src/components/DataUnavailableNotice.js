'use client';

import { useEffect, useState } from 'react';
import { getDataStatus, subscribeDataStatus } from '@/lib/dataStatus';

// Shown when a public dataset failed to load. It never invents content: it says
// the live prices are unavailable and gives the visitor a way to reach a human,
// instead of showing an empty catalogue as if the site had nothing to sell.
export default function DataUnavailableNotice() {
  const [status, setStatus] = useState({});

  useEffect(() => {
    setStatus(getDataStatus());
    return subscribeDataStatus(setStatus);
  }, []);

  const failures = Object.entries(status).filter(([, v]) => v && v.ok === false);
  if (!failures.length) return null;

  const message =
    failures.map(([, v]) => v.message).find(Boolean) ||
    'Live prices and availability are temporarily unavailable. Please try again shortly.';

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        background: '#0b1f3a',
        color: '#f5e6c8',
        borderBottom: '1px solid rgba(212,175,55,0.5)',
        padding: '0.75rem 1rem',
        fontSize: '0.95rem',
        lineHeight: 1.4,
        textAlign: 'center',
      }}
    >
      <span>{message}</span>{' '}
      <a
        href="https://wa.me/201038820019"
        target="_blank"
        rel="noopener noreferrer"
        style={{ color: '#d4af37', textDecoration: 'underline', fontWeight: 600 }}
      >
        Message us on WhatsApp
      </a>
    </div>
  );
}
