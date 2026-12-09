/**
 * Firebase Admin SDK — server-only.
 *
 * NEVER import this file from a client component or anything reachable
 * from the browser bundle. It bypasses Firestore Security Rules, so it
 * must only run inside route handlers / server code.
 *
 * Credentials, in priority order:
 *   1. FIREBASE_SERVICE_ACCOUNT_B64 — base64-encoded service-account JSON
 *      (safest for dashboards that mangle newlines)
 *   2. FIREBASE_SERVICE_ACCOUNT — raw JSON; literal "\n" sequences inside
 *      private_key are repaired automatically
 */
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

let _adminDb = null;
let _initError = null;

function loadServiceAccount() {
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_B64;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;

  let json;
  if (b64) {
    json = Buffer.from(b64, 'base64').toString('utf8');
  } else if (raw) {
    json = raw;
  } else {
    return null;
  }

  const parsed = JSON.parse(json);
  // Repair private keys whose newlines were flattened by env-var pasting
  if (parsed.private_key && !parsed.private_key.includes('\n')) {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }
  return parsed;
}

export function getAdminDb() {
  if (_adminDb) return _adminDb;
  if (_initError) return null;

  try {
    if (getApps().length === 0) {
      const sa = loadServiceAccount();
      if (!sa) return null;
      initializeApp({
        credential: cert(sa),
        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'orluxus.firebasestorage.app',
      });
    }
    // Honor the same named-database setting as the client SDK
    const dbId = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || '(default)';
    _adminDb = getFirestore(getApps()[0], dbId === '9Evrgg7IPODZgBc21XKQ' ? '(default)' : dbId);
    return _adminDb;
  } catch (e) {
    _initError = e;
    // Loud failure: a misconfigured service account must never silently
    // degrade into the in-memory rate limiter or unauthenticated writes.
    console.error('[firebaseAdmin] init failed — check FIREBASE_SERVICE_ACCOUNT(_B64):', e.message);
    return null;
  }
}

export function getAdminStorage() {
  try {
    const app = getApps()[0];
    return app ? getStorage(app) : null;
  } catch (e) {
    console.error('[firebaseAdmin] getStorage failed:', e.message);
    return null;
  }
}

export function getAdminInitError() {
  return _initError;
}

export function isAdminSdkConfigured() {
  return !!(process.env.FIREBASE_SERVICE_ACCOUNT_B64 || process.env.FIREBASE_SERVICE_ACCOUNT);
}
