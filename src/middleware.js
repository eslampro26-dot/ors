import { NextResponse } from 'next/server';
import { cities } from '@/lib/data';

// Slugs of the published /blog articles. Update when an article is added.
const BLOG_SLUGS = new Set([
  'hurghada-excursion-prices',
  'giftun-island-orange-bay',
  'luxor-day-trip-from-hurghada',
  'hurghada-desert-safari-quad-or-jeep',
  'best-time-to-visit-hurghada',
  'hurghada-or-sharm-el-sheikh',
  'diving-for-beginners-hurghada',
  'three-days-in-hurghada',
]);

// Next answers a soft 404 (status 200) for notFound() inside these dynamic
// routes, because the response has already started streaming. Rewriting to a
// path the router does not match produces a real 404 with the branded page.
const NOT_FOUND_PATH = '/__orluxus_not_found';

/**
 * ORLUXUS Next.js Edge Middleware
 * 
 * 1. Admin Route Protection:
 *    - Protects /orluxus-management/* (redirects unauthorized to /orluxus-management/login)
 *    - Protects /api/admin/* (returns 401 Unauthorized for unauthorized requests)
 *    - Redirects authenticated admins away from /orluxus-management/login to /orluxus-management
 * 
 * 2. Security Headers & Strict CSP (A+ Rating):
 *    - Generates per-request cryptographic nonce using Web Crypto API
 *    - Strict Content-Security-Policy with 'strict-dynamic' and nonce
 *    - Full support for Firebase, PayTabs, PayPal, Google Fonts, and Google Analytics
 *    - HSTS (Strict-Transport-Security), X-Frame-Options, X-Content-Type-Options
 */

const API_SECRET = process.env.API_SECRET_TOKEN || '';

// Convert base64url string to Uint8Array (Web Standards / Edge Runtime)
function base64UrlToUint8Array(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// Cryptographically verify admin token using Web Crypto API (HMAC-SHA256)
async function verifyAdminSessionToken(token) {
  if (!API_SECRET || !token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [base64Payload, signature] = parts;

  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(API_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const sigBytes = base64UrlToUint8Array(signature);
    const dataBytes = encoder.encode(base64Payload);
    const isValid = await crypto.subtle.verify('HMAC', key, sigBytes, dataBytes);
    if (!isValid) return false;

    // Decode and validate payload contents and expiration
    const jsonStr = atob(base64Payload.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(jsonStr);

    if (!payload || payload.role !== 'admin') return false;
    if (typeof payload.exp === 'number' && Date.now() > payload.exp) return false;

    return true;
  } catch {
    return false;
  }
}

// External services whitelist for CSP
const CSP_CONFIG = {
  defaultSrc: ["'self'"],
  scriptSrc: [
    "'self'",
    "https://www.paypal.com",
    "https://www.paypalobjects.com",
    "https://apis.google.com",
    "https://*.googletagmanager.com",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://accounts.google.com",
  ],
  styleSrc: [
    "'self'",
    "'unsafe-inline'", // Required for emotion / styled-jsx / CSS modules in Next.js
    "https://fonts.googleapis.com",
  ],
  fontSrc: [
    "'self'",
    "https://fonts.gstatic.com",
    "data:",
  ],
  imgSrc: [
    "'self'",
    "data:",
    "blob:",
    "https://images.unsplash.com",
    "https://plus.unsplash.com",
    "https://res.cloudinary.com",
    "https://*.googleusercontent.com",
    "https://firebasestorage.googleapis.com",
    "https://*.firebasestorage.app",
    "https://www.google.com",
    "https://*.google.com",
    "https://www.paypalobjects.com",
  ],
  mediaSrc: [
    "'self'",
    "https://assets.mixkit.co",
    "data:",
    "blob:",
  ],
  connectSrc: [
    "'self'",
    "https://*.firebaseio.com",
    "https://*.googleapis.com",
    "https://*.firebasestorage.app",
    "https://www.paypal.com",
    "https://firestore.googleapis.com",
    "https://*.firestore.googleapis.com",
    "https://*.firebaseapp.com",
    "https://identitytoolkit.googleapis.com",
    "https://securetoken.googleapis.com",
    "https://*.googletagmanager.com",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
  ],
  frameSrc: [
    "'self'",
    "https://www.paypal.com",
    "https://orluxus.firebaseapp.com",
    "https://*.firebaseapp.com",
    "https://*.youtube.com",
    "https://*.youtube-nocookie.com",
    "https://player.vimeo.com",
    "https://*.vimeo.com",
    "https://accounts.google.com",
    "https://maps.google.com",
    "https://www.google.com",
    "https://*.google.com",
  ],
  formAction: [
    "'self'",
    "https://www.paypal.com",
  ],
};

function generateCsp(nonce) {
  // Per-request nonce + strict-dynamic: only scripts carrying this request's
  // nonce (Next.js framework scripts and explicitly nonced inline scripts)
  // may execute. Host sources remain only as a legacy-browser fallback —
  // 'unsafe-inline' is deliberately absent.
  const scriptSources = [
    `'self'`,
    `'nonce-${nonce}'`,
    `'strict-dynamic'`,
    ...CSP_CONFIG.scriptSrc,
  ].join(' ');

  return [
    `default-src ${CSP_CONFIG.defaultSrc.join(' ')}`,
    `script-src ${scriptSources}`,
    `style-src ${CSP_CONFIG.styleSrc.join(' ')}`,
    `font-src ${CSP_CONFIG.fontSrc.join(' ')}`,
    `img-src ${CSP_CONFIG.imgSrc.join(' ')}`,
    `media-src ${CSP_CONFIG.mediaSrc.join(' ')}`,
    `connect-src ${CSP_CONFIG.connectSrc.join(' ')}`,
    `frame-src ${CSP_CONFIG.frameSrc.join(' ')}`,
    `form-action ${CSP_CONFIG.formAction.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "upgrade-insecure-requests",
  ].join('; ');
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;

  // NOTE: no malformed-JSON guard here. Reading the body in middleware
  // (request.clone().json()) consumes the request stream on some runtimes,
  // which left every POST API route with an empty body. Route handlers
  // already parse their own body inside try/catch.

  // ─── 1. Admin Authentication Protection ───
  const adminCookie = request.cookies.get('admin_session')?.value;
  const isAuthorizedAdmin = await verifyAdminSessionToken(adminCookie);

  // If already authenticated and visiting /orluxus-management/login -> redirect to /orluxus-management
  if (pathname === '/orluxus-management/login') {
    if (isAuthorizedAdmin) {
      return NextResponse.redirect(new URL('/orluxus-management', request.url));
    }
  }

  // Protect Admin Dashboard Routes (/orluxus-management/*)
  if (pathname.startsWith('/orluxus-management') && pathname !== '/orluxus-management/login') {
    if (!isAuthorizedAdmin) {
      const loginUrl = new URL('/orluxus-management/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Protect Admin API Routes (/api/admin/*)
  if (pathname.startsWith('/api/admin')) {
    if (!isAuthorizedAdmin) {
      return NextResponse.json(
        { error: 'Unauthorized: Admin authentication required.' },
        { status: 401, headers: { 'Cache-Control': 'no-store', 'Vary': 'Cookie' } }
      );
    }
  }

  // ─── 1b. Real 404s for slugs that cannot exist ───
  if (pathname === NOT_FOUND_PATH) {
    return NextResponse.next();
  }
  const cityMatch = pathname.match(/^\/city\/([^/]+)(?:\/([^/]+))?\/?$/);
  if (cityMatch) {
    const [, citySlug, second] = cityMatch;
    const city = cities.find((c) => c.slug === citySlug);
    // 'tours' and 'guide' are real sub-routes for every city even though neither
    // is a category id, so they must not be caught by the unknown-slug guard.
    // 'tours' only exists as a page for four cities and 'guide' only for the
    // cities that have a written guide; anything else must 404, not render the
    // not-found body with a 200.
    const TOURS_CITIES = new Set(['hurghada', 'sharm-el-sheikh', 'cairo', 'luxor']);
    const GUIDE_CITIES = new Set(['hurghada', 'sharm-el-sheikh', 'marsa-alam', 'north-coast']);
    const alwaysAllowed = new Set();
    if (second === 'tours' && TOURS_CITIES.has(citySlug)) alwaysAllowed.add('tours');
    if (second === 'guide' && GUIDE_CITIES.has(citySlug)) alwaysAllowed.add('guide');
    const cityCats = (city?.categories || []).map((c) => c.id);
    const mergedSectionAllowed = second === 'restaurants-cafes'
      && (cityCats.includes('restaurants') || cityCats.includes('cafes'));
    const isKnown = Boolean(city) && (!second || alwaysAllowed.has(second) || mergedSectionAllowed || cityCats.includes(second));
    if (!isKnown) {
      return NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
    }
  }
  const blogMatch = pathname.match(/^\/blog\/([^/]+)\/?$/);
  if (blogMatch && !BLOG_SLUGS.has(blogMatch[1])) {
    return NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
  }

  // ─── 2. Nonce Generation & Strict Security Headers ───
  // The nonce must be identical for every response of a given deployment.
  // Netlify stores rendered HTML in its durable cache, and the CSP header is
  // rebuilt on each request; a per-request nonce therefore never matches the
  // nonce baked into a cached body, the browser blocks every inline script and
  // React never hydrates - the visitor sits on the loading fallback forever.
  // CSP_NONCE is a random value set per deployment; the fallback keeps the
  // per-request behaviour for local development.
  const nonce = process.env.CSP_NONCE || btoa(crypto.randomUUID()).replace(/=/g, '');
  const cspHeader = generateCsp(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  // Strict security headers for A+ rating on SecurityHeaders & PageSpeed Insights
  response.headers.set('Content-Security-Policy', cspHeader);
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  response.headers.set('X-XSS-Protection', '1; mode=block');

  // API responses may carry PII or depend on auth cookies — never let shared
  // caches store them, and always vary on Cookie so a cached response cannot
  // leak across sessions. Public catalog GETs are the exception: they are
  // anonymous, identical for every visitor, and set their own explicit
  // s-maxage policy in the route handler.
  const isPublicCatalogGet =
    request.method === 'GET' &&
    (pathname === '/api/trips' ||
      pathname === '/api/packages' ||
      pathname === '/api/settings' ||
      pathname === '/api/reviews' ||
      pathname === '/api/events' ||
      pathname === '/api/exchange-rates');

  // Image proxies are anonymous, identical for every visitor, and set their
  // own immutable Cache-Control in the route handler. Letting the blanket
  // no-store rule below overwrite it forced every photo to re-download on
  // every page load (the single biggest cause of slow loads on mobile).
  const isCacheableImageGet =
    request.method === 'GET' &&
    (pathname === '/api/media' || pathname === '/api/trip-image' ||
      pathname.startsWith('/api/catalogue-asset/v2/'));

  if (pathname.startsWith('/api/') && !isPublicCatalogGet && !isCacheableImageGet) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    response.headers.set('Vary', 'Cookie');
  }

  // HTML must never be served from a shared cache. The CSP above carries a
  // nonce that is baked into the HTML at render time; Netlify's durable cache
  // stores the body but the header is regenerated on every request, so a
  // cached page arrives with a nonce that no longer matches its own inline
  // scripts. The browser then blocks every one of them, React never hydrates,
  // and the visitor is left on the loading fallback forever - a pale page with
  // a spinner and no content. Keeping HTML out of the CDN cache keeps the
  // header and the body from the same render.
  const isStaticAsset = /\.(?:js|mjs|css|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|otf|map|json|txt|xml|webmanifest)$/i.test(pathname);
  const isHtmlPage = !pathname.startsWith('/api/') && !pathname.startsWith('/_next/') && !isStaticAsset;
  if (isHtmlPage) {
    response.headers.set('Cache-Control', 'private, no-cache, no-store, max-age=0, must-revalidate');
    response.headers.set('Netlify-CDN-Cache-Control', 'no-store');
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, sitemap.xml, robots.txt
     * - Static image and media assets (.png, .jpg, .svg, .webp, .avif, .ico)
     */
    '/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2)$).*)',
  ],
};
