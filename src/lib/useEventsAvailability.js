'use client';

import { useEffect, useState } from 'react';

// Shared events-availability flag: true once /api/events returns a non-empty
// list. Returns null while loading or on failure so callers keep the link
// visible rather than hiding nav on a network error.
let cachedHasEvents = null;
let inflight = null;

function loadEvents() {
  if (cachedHasEvents !== null) return Promise.resolve(cachedHasEvents);
  if (!inflight) {
    inflight = fetch('/api/events')
      .then(r => (r.ok ? r.json() : []))
      .then(data => {
        const has = Array.isArray(data) && data.length > 0;
        cachedHasEvents = has;
        return has;
      })
      .catch(() => null)
      .finally(() => { inflight = null; });
  }
  return inflight;
}

export function useEventsAvailability() {
  const [hasEvents, setHasEvents] = useState(cachedHasEvents);

  useEffect(() => {
    let cancelled = false;
    loadEvents().then(v => {
      if (!cancelled && v !== null) setHasEvents(v);
    });
    return () => { cancelled = true; };
  }, []);

  return hasEvents;
}
