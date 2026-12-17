// Rate limiter with a shared backend so it works across Vercel instances.
// Backend order: Firebase Admin SDK (server-only, bypasses Security Rules)
// → Upstash Redis (if env configured) → in-memory.
import { getAdminDb, getAdminInitError, isAdminSdkConfigured } from './firebaseAdmin';

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const useUpstash = !!(REDIS_URL && REDIS_TOKEN);

const localAttempts = new Map();

/**
 * Extracts client IP. Only trusts x-forwarded-for when the request actually
 * came through a trusted proxy (Vercel sets x-real-ip / x-vercel-forwarded-for).
 */
export function getClientIp(request) {
  if (request.ip) return request.ip;
  const vercelIp = request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-real-ip');
  if (vercelIp) return vercelIp.split(',')[0].trim();
  return '127.0.0.1';
}

async function redisCmd(...args) {
  try {
    const res = await fetch(`${REDIS_URL}/${args.map(encodeURIComponent).join('/')}`, {
      headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
      cache: 'no-store',
    });
    const json = await res.json();
    return json.result;
  } catch {
    return null;
  }
}

async function upstashCheck(key, maxAttempts, windowMs) {
  const now = Date.now();
  const windowKey = `${key}:${Math.floor(now / windowMs)}`;
  const count = await redisCmd('INCR', windowKey);
  if (count === null) return null;
  if (count === 1) await redisCmd('EXPIRE', windowKey, String(Math.ceil(windowMs / 1000)));
  const allowed = Number(count) <= maxAttempts;
  return allowed
    ? { allowed: true, remaining: maxAttempts - Number(count) }
    : { allowed: false, retryAfter: Math.ceil(windowMs / 1000) };
}

async function adminFirestoreCheck(key, maxAttempts, windowMs) {
  const adminDb = getAdminDb();
  if (!adminDb) return null;
  try {
    const { FieldValue } = await import('firebase-admin/firestore');
    const ref = adminDb.collection('rate_limits').doc(key.replace(/[^a-zA-Z0-9_-]/g, '_'));
    const snap = await ref.get();
    const now = Date.now();
    const record = snap.exists ? snap.data() : null;

    if (!record || now > record.resetAt) {
      await ref.set({ count: 1, resetAt: now + windowMs });
      return { allowed: true, remaining: maxAttempts - 1 };
    }
    if (record.count >= maxAttempts) {
      return { allowed: false, retryAfter: Math.ceil((record.resetAt - now) / 1000) };
    }
    await ref.update({ count: FieldValue.increment(1) });
    return { allowed: true, remaining: maxAttempts - record.count - 1 };
  } catch {
    return null; // fall through
  }
}

function memoryCheck(key, maxAttempts, windowMs) {
  const now = Date.now();
  const record = localAttempts.get(key);
  if (!record || now > record.resetAt) {
    localAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxAttempts - 1 };
  }
  if (record.count >= maxAttempts) {
    return { allowed: false, retryAfter: Math.ceil((record.resetAt - now) / 1000) };
  }
  record.count += 1;
  return { allowed: true, remaining: maxAttempts - record.count };
}

/**
 * Check rate limit. Returns { allowed, remaining?, retryAfter? }.
 * @param {string} ipOrKey - client IP or any throttle key
 * @param {string} actionType
 * @param {number} maxAttempts
 * @param {number} windowMs
 */
export async function checkRateLimit(ipOrKey, actionType, maxAttempts, windowMs) {
  const key = `${ipOrKey}_${actionType}`;

  // If a service account is configured but failed to initialise, fail
  // closed — a silently-degraded limiter is worse than no limiter.
  if (isAdminSdkConfigured() && getAdminInitError()) {
    console.error('[rate-limiter] Admin SDK init failed — denying request (fail closed)');
    return { allowed: false, retryAfter: 60 };
  }

  if (useUpstash) {
    const res = await upstashCheck(key, maxAttempts, windowMs);
    if (res) return res;
  }

  const adminRes = await adminFirestoreCheck(key, maxAttempts, windowMs);
  if (adminRes) return adminRes;

  return memoryCheck(key, maxAttempts, windowMs);
}

/**
 * Read the current window without counting anything.
 * Used where only failures should count: the caller peeks first, refuses the
 * request when the window is already full, and records a hit only on failure.
 * Returns { blocked, retryAfter?, remaining? }.
 */
export async function peekRateLimit(ipOrKey, actionType, maxAttempts, windowMs) {
  const key = `${ipOrKey}_${actionType}`;
  const now = Date.now();

  if (useUpstash) {
    const windowKey = `${key}:${Math.floor(now / windowMs)}`;
    const value = await redisCmd('GET', windowKey);
    if (value !== null) {
      const count = Number(value) || 0;
      if (count >= maxAttempts) return { blocked: true, retryAfter: Math.ceil(windowMs / 1000) };
      return { blocked: false, remaining: maxAttempts - count };
    }
    return { blocked: false, remaining: maxAttempts };
  }

  const adminDb = getAdminDb();
  if (adminDb) {
    try {
      const ref = adminDb.collection('rate_limits').doc(key.replace(/[^a-zA-Z0-9_-]/g, '_'));
      const snap = await ref.get();
      const record = snap.exists ? snap.data() : null;
      if (record && now <= record.resetAt) {
        if (record.count >= maxAttempts) {
          return { blocked: true, retryAfter: Math.ceil((record.resetAt - now) / 1000) };
        }
        return { blocked: false, remaining: maxAttempts - record.count };
      }
      return { blocked: false, remaining: maxAttempts };
    } catch {
      // fall through to the in-memory window
    }
  }

  const record = localAttempts.get(key);
  if (record && now <= record.resetAt) {
    if (record.count >= maxAttempts) {
      return { blocked: true, retryAfter: Math.ceil((record.resetAt - now) / 1000) };
    }
    return { blocked: false, remaining: maxAttempts - record.count };
  }
  return { blocked: false, remaining: maxAttempts };
}

/**
 * Forget the current window. Called after a successful sign-in so the failures
 * that came before it do not count against the next attempt.
 */
export async function clearRateLimit(ipOrKey, actionType, windowMs = 15 * 60 * 1000) {
  const key = `${ipOrKey}_${actionType}`;
  localAttempts.delete(key);

  if (useUpstash) {
    await redisCmd('DEL', `${key}:${Math.floor(Date.now() / windowMs)}`);
  }

  const adminDb = getAdminDb();
  if (adminDb) {
    try {
      await adminDb.collection('rate_limits').doc(key.replace(/[^a-zA-Z0-9_-]/g, '_')).delete();
    } catch {
      // best effort: the window expires on its own
    }
  }
}
