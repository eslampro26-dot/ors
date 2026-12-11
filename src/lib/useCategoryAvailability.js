'use client';

import { useEffect, useState } from 'react';
import { reportFetchOutcome } from './dataStatus';

// Shared availability index: which city+category tabs actually have trips.
// Returns null while loading (callers should render the full list meanwhile
// to avoid layout shift), then a Set of "slug|category" keys with content.
let cachedSet = null;
let inflight = null;

function loadAvailability() {
  if (cachedSet) return Promise.resolve(cachedSet);
  if (!inflight) {
    inflight = fetch('/api/trips?all=true')
      .then(r => {
        reportFetchOutcome('trips', r);
        return r.ok ? r.json() : [];
      })
      .then(data => {
        const trips = Array.isArray(data) ? data : (data?.trips || []);
        const set = new Set();
        trips.forEach(t => {
          if (!t.deleted && t.slug && t.category) set.add(`${t.slug}|${t.category}`);
        });
        cachedSet = set;
        return set;
      })
      .catch(() => {
        // On failure return an empty set — callers fall back to showing all
        // categories rather than hiding the whole nav on a network error.
        return null;
      })
      .finally(() => { inflight = null; });
  }
  return inflight;
}

export function useCategoryAvailability() {
  const [available, setAvailable] = useState(cachedSet);

  useEffect(() => {
    let cancelled = false;
    loadAvailability().then(set => {
      if (!cancelled && set) setAvailable(set);
    });
    return () => { cancelled = true; };
  }, []);

  return available;
}

export function isCategoryAvailable(available, citySlug, categoryId) {
  // null = still loading or fetch failed → don't hide anything
  if (!available) return true;
  return available.has(`${citySlug}|${categoryId}`);
}
