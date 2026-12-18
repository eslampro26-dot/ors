/**
 * settingsCache.js — one shared /api/settings request per page load.
 *
 * /api/settings returns the whole public site settings document (~36 KB). The
 * storefront used to fetch it from several independent places (the useSettings
 * hook, the homepage loader, the social-media helper, the reviews widget),
 * which meant four identical requests on a single page view. Everything now
 * goes through here: the first caller starts the request, everyone else shares
 * the same in-flight promise or the cached result.
 */

let _cache = null;
let _promise = null;

export function getSettingsCached(retries = 2) {
  if (_cache) return Promise.resolve(_cache);
  if (_promise) return _promise;

  _promise = (async () => {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const r = await fetch('/api/settings', { cache: 'no-store' });
        if (r.ok) {
          const data = await r.json();
          _cache = data;
          _promise = null;
          return data;
        }
      } catch (e) {
        if (attempt < retries) {
          await new Promise(res => setTimeout(res, 500 * (attempt + 1)));
        }
      }
    }
    _promise = null;
    return {};
  })();

  return _promise;
}

// Call this anywhere to invalidate the cache (after an admin save)
export function invalidateSettingsCache() {
  _cache = null;
  _promise = null;
}
