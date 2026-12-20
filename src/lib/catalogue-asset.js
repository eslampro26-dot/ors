const LEGACY_PROXY = /^\/(?:api)\/(trip-image|media)\?([^#]+)$/;
const SAFE_SEGMENT = /^[A-Za-z0-9_.-]+$/;

export function catalogueBlobPath(kind, segments) {
  if (!Array.isArray(segments) || segments.length < 2 ||
      segments.some(part => typeof part !== 'string' || !SAFE_SEGMENT.test(part) || part.includes('..'))) return null;
  if (kind === 'trip-image') {
    if (segments[0] !== 'trips' || !/\.(webp|jpe?g|png)$/i.test(segments.at(-1))) return null;
  } else if (kind === 'media') {
    if (!['uploads', 'settings'].includes(segments[0])) return null;
  } else {
    return null;
  }
  return segments.join('/');
}

export function currentCatalogueAssetUrl(value) {
  if (typeof value !== 'string') return value;
  const match = value.match(LEGACY_PROXY);
  if (!match) return value;
  const [, kind, query] = match;
  const segments = new URLSearchParams(query).get('path')?.split('/');
  if (!catalogueBlobPath(kind, segments)) return value;
  // A brand-new path bypasses previously cached one-year immutable responses.
  // Blob identity lives in the route path, never in a query parameter.
  return `/api/catalogue-asset/v2/${kind}/${segments.map(encodeURIComponent).join('/')}`;
}

export function currentCatalogueAssetUrls(value) {
  if (typeof value === 'string') return currentCatalogueAssetUrl(value);
  if (Array.isArray(value)) return value.map(currentCatalogueAssetUrls);
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, currentCatalogueAssetUrls(entry)]));
  }
  return value;
}
