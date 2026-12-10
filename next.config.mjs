/** @type {import('next').NextConfig} */
const nextConfig = {
  // ─── Image Optimization ───
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'plus.unsplash.com' },
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: '*.googleusercontent.com' },
      { protocol: 'https', hostname: 'firebasestorage.googleapis.com' },
      { protocol: 'https', hostname: '*.firebasestorage.app' },
    ],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    qualities: [75, 80, 85, 90],
    minimumCacheTTL: 60 * 60 * 24 * 365, // 1 year for CDN
    unoptimized: false,
  },

  // ─── CDN & Cache Headers ───
  async headers() {
    return [
      {
        // Service Worker & Manifest: always revalidate so PWA updates arrive immediately
        source: '/(sw\\.js|manifest\\.json)',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
      {
        // Static assets: aggressive caching for CDN
        source: '/:path*(\\.ico|\\.png|\\.jpg|\\.jpeg|\\.gif|\\.svg|\\.webp|\\.avif|\\.woff2|\\.woff|\\.ttf|\\.eot)',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
      {
        // HTML pages: short cache with revalidation.
        // /api/* is excluded on purpose: this catch-all overrides whatever a
        // route handler sets, which turned a 503 "unavailable" response into a
        // publicly cacheable one for an hour. API routes and the middleware own
        // their own cache policy.
        source: '/((?!api/).*)',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate, s-maxage=3600' },
          { key: 'X-Content-Language', value: 'en, ar' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ];
  },

  // ─── Redirects ───
  async redirects() {
    return [
      // 301 Permanent Redirect for legacy locale prefixes -> canonical clean URLs
      {
        source: '/:locale(ar|de|fr|es|it|ru|tr)',
        destination: '/',
        permanent: true,
      },
      {
        source: '/:locale(ar|de|fr|es|it|ru|tr)/',
        destination: '/',
        permanent: true,
      },
      {
        source: '/:locale(ar|de|fr|es|it|ru|tr)/:path*',
        destination: '/:path*',
        permanent: true,
      },
    ];
  },

  // ─── Performance Optimizations ───
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  poweredByHeader: false, // Security: remove X-Powered-By
  compress: true, // Enable gzip compression
  reactStrictMode: true,
  productionBrowserSourceMaps: false, // Disable source maps in production for smaller bundle
};

export default nextConfig;
