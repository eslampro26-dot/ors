import crypto from 'crypto';

/**
 * ORLUXUS Security Module
 * Handles admin authentication, API protection, and session management.
 */

// ─── Admin Credentials (from env, lazy loaded at runtime) ───
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';

// Lazy getters — validated at request time, not at build time
function getAdminPassword() {
  const pwd = process.env.ADMIN_PASSWORD;
  if (!pwd) {
    console.warn('WARNING: ADMIN_PASSWORD is not set.');
  }
  return pwd || '';
}

function getApiSecret() {
  return process.env.API_SECRET_TOKEN || '';
}

/**
 * Helper to sign token payload with HMAC-SHA256
 */
function signPayload(payload) {
  const secret = getApiSecret();
  if (!secret) {
    throw new Error('API_SECRET_TOKEN is not configured');
  }
  const serialized = JSON.stringify(payload);
  const base64Payload = Buffer.from(serialized).toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(base64Payload)
    .digest('base64url');
  return `${base64Payload}.${signature}`;
}

/**
 * Helper to verify and decode HMAC-SHA256 signed token
 */
function verifySignedToken(token) {
  const secret = getApiSecret();
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [base64Payload, signature] = parts;
  
  try {
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(base64Payload)
      .digest('base64url');
      
    // Secure constant-time comparison to prevent timing attacks
    const buf1 = Buffer.from(signature);
    const buf2 = Buffer.from(expectedSignature);
    if (buf1.length !== buf2.length || !crypto.timingSafeEqual(buf1, buf2)) {
      return null;
    }
    
    const serialized = Buffer.from(base64Payload, 'base64url').toString('utf-8');
    const payload = JSON.parse(serialized);
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Verify admin credentials (server-side only).
 * @param {string} username
 * @param {string} password
 * @returns {boolean}
 */
export function verifyAdminCredentials(username, password) {
  if (!username || !password) return false;
  const usernameMatch = username.trim() === ADMIN_USERNAME;
  const passwordMatch = password === getAdminPassword();
  return usernameMatch && passwordMatch;
}

/**
 * Generate a cryptographically signed token for the admin.
 * @returns {string}
 */
export function generateAdminToken() {
  const payload = {
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 8, // 8 hours
  };
  return signPayload(payload);
}

/**
 * Verify that a request token is a valid signed admin session.
 * @param {string|null} token
 * @returns {boolean}
 */
export function verifyAdminToken(token) {
  const payload = verifySignedToken(token);
  return payload !== null && payload.role === 'admin';
}

/**
 * True when the request carries a valid signed admin_session cookie.
 * Use inside route handlers for admin-only endpoints.
 * @param {Request} request
 * @returns {boolean}
 */
export function isAdminRequest(request) {
  const token = getCookieFromRequest(request, 'admin_session');
  return verifyAdminToken(token);
}

/**
 * Generate a cryptographically signed token for an agent session.
 * @param {number|string} agentId
 * @param {string} username
 * @returns {string}
 */
export function generateAgentToken(agentId, username) {
  const payload = {
    role: 'agent',
    id: agentId,
    username: username || '',
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 8, // 8 hours
  };
  return signPayload(payload);
}

/**
 * Verify and decode a signed agent session token.
 * @param {string|null} token
 * @returns {{ id: number|string, username: string } | null}
 */
export function verifyAgentToken(token) {
  const payload = verifySignedToken(token);
  if (payload && payload.role === 'agent') {
    // Prefer username for more reliable agent identification
    if (payload.username) {
      return { id: payload.id, username: payload.username };
    }
    return { id: payload.id, username: '' };
  }
  return null;
}


/**
 * Extract session cookie from a Next.js request.
 * @param {Request} request
 * @param {string} cookieName
 * @returns {string|null}
 */
export function getCookieFromRequest(request, cookieName) {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${cookieName}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Verify the API secret token for internal/admin API calls.
 * Removed: the x-api-secret shared-secret path was a backdoor.
 * Server-side authority comes only from the signed admin_session cookie.
 */

/**
 * Create a Set-Cookie header value for admin session (HttpOnly + Secure).
 * @param {string} token
 * @returns {string}
 */
export function buildAdminCookieHeader(token) {
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    `admin_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=28800', // 8 hours
  ];
  if (isProd) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Create a Set-Cookie header value for agent session (HttpOnly + Secure).
 * @param {string} token
 * @returns {string}
 */
export function buildAgentCookieHeader(token) {
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    `agent_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=28800', // 8 hours
  ];
  if (isProd) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Cookie to clear admin session (logout).
 * @returns {string}
 */
export function buildClearAdminCookie() {
  const isProd = process.env.NODE_ENV === 'production';
  return `admin_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${isProd ? '; Secure' : ''}`;
}

/**
 * Cookie to clear agent session (logout).
 * @returns {string}
 */
export function buildClearAgentCookie() {
  const isProd = process.env.NODE_ENV === 'production';
  return `agent_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${isProd ? '; Secure' : ''}`;
}
