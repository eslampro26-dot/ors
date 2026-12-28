
// Firebase Admin SDK persistence layer — SERVER ONLY.
// Bypasses Firestore Security Rules. Never import from client code.
import { getAdminDb, isAdminSdkConfigured } from './firebaseAdmin';
import {
  collection, doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query, where, orderBy, limit, increment
} from './firestoreAdminCompat';
import { computeBookingCommission, isConfirmedStatus } from './commission';

// Lazily resolve the Admin Firestore instance so a missing
// FIREBASE_SERVICE_ACCOUNT env fails loudly per-call, not at import time.
function adb() {
  const d = getAdminDb();
  if (!d) {
    throw new Error('Firebase Admin SDK is not configured (FIREBASE_SERVICE_ACCOUNT_B64/FIREBASE_SERVICE_ACCOUNT missing or invalid)');
  }
  return d;
}

// Helper for exact local date YYYY-MM-DD (prevents UTC timezone offset date shift)
export function getLocalDateString(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// ==========================================
// CIRCUIT BREAKER - منع تكرار أخطاء Firebase
// ==========================================
const _circuitBreaker = {
  tripped: false,        // هل تم تفعيل القاطع؟
  trippedAt: null,       // متى تم تفعيله؟
  resetAfterMs: 60000,   // إعادة المحاولة بعد 60 ثانية
  errorLogged: false,    // هل تم طباعة رسالة الخطأ؟

  isOpen() {
    if (!this.tripped) return false;
    // إعادة الضبط التلقائي بعد المدة المحددة
    if (Date.now() - this.trippedAt > this.resetAfterMs) {
      this.tripped = false;
      this.errorLogged = false;
      return false;
    }
    return true;
  },

  trip(error) {
    this.tripped = true;
    this.trippedAt = Date.now();
    if (!this.errorLogged) {
      this.errorLogged = true;
      const isPermissionError = error?.message?.includes('permission') || error?.code === 'permission-denied';
      if (isPermissionError) {
        console.warn(
          '[ORLUXUS] Firebase Firestore: صلاحيات القراءة غير متاحة.\n' +
          'سيتم استخدام البيانات المحلية (sampleTrips) كبديل.\n' +
          'لتفعيل Firebase: عدّل Firestore Security Rules من لوحة Firebase Console.'
        );
      } else {
        console.warn('[ORLUXUS] Firebase غير متاح - يتم استخدام البيانات المحلية كبديل:', error?.message);
      }
    }
  }
};

// Read operations: no artificial timeout - let Firestore use its native offline cache
// Write operations: generous 60s safety limit to prevent hanging
const WRITE_TIMEOUT_MS = 60000;

async function withWriteTimeout(promise) {
  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error('Firebase write timed out after 60s')), WRITE_TIMEOUT_MS);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    clearTimeout(timeoutId);
  }
}

// Reads: pure Firestore (uses offline cache automatically on slow/no network)
const safeGetDoc = (ref) => getDoc(ref);
const safeGetDocs = (q) => getDocs(q);
// Writes: 60s safety timeout
const safeSetDoc = (ref, data, options) => withWriteTimeout(setDoc(ref, data, options));
const safeAddDoc = (collRef, data) => withWriteTimeout(addDoc(collRef, data));
const safeUpdateDoc = (ref, data) => withWriteTimeout(updateDoc(ref, data));
const safeDeleteDoc = (ref) => withWriteTimeout(deleteDoc(ref));
const safeWriteBatch = (firestoreDb) => {
  const batch = writeBatch(firestoreDb);
  const originalCommit = batch.commit.bind(batch);
  batch.commit = () => withWriteTimeout(originalCommit());
  return batch;
};


// ==========================================
// WRITE VERIFICATION
// ==========================================
// A resolved write is not proof the record changed. These helpers read the exact
// document back from Firestore with the admin SDK - no list cache, no public
// cache entry - so a route can tell a real write from one that only looked
// successful.
const READ_TIMEOUT_MS = 10000;

async function withReadTimeout(promise, label) {
  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(
      () => reject(new Error(`${label || 'Firebase read'} timed out after ${READ_TIMEOUT_MS}ms`)),
      READ_TIMEOUT_MS
    );
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    clearTimeout(timeoutId);
  }
}

// Stored values come back with Firestore's own shape: numbers as numbers, null
// for an empty field, and arrays or objects in their own key order. Normalise
// before comparing so a correctly stored value is never called a mismatch, and
// a value that really differs is never missed.
function normalizeStored(v) {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(normalizeStored);
  if (typeof v === 'object') {
    const out = {};
    for (const key of Object.keys(v).sort()) out[key] = normalizeStored(v[key]);
    return out;
  }
  return String(v);
}

function sameStoredValue(a, b) {
  return JSON.stringify(normalizeStored(a)) === JSON.stringify(normalizeStored(b));
}

// Compare every field the caller sent, including nested arrays and objects such
// as the hotel room list and its per-occupancy rates: those are exactly the
// values a partial or dropped write would leave stale. Server-added defaults
// (currency, rating, createdAt) are never in the sent payload, so they cannot
// look like a failed write.
export function fieldsNotStored(sent, stored) {
  const mismatched = [];
  if (!sent || !stored) return mismatched;
  for (const key of Object.keys(sent)) {
    if (key === 'updatedAt' || key === 'createdAt') continue;
    const value = sent[key];
    if (value === undefined) continue;
    if (!sameStoredValue(stored[key], value)) mismatched.push(key);
  }
  return mismatched;
}

export async function readBackTripDoc(tripId, slug, category) {
  const idStr = String(tripId);
  const cleanSlug = String(slug || '').toLowerCase().trim();
  const cleanCat = String(category || '').toLowerCase().trim();
  const candidates = [];
  if (cleanSlug && cleanCat && !idStr.startsWith('custom')) {
    candidates.push(`${cleanSlug}_${cleanCat}_${idStr}`);
  }
  candidates.push(idStr);
  try {
    for (const docId of candidates) {
      const snap = await withReadTimeout(getDoc(doc(adb(), COL.TRIPS, docId)), 'Firestore read-back');
      if (snap && snap.exists && snap.exists()) {
        return { found: true, docId, data: snap.data() || {} };
      }
    }
    return { found: false, error: null };
  } catch (e) {
    console.error('Trip read-back failed for', idStr, e?.message);
    return { found: false, error: e?.message || 'read failed' };
  }
}

export async function readBackPackageDoc(pkgId, id) {
  const idStr = String(id);
  try {
    const snap = await withReadTimeout(getDoc(doc(adb(), COL.PACKAGES, idStr)), 'Firestore read-back');
    if (snap && snap.exists && snap.exists()) {
      return { found: true, docId: idStr, data: snap.data() || {} };
    }
    return { found: false, error: null };
  } catch (e) {
    console.error('Package read-back failed for', idStr, e?.message);
    return { found: false, error: e?.message || 'read failed' };
  }
}

// ==========================================
// COLLECTION NAMES
// ==========================================
const COL = {
  TRIPS: 'trips',
  PACKAGES: 'packages',
  AGENTS: 'agents',
  BOOKINGS: 'bookings',
  PROMO_CODES: 'promo_codes',
  REVIEWS: 'reviews',
  SERVICE_REVIEWS: 'serviceReviews',
  SOCIAL: 'social_media',
  SETTINGS: 'settings',
  BANK_ACCOUNTS: 'bank_accounts',
  PARTNERS: 'partners',
};

// ==========================================
// HELPER: Safe async wrapper
// ==========================================
function safeAsync(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      console.error('Firebase operation failed:', e);
      return null;
    }
  };
}

// ==========================================
// INITIALIZATION - Seed default data
// ==========================================
// Demo agent accounts seeded into an empty database. Their password comes from
// the environment; with no DEFAULT_AGENT_PASSWORD set they are created without
// one, which the agent login refuses (it rejects an empty password), rather than
// shipping a known password in the source.
const DEFAULT_AGENT_PASSWORD = process.env.DEFAULT_AGENT_PASSWORD || '';

const DEFAULT_AGENTS = [
  { id: '1', name: 'أحمد محمود', email: 'ahmed@example.com', username: 'ahmed', password: DEFAULT_AGENT_PASSWORD, tier: 'silver', sales: 105000, subAgents: 3, joinDate: '2026-01-10', status: 'نشط', parentId: '5', promoCodes: ['AHMED10'] },
  { id: '2', name: 'سارة إبراهيم', email: 'sara@example.com', username: 'sara', password: DEFAULT_AGENT_PASSWORD, tier: 'gold', sales: 98500, subAgents: 0, joinDate: '2025-11-20', status: 'نشط', parentId: '5', promoCodes: ['SARA20'] },
  { id: '3', name: 'خالد عبد الرحمن', email: 'khaled@example.com', username: 'khaled', password: DEFAULT_AGENT_PASSWORD, tier: 'silver', sales: 85200, subAgents: 0, joinDate: '2026-02-05', status: 'نشط', parentId: '5', promoCodes: ['KHALED15'] },
  { id: '4', name: 'منى جمال', email: 'mona@example.com', username: 'mona', password: DEFAULT_AGENT_PASSWORD, tier: 'bronze', sales: 75000, subAgents: 0, joinDate: '2026-03-15', status: 'موقوف', parentId: '1', promoCodes: ['MONA5'] },
  { id: '5', name: 'طارق زياد', email: 'tarek@example.com', username: 'tarek', password: DEFAULT_AGENT_PASSWORD, tier: 'platinum', sales: 250000, subAgents: 4, joinDate: '2025-05-10', status: 'نشط', parentId: null, promoCodes: ['TAREK25'] },
  { id: '6', name: 'يوسف سليم', email: 'youssef@example.com', username: 'youssef', password: DEFAULT_AGENT_PASSWORD, tier: 'bronze', sales: 20000, subAgents: 0, joinDate: '2026-04-01', status: 'نشط', parentId: '1', promoCodes: ['YOUSSEF10'] },
  { id: '7', name: 'حازم عمر', email: 'hazem@example.com', username: 'hazem', password: DEFAULT_AGENT_PASSWORD, tier: 'bronze', sales: 12000, subAgents: 0, joinDate: '2026-04-10', status: 'نشط', parentId: '1', promoCodes: ['HAZEM10'] },
];

const DEFAULT_PROMO_CODES = [
  { code: 'AHMED10', agentId: '1', discountType: 'percentage', discountValue: 10, maxUses: 100, usedCount: 5, isActive: true, expiryDate: '2026-12-31', createdAt: '2026-01-10', createdBy: 'admin' },
  { code: 'SARA20', agentId: '2', discountType: 'percentage', discountValue: 20, maxUses: 50, usedCount: 12, isActive: true, expiryDate: '2026-12-31', createdAt: '2025-11-20', createdBy: 'admin' },
  { code: 'KHALED15', agentId: '3', discountType: 'percentage', discountValue: 15, maxUses: 100, usedCount: 8, isActive: true, expiryDate: '2026-12-31', createdAt: '2026-02-05', createdBy: 'admin' },
  { code: 'MONA5', agentId: '4', discountType: 'percentage', discountValue: 5, maxUses: 200, usedCount: 3, isActive: true, expiryDate: '2026-12-31', createdAt: '2026-03-15', createdBy: 'admin' },
  { code: 'TAREK25', agentId: '5', discountType: 'percentage', discountValue: 25, maxUses: 50, usedCount: 22, isActive: true, expiryDate: '2026-12-31', createdAt: '2025-05-10', createdBy: 'admin' },
  { code: 'YOUSSEF10', agentId: '6', discountType: 'percentage', discountValue: 10, maxUses: 100, usedCount: 2, isActive: true, expiryDate: '2026-12-31', createdAt: '2026-04-01', createdBy: 'admin' },
  { code: 'HAZEM10', agentId: '7', discountType: 'percentage', discountValue: 10, maxUses: 100, usedCount: 1, isActive: true, expiryDate: '2026-12-31', createdAt: '2026-04-10', createdBy: 'admin' },
];

const DEFAULT_BOOKINGS = [
  { id: 'BK-1001', date: '2026-05-21', customer: 'محمد علي', phone: '01012345678', whatsapp: '01012345678', service: 'رحلة جزيرة تيران', city: 'شرم الشيخ', agentId: '1', agentName: 'أحمد محمود', originalAmount: 70, discountAmount: 7, finalAmount: 63, travelers: 2, status: 'مؤكد', promoCode: 'AHMED10', paymentType: 'paypal', txId: 'pp-tx-1001' },
  { id: 'BK-1002', date: '2026-05-21', customer: 'سارة إبراهيم', phone: '01123456789', whatsapp: '01123456789', service: 'عشاء بدوي مع عرض', city: 'شرم الشيخ', agentId: null, agentName: 'مباشر (بدون وكيل)', originalAmount: 30, discountAmount: 0, finalAmount: 30, travelers: 1, status: 'قيد الانتظار', promoCode: '', paymentType: 'cash', txId: 'cash-tx-1002' },
  { id: 'BK-1003', date: '2026-05-20', customer: 'كريم مصطفى', phone: '01234567890', whatsapp: '01234567890', service: 'سفاري رباعي الدفع', city: 'الغردقة', agentId: '3', agentName: 'خالد عبد الرحمن', originalAmount: 80, discountAmount: 12, finalAmount: 68, travelers: 2, status: 'مكتمل', promoCode: 'KHALED15', paymentType: 'paypal', txId: 'pp-tx-1003' },
  { id: 'BK-1004', date: '2026-05-20', customer: 'منى يوسف', phone: '01512345678', whatsapp: '01512345678', service: 'رحلة جزيرة الجفتون', city: 'الغردقة', agentId: '2', agentName: 'سارة إبراهيم', originalAmount: 50, discountAmount: 10, finalAmount: 40, travelers: 2, status: 'مؤكد', promoCode: 'SARA20', paymentType: 'paypal', txId: 'pp-tx-1004' },
  { id: 'BK-1005', date: '2026-05-19', customer: 'طارق حسن', phone: '01098765432', whatsapp: '01098765432', service: 'غوص للمبتدئين', city: 'مرسى علم', agentId: '1', agentName: 'أحمد محمود', originalAmount: 50, discountAmount: 5, finalAmount: 45, travelers: 1, status: 'ملغي', promoCode: 'AHMED10', paymentType: 'cash', txId: 'cash-tx-1005' },
];

// Demo reviews that initializeDB() used to write into Firestore. They are not
// real customer reviews and must never appear on the site, so the public read
// path filters them out and nothing seeds them any more.
export const SEED_REVIEW_IDS = new Set(['rev-1', 'rev-2', 'rev-3']);
const DEFAULT_REVIEWS = [];

const DEFAULT_SOCIAL = {
  email: 'info@orluxus.com',
  facebook: 'https://facebook.com/orluxus',
  tiktok: 'https://www.tiktok.com/@orluxus?_r=1&_t=ZS-979ayAlnRlV',
  instagram: 'https://www.instagram.com/orluxus?igsh=N2lmbmg2eGJzNmVx'
};

// A placeholder phone number must never be served: a visitor who taps it gets
// nothing. These are the real contact numbers, used when Firestore is
// unreachable and when a stored document still carries the old placeholder.
export const REAL_WHATSAPP = '+201038820019';
export const REAL_EMERGENCY_PHONE = '+201038820014';
const PLACEHOLDER_PHONES = new Set(['+20100000000', '+201000000000']);

const DEFAULT_SETTINGS = {
  siteName: 'ORLUXUS',
  whatsapp: REAL_WHATSAPP,
  emergencyPhone: REAL_EMERGENCY_PHONE,
  paypalEmail: 'info@orluxus.com',
  smtpHost: 'smtp.gmail.com',
  smtpPort: '587',
  smtpUser: '',
  smtpPass: '',
  companyEmail: 'info@orluxus.com',
  additionalPrices: {
    'sea-trips': { economy: 20, business: 35, vip: 50 },
    'desert-trips': { economy: 15, business: 25, vip: 40 },
    'city-tours': { economy: 10, business: 20, vip: 30 },
    'packages': { economy: 50, business: 100, vip: 150 },
    'restaurants': { economy: 10, business: 20, vip: 35 },
    'entertainment': { economy: 15, business: 30, vip: 50 }
  },
  childPrices: {
    'sea-trips': { economy: 10, business: 18, vip: 25 },
    'desert-trips': { economy: 8, business: 13, vip: 20 },
    'city-tours': { economy: 5, business: 10, vip: 15 },
    'packages': { economy: 25, business: 50, vip: 75 },
    'restaurants': { economy: 5, business: 10, vip: 18 },
    'entertainment': { economy: 8, business: 15, vip: 25 }
  },
  infantPrices: {
    'sea-trips': { economy: 0, business: 0, vip: 0 },
    'desert-trips': { economy: 0, business: 0, vip: 0 },
    'city-tours': { economy: 0, business: 0, vip: 0 },
    'packages': { economy: 0, business: 0, vip: 0 },
    'restaurants': { economy: 0, business: 0, vip: 0 },
    'entertainment': { economy: 0, business: 0, vip: 0 }
  }
};


export async function initializeDB() {
  try {
    // Check if already seeded
    const metaDoc = await getDoc(doc(adb(), '_meta', 'initialized'));
    if (metaDoc.exists()) return;

    const batch = safeWriteBatch(adb());

    // Seed agents
    const bcrypt = require('bcryptjs');
    const salt = bcrypt.genSaltSync(10);
    for (const agent of DEFAULT_AGENTS) {
      let hashedPassword = agent.password;
      if (hashedPassword && !hashedPassword.startsWith('$2a$') && !hashedPassword.startsWith('$2b$')) {
        hashedPassword = bcrypt.hashSync(hashedPassword, salt);
      }
      batch.set(doc(adb(), COL.AGENTS, agent.id), { ...agent, password: hashedPassword });
    }

    // Seed promo codes
    for (const code of DEFAULT_PROMO_CODES) {
      batch.set(doc(adb(), COL.PROMO_CODES, code.code), code);
    }

    // Seed bookings
    for (const booking of DEFAULT_BOOKINGS) {
      batch.set(doc(adb(), COL.BOOKINGS, booking.id), booking);
    }

    // Seed social media
    batch.set(doc(adb(), COL.SOCIAL, 'main'), DEFAULT_SOCIAL);

    // Seed settings
    batch.set(doc(adb(), COL.SETTINGS, 'main'), DEFAULT_SETTINGS);

    // Mark as initialized
    batch.set(doc(adb(), '_meta', 'initialized'), { 
      seededAt: new Date().toISOString(),
      databaseId: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || databaseId
    });

    await batch.commit();
    console.log('Firebase DB seeded successfully with database ID:', process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || databaseId);
    return true;
  } catch (e) {
    console.error('Error seeding Firebase DB:', e);
    return false;
  }
}

// ==========================================
// ==========================================
// TRIPS CRUD (with 30s server in-memory cache)
// ==========================================
const CACHE_TTL_MS = 30 * 1000;

function invalidateTripsCache() {
  globalThis.__orluxusTripsCache = null;
}

function invalidatePackagesCache() {
  globalThis.__orluxusPackagesCache = null;
}

async function getCachedTripsSnapshot() {
  const now = Date.now();
  const cached = globalThis.__orluxusTripsCache;
  if (cached && (now - cached.ts) < CACHE_TTL_MS && cached.docs) {
    return cached;
  }
  const snapshot = await safeGetDocs(collection(adb(), COL.TRIPS));
  if (!snapshot) return null;
  const docs = snapshot.docs.map(d => ({ id: d.id, data: d.data() }));
  globalThis.__orluxusTripsCache = { ts: now, docs, empty: snapshot.empty };
  return globalThis.__orluxusTripsCache;
}

async function getCachedPackagesSnapshot() {
  const now = Date.now();
  const cached = globalThis.__orluxusPackagesCache;
  if (cached && (now - cached.ts) < CACHE_TTL_MS && cached.docs) {
    return cached;
  }
  const snapshot = await safeGetDocs(collection(adb(), COL.PACKAGES));
  if (!snapshot) return null;
  const docs = snapshot.docs.map(d => ({ id: d.id, data: d.data() }));
  globalThis.__orluxusPackagesCache = { ts: now, docs, empty: snapshot.empty };
  return globalThis.__orluxusPackagesCache;
}

// Content-level dedupe: same normalized title + slug + category = same listing,
// even when the docs have different ids (e.g. a re-created custom_* doc).
// Prefers the canonical doc (firestoreDocId === id) and non-custom_ ids.
function tripContentKey(t) {
  const title = String(t.titleEn || t.title || t.titleAr || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ')
    .trim();
  return `${title}|${String(t.slug || '').toLowerCase()}|${String(t.category || '').toLowerCase()}`;
}

function dedupeByContent(trips) {
  const byKey = new Map();
  const rank = (t) =>
    (String(t.firestoreDocId) === String(t.id) ? 2 : 0) +
    (!String(t.id).startsWith('custom_') ? 1 : 0);
  for (const t of trips) {
    const key = tripContentKey(t);
    if (!key || key === '||') continue;
    const prev = byKey.get(key);
    if (!prev || rank(t) > rank(prev)) byKey.set(key, t);
  }
  // Preserve original order; anything without a usable title key passes through
  return trips.filter(t => {
    const key = tripContentKey(t);
    if (!key || key === '||') return true;
    return byKey.get(key) === t;
  });
}

export async function getTrips(slug, category) {
  const cleanSlug = String(slug || '').toLowerCase();
  const cleanCat = String(category || '').toLowerCase();
  // No static catalogue — Firestore is the only source of trips.
  const staticTrips = [];

  try {
    const snapshot = await getCachedTripsSnapshot();

    // Even if snapshot is empty, we cannot skip – there may be tombstones stored
    // However if snapshot is truly null (Firebase unreachable) return static trips as-is
    if (!snapshot) return staticTrips;

    const allCustomDocs = snapshot.docs.map(d => {
      const data = d.data;
      return {
        id: data.id || d.id,
        firestoreDocId: d.id,
        ...data,
        economyDesc: data.economyDesc || '',
        businessDesc: data.businessDesc || '',
        vipDesc: data.vipDesc || ''
      };
    });

    // 1. Filter deleted tombstones SCOPED TO THIS CITY & CATEGORY
    //    Also match tombstones stored by Firestore doc ID pattern `del_slug_cat_id`
    const deletedIds = new Set(
      allCustomDocs
        .filter(t => t.deleted === true && (
          !t.slug || String(t.slug).toLowerCase() === cleanSlug
        ) && (
          !t.category || String(t.category).toLowerCase() === cleanCat
        ))
        .map(t => String(t.id))
    );

    // If the snapshot is empty but tombstones exist (deletedIds not empty), apply them
    if (snapshot.empty && deletedIds.size === 0) {
      // Truly no data at all in Firebase – return static trips untouched
      return staticTrips;
    }

    // 2. Filter custom/edited docs SCOPED TO THIS CITY & CATEGORY
    const categoryTrips = allCustomDocs.filter(t =>
      !t.deleted &&
      String(t.slug || '').toLowerCase() === cleanSlug &&
      String(t.category || '').toLowerCase() === cleanCat
    );

    // addTrip dual-writes every trip to `doc(id)` and `doc(slug_cat_id)` —
    // both resolve to the same `id`, so dedupe or listings show each trip twice.
    const byId = new Map();
    for (const t of categoryTrips) {
      const key = String(t.id);
      const prev = byId.get(key);
      // Prefer the canonical doc whose Firestore doc id equals the trip id
      if (!prev || String(t.firestoreDocId) === key) byId.set(key, t);
    }

    // 3. Merge static trips with custom/edited docs; respect tombstones
    const mergedStaticTrips = staticTrips
      .filter(st => !deletedIds.has(String(st.id)))
      .map(st => {
        const edited = byId.get(String(st.id));
        return edited ? { ...st, ...edited } : st;
      });

    // 4. Add brand-new custom trips (IDs not in staticTrips), excluding deleted
    const staticTripIds = new Set(staticTrips.map(st => String(st.id)));
    const brandNewTrips = dedupeByContent([...byId.values()]).filter(
      ct => !staticTripIds.has(String(ct.id))
    );

    return [...mergedStaticTrips, ...brandNewTrips];
  } catch (e) {
    console.error('Error in getTrips:', e);
    // On error fall back to static trips — deleted items will be hidden client-side
    // by the localDeletedTripIds state in the admin dashboard
    return staticTrips;
  }
}

export async function getAllTripsOrThrow() {

  const snapshot = await safeGetDocs(collection(adb(), COL.TRIPS));
  // A failed read must throw, not look like an empty catalogue: callers fall
  // back to the deployment snapshot on a throw, and would otherwise serve
  // stale content in place of a package that exists.
  if (!snapshot) throw new Error('Firestore read failed: trips');
  if (snapshot.empty) return [];

  // Tombstones only suppress STATIC sample trips (see getTrips). A live
  // Firestore doc must never be hidden by a stale del_* tombstone —
  // re-saving a trip after deletion leaves both behind.
  // addTrip dual-writes `doc(id)` + `doc(slug_cat_id)` — dedupe on the
  // resolved trip id, preferring the canonical doc-id match.
  const byId = new Map();
  for (const d of snapshot.docs) {
    const data = d.data();
    if (!data) continue;
    const t = { id: d.id, firestoreDocId: d.id, ...data };
    if (!t || t.deleted === true) continue;
    if (typeof t.id === 'string' && t.id.startsWith('del_')) continue;
    if (!t.titleAr && !t.titleEn && !t.title) continue;
    const key = String(t.id);
    const prev = byId.get(key);
    if (!prev || String(t.firestoreDocId) === key) byId.set(key, t);
  }
  return dedupeByContent([...byId.values()]);
}

// One item by id, without reading the whole collection. The booking quote used
// to read every trip and every package to price a single item; a document read
// plus at most one field query bills a handful of reads instead of 154.
function shapeDoc(snap) {
  const data = snap.data() || {};
  return { id: data.id || snap.id, firestoreDocId: snap.id, ...data };
}

export async function getTripById(tripId) {
  const idStr = String(tripId || '');
  if (!idStr) return null;
  const direct = await safeGetDoc(doc(adb(), COL.TRIPS, idStr));
  if (direct && direct.exists()) {
    const trip = shapeDoc(direct);
    if (trip.deleted !== true) return trip;
  }
  // addTrip also writes a composite doc (slug_category_id) whose `id` field is
  // the public id, so fall back to one equality query. Firestore bills one read
  // per document the query returns, not per document in the collection.
  // A query that fails is treated as a miss: the caller still checks the other
  // collection, so one flaky read must not fail the whole quote.
  let snap;
  try {
    snap = await safeGetDocs(query(collection(adb(), COL.TRIPS), where('id', '==', idStr), limit(5)));
  } catch (e) {
    console.warn('[db.admin] getTripById query failed, treating as a miss:', e?.message);
    return null;
  }
  if (!snap || snap.empty) return null;
  const docs = snap.docs.map(shapeDoc).filter((t) => t.deleted !== true);
  if (docs.length === 0) return null;
  return docs.find((t) => String(t.firestoreDocId) === idStr) || docs[0];
}

export async function getPackageById(packageId) {
  const idStr = String(packageId || '');
  if (!idStr) return null;
  const direct = await safeGetDoc(doc(adb(), COL.PACKAGES, idStr));
  if (direct && direct.exists()) {
    const pkg = shapeDoc(direct);
    if (pkg.deleted !== true) return pkg;
  }
  let snap;
  try {
    snap = await safeGetDocs(query(collection(adb(), COL.PACKAGES), where('id', '==', idStr), limit(5)));
  } catch (e) {
    console.warn('[db.admin] getPackageById query failed, treating as a miss:', e?.message);
    return null;
  }
  if (!snap || snap.empty) return null;
  const docs = snap.docs.map(shapeDoc).filter((p) => p.deleted !== true);
  if (docs.length === 0) return null;
  return docs.find((p) => String(p.firestoreDocId) === idStr) || docs[0];
}

export async function getAllTrips() {
  try {
    return await getAllTripsOrThrow();
  } catch (e) {
    console.error('[db.admin] getAllTrips failed:', e);
    return [];
  }
}

export async function addTrip(slug, category, tripData) {
  invalidateTripsCache();
  try {
    const cleanSlug = String(slug || tripData.slug || tripData.city || '').toLowerCase().trim();
    const cleanCat = String(category || tripData.category || '').toLowerCase().trim();
    const newId = tripData.id || `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newTrip = {
      currency: 'EUR',
      rating: 5.0,
      reviews: 1,
      image: '/egypt_bg.webp',
      createdAt: new Date().toISOString(),
      ...tripData,
      id: newId,
      slug: cleanSlug,
      category: cleanCat,
    };
    // One atomic commit for both documents, same reason as updateTrip.
    const batch = safeWriteBatch(adb());
    batch.set(doc(adb(), COL.TRIPS, String(newId)), newTrip, { merge: true });
    if (cleanSlug && cleanCat && !String(newId).startsWith('custom')) {
      batch.set(doc(adb(), COL.TRIPS, `${cleanSlug}_${cleanCat}_${newId}`), newTrip, { merge: true });
    }
    await batch.commit();
    console.log('Trip added successfully with ID:', newId, 'slug:', cleanSlug, 'category:', cleanCat);
    return { id: newId, ...newTrip };
  } catch (e) {
    console.error('Error saving trip to Firebase:', e);
    return false;
  }
}

export async function getAgentById(id) {
  if (!id) return null;
  const idStr = String(id).trim();
  try {
    const snap = await safeGetDoc(doc(adb(), COL.AGENTS, idStr));
    if (snap && snap.exists()) return { ...snap.data(), id: String(snap.id) };

    const snapshot = await safeGetDocs(collection(adb(), COL.AGENTS));
    if (snapshot && !snapshot.empty) {
      const match = snapshot.docs.find(d => String(d.id) === idStr);
      if (match) return { ...match.data(), id: String(match.id) };
      return null;
    }
    const fallback = DEFAULT_AGENTS.find(a => String(a.id) === idStr);
    return fallback ? { ...fallback } : null;
  } catch (e) {
    console.error('Error fetching agent by ID:', e);
    return null;
  }
}

export async function updateTrip(tripId, tripData) {
  invalidateTripsCache();
  try {
    const tripIdStr = String(tripId);
    let slug = String(tripData.slug || tripData.city || '').toLowerCase().trim();
    let category = String(tripData.category || '').toLowerCase().trim();

    // If slug or category are missing, lookup existing doc to preserve city/category
    if (!slug || !category) {
      try {
        const snapshot = await safeGetDocs(collection(adb(), COL.TRIPS));
        if (snapshot && !snapshot.empty) {
          const match = snapshot.docs.find(d => String(d.id) === tripIdStr || String(d.data().id) === tripIdStr);
          if (match) {
            const existingData = match.data();
            if (!slug) slug = String(existingData.slug || existingData.city || '').toLowerCase().trim();
            if (!category) category = String(existingData.category || '').toLowerCase().trim();
          }
        }
      } catch (_) {}
    }

    const dataToSave = {
      ...tripData,
      id: tripIdStr,
      slug,
      category
    };

    // Composite doc ID for deterministic city-scoped storage
    const targetDocId = (tripIdStr.startsWith('custom') || !slug || !category) ? tripIdStr : `${slug}_${category}_${tripIdStr}`;

    // Both documents are written in one atomic commit. Two sequential writes could
    // leave the composite document updated and the raw one stale (or the reverse)
    // when the second write failed.
    const batch = safeWriteBatch(adb());
    batch.set(doc(adb(), COL.TRIPS, targetDocId), dataToSave, { merge: true });
    // Also save under raw tripIdStr to ensure backwards compatibility
    if (targetDocId !== tripIdStr) {
      batch.set(doc(adb(), COL.TRIPS, tripIdStr), dataToSave, { merge: true });
    }
    await batch.commit();
    console.log('Trip updated in Firestore with docId:', targetDocId);
    return true;
  } catch (e) {
    console.error('Error updating trip:', e);
    return false;
  }
}


export async function deleteTrip(slug, category, tripId) {
  invalidateTripsCache();
  try {
    const tripIdStr = String(tripId);
    const cleanSlug = String(slug).toLowerCase();
    const cleanCat = String(category).toLowerCase();

    // 1. Delete matching doc
    const targetDocId = `${cleanSlug}_${cleanCat}_${tripIdStr}`;
    await safeDeleteDoc(doc(adb(), COL.TRIPS, targetDocId));
    await safeDeleteDoc(doc(adb(), COL.TRIPS, tripIdStr));

    // 2. Create scoped tombstone document so static sample trips in THIS city/category are hidden permanently
    await safeSetDoc(doc(adb(), COL.TRIPS, `del_${cleanSlug}_${cleanCat}_${tripIdStr}`), {
      id: tripIdStr,
      slug: cleanSlug,
      category: cleanCat,
      deleted: true,
      deletedAt: new Date().toISOString()
    });

    return true;
  } catch (e) {
    console.error('Error deleting trip:', e);
    return false;
  }
}

// ==========================================
// PACKAGES CRUD
// ==========================================

export async function getPackagesOrThrow(pkgId) {

  const snapshot = await getCachedPackagesSnapshot();
  if (!snapshot) throw new Error('Firestore read failed: packages');
  if (snapshot.empty) return [];

  const allDocs = snapshot.docs.map(d => ({
    id: d.data.id || d.id,
    firestoreDocId: d.id,
    ...d.data
  }));

  const deletedIds = new Set(
    allDocs.filter(p => p.deleted).map(p => String(p.id))
  );

  const filtered = allDocs.filter(
    p => String(p.pkgId) === String(pkgId) && !p.deleted && !deletedIds.has(String(p.id))
  );

  return filtered;
}

export async function getPackages(pkgId) {
  try {
    return await getPackagesOrThrow(pkgId);
  } catch (e) {
    console.error('[db.admin] getPackages failed:', e);
    return [];
  }
}

export async function getAllPackagesOrThrow() {

  const snapshot = await getCachedPackagesSnapshot();
  if (!snapshot) throw new Error('Firestore read failed: packages');
  if (snapshot.empty) return [];

  const deletedIds = new Set(
    snapshot.docs
      .map(d => d.data)
      .filter(p => p && p.deleted)
      .map(p => String(p.id))
  );

  return snapshot.docs
    .map(d => ({ id: d.data.id || d.id, firestoreDocId: d.id, ...d.data }))
    .filter(p => p && p.deleted !== true && !deletedIds.has(String(p.id)));
}

export async function getAllPackages() {
  try {
    return await getAllPackagesOrThrow();
  } catch (e) {
    console.error('[db.admin] getAllPackages failed:', e);
    return [];
  }
}

export async function addPackage(pkgId, packageData) {
  invalidatePackagesCache();
  try {
    const newId = packageData.id || `pkg_custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newPackage = {
      id: newId,
      pkgId: String(pkgId),
      currency: 'EUR',
      rating: 5.0,
      reviews: 1,
      icon: packageData.icon || '✈️',
      createdAt: new Date().toISOString(),
      ...packageData,
    };
    await safeSetDoc(doc(adb(), COL.PACKAGES, String(newId)), newPackage, { merge: true });
    console.log('Package added successfully with ID:', newId);
    return { id: newId, ...newPackage };
  } catch (e) {
    console.error('Error saving package to Firebase:', e);
    return false;
  }
}

export async function updatePackage(pkgId, packageId, packageData) {
  invalidatePackagesCache();
  try {
    const pkgIdStr = String(packageId);
    const pkgRef = doc(adb(), COL.PACKAGES, pkgIdStr);
    const snap = await safeGetDoc(pkgRef);
    if (snap && snap.exists()) {
      await safeUpdateDoc(pkgRef, packageData);
      console.log('Package updated successfully with ID:', pkgIdStr);
      return true;
    }

    const snapshot = await safeGetDocs(collection(adb(), COL.PACKAGES));
    if (snapshot && !snapshot.empty) {
      const match = snapshot.docs.find(d => d.id === pkgIdStr || String(d.data().id) === pkgIdStr);
      if (match) {
        await safeUpdateDoc(doc(adb(), COL.PACKAGES, match.id), packageData);
        console.log('Package updated via matching doc ID:', match.id);
        return true;
      }
    }

    // Upsert fallback
    await safeSetDoc(pkgRef, { id: pkgIdStr, pkgId: String(pkgId), ...packageData }, { merge: true });
    console.log('Package upserted with ID:', pkgIdStr);
    return true;
  } catch (e) {
    console.error('Error updating package:', e);
    return false;
  }
}

export async function deletePackage(pkgId, id) {
  invalidatePackagesCache();
  try {
    const cleanPkgId = String(pkgId).toLowerCase();
    const idStr = String(id);
    await safeDeleteDoc(doc(adb(), COL.PACKAGES, idStr));
    await safeSetDoc(doc(adb(), COL.PACKAGES, `del_pkg_${cleanPkgId}_${idStr}`), {
      id: idStr,
      pkgId: cleanPkgId,
      deleted: true,
      deletedAt: new Date().toISOString()
    });
    return true;
  } catch (e) {
    console.error('Error deleting package:', e);
    return false;
  }
}

// ==========================================
// AGENTS CRUD
// ==========================================

export async function getAgents() {
  try {
    const snapshot = await safeGetDocs(collection(adb(), COL.AGENTS));
    if (snapshot && !snapshot.empty) {
      return snapshot.docs.map(d => ({ ...d.data(), id: String(d.id) }));
    }
    return DEFAULT_AGENTS;
  } catch (e) {
    return DEFAULT_AGENTS;
  }
}

export async function saveAgents(agents) {
  try {
    const batch = safeWriteBatch(adb());
    const existing = await safeGetDocs(collection(adb(), COL.AGENTS));
    if (existing && !existing.empty) {
      existing.docs.forEach(d => batch.delete(d.ref));
    }
    agents.forEach(agent => {
      const id = String(agent.id);
      batch.set(doc(adb(), COL.AGENTS, id), { ...agent, id });
    });
    await batch.commit();
    return true;
  } catch (e) {
    console.error('Error saving agents:', e);
    return false;
  }
}

export async function getAgentByUsername(username) {
  if (!username) return null;
  const clean = String(username).trim().toLowerCase();
  if (!clean) return null;

  try {
    const snapshot = await safeGetDocs(collection(adb(), COL.AGENTS));
    if (snapshot && !snapshot.empty) {
      const match = snapshot.docs.find(d => {
        const data = d.data();
        const u = String(data.username || '').trim().toLowerCase();
        const e = String(data.email || '').trim().toLowerCase();
        return (u && u === clean) || (e && e === clean);
      });
      if (match) return { ...match.data(), id: String(match.id) };
      // Collection exists and has docs — do not match wrong hardcoded defaults
      return null;
    }
    const fallback = DEFAULT_AGENTS.find(a =>
      (a.username && String(a.username).trim().toLowerCase() === clean) ||
      (a.email && String(a.email).trim().toLowerCase() === clean)
    );
    return fallback ? { ...fallback } : null;
  } catch (e) {
    console.error('Error fetching agent by username:', e);
    return null;
  }
}

export async function addAgent(agentData) {
  try {
    const snapshot = await safeGetDocs(collection(adb(), COL.AGENTS));
    const agents = (snapshot && !snapshot.empty) ? snapshot.docs.map(d => ({ ...d.data(), id: String(d.id) })) : [];
    const numericIds = agents.map(a => parseInt(a.id, 10)).filter(n => !isNaN(n) && n > 0);
    const maxNumeric = numericIds.length > 0 ? Math.max(...numericIds, 7) : 7;
    const id = String(maxNumeric + 1);

    // Hash password if not already hashed
    let hashedPassword = agentData.password;
    if (hashedPassword && !hashedPassword.startsWith('$2a$') && !hashedPassword.startsWith('$2b$')) {
      const bcrypt = require('bcryptjs');
      const salt = bcrypt.genSaltSync(10);
      hashedPassword = bcrypt.hashSync(hashedPassword, salt);
    }

    // Auto-generate unique promo code if not provided
    let promoCodes = agentData.promoCodes || [];
    if (!promoCodes.length) {
      const prefix = String(agentData.username || agentData.name || 'AGT')
        .replace(/[^a-zA-Z]/g, '')
        .toUpperCase()
        .slice(0, 4);
      const suffix = Math.floor(1000 + Math.random() * 9000);
      const autoCode = `${prefix}${suffix}`;
      promoCodes = [autoCode];
    }

    const newAgent = {
      id,
      sales: 0,
      totalSalesAmount: 0,
      subAgents: 0,
      joinDate: getLocalDateString(),
      status: 'نشط',
      promoCodes,
      parentId: null,
      ...agentData,
      password: hashedPassword,
      promoCodes, // override with generated ones
      id,
    };

    await setDoc(doc(adb(), COL.AGENTS, id), newAgent);

    // Register promo code(s) in PROMO_CODES collection so they work at checkout
    // Use the code itself as the document ID so validatePromoCode can find it directly
    for (const code of promoCodes) {
      const upperCode = code.toUpperCase();
      const promoData = {
        code: upperCode,
        type: 'agent',
        agentId: id,
        agentName: agentData.name || '',
        discountValue: Number(agentData.commissionRate || agentData.promoDiscount) || 10,
        discountType: 'percentage',
        maxUses: 9999,
        usedCount: 0,
        isActive: true,  // ✅ correct field name for validatePromoCode
        createdAt: new Date().toISOString(),
      };
      // Save once with code as doc ID (canonical key for direct lookup in validatePromoCode)
      await setDoc(doc(adb(), COL.PROMO_CODES, upperCode), promoData);
    }

    // If agent has parent, increment parent subAgents count
    if (newAgent.parentId) {
      const parentRef = doc(adb(), COL.AGENTS, String(newAgent.parentId));
      const parentSnap = await getDoc(parentRef);
      if (parentSnap.exists()) {
        await safeUpdateDoc(parentRef, { subAgents: increment(1) });
      }
    }

    return newAgent;
  } catch (e) {
    console.error('Error adding agent:', e);
    return false;
  }
}


export async function updateAgent(id, agentData) {
  try {
    await safeUpdateDoc(doc(adb(), COL.AGENTS, String(id)), agentData);
    return true;
  } catch (e) {
    console.error('Error updating agent:', e);
    return false;
  }
}

export async function deleteAgent(id) {
  try {
    await deleteDoc(doc(adb(), COL.AGENTS, String(id)));
    return true;
  } catch (e) {
    console.error('Error deleting agent:', e);
    return false;
  }
}

// ==========================================
// BOATS — liveaboard fleet and Nile cruise ships
// ==========================================
export async function getBoats() {
  try {
    const snap = await getDocs(collection(adb(), 'boats'));
    const list = [];
    snap.forEach((d) => list.push({ id: d.id, _docId: d.id, ...d.data() }));
    return list;
  } catch (e) {
    console.error('Error reading boats:', e);
    return [];
  }
}

export async function addBoat(boat) {
  try {
    const ref = await addDoc(collection(adb(), 'boats'), { ...boat, createdAt: new Date().toISOString() });
    return { id: ref.id, ...boat };
  } catch (e) {
    console.error('Error adding boat:', e);
    return null;
  }
}

export async function updateBoat(id, boat) {
  try {
    const key = String(id);
    const direct = doc(adb(), 'boats', key);
    const snap = await safeGetDoc(direct);
    const target = snap.exists() ? direct : null;
    if (target) {
      await setDoc(target, { ...boat, updatedAt: new Date().toISOString() }, { merge: true });
      return true;
    }
    const q = query(collection(adb(), 'boats'), where('slug', '==', String(boat.slug || '')), limit(1));
    const found = await safeGetDocs(q);
    if (found.empty) return false;
    await setDoc(found.docs[0].ref, { ...boat, updatedAt: new Date().toISOString() }, { merge: true });
    return true;
  } catch (e) {
    console.error('Error updating boat:', e);
    return false;
  }
}

export async function deleteBoat(id) {
  try {
    await deleteDoc(doc(adb(), 'boats', String(id)));
    return true;
  } catch (e) {
    console.error('Error deleting boat:', e);
    return false;
  }
}

// ==========================================
// BOOKINGS CRUD
// ==========================================

export async function getBookings() {
  try {
    // Fetch without orderBy to avoid Firestore composite index requirement
    const snapshot = await getDocs(collection(adb(), COL.BOOKINGS));
    const bookings = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    // Sort in memory: newest first by createdAt, then by date
    return bookings.sort((a, b) => {
      const da = a.createdAt ? new Date(a.createdAt) : new Date(a.date || 0);
      const db_ = b.createdAt ? new Date(b.createdAt) : new Date(b.date || 0);
      return db_ - da;
    });
  } catch (e) {
    console.error('Error fetching bookings:', e);
    return [];
  }
}

export async function saveBookings(bookings) {
  try {
    const batch = safeWriteBatch(adb());
    const existing = await getDocs(collection(adb(), COL.BOOKINGS));
    existing.docs.forEach(d => batch.delete(d.ref));
    bookings.forEach(booking => {
      batch.set(doc(adb(), COL.BOOKINGS, booking.id), booking);
    });
    await batch.commit();
    return true;
  } catch (e) {
    console.error('Error saving bookings:', e);
    return false;
  }
}

export async function addBooking(bookingData) {
  try {
    const nextId = bookingData.id || `BK-${Date.now().toString().slice(-4)}${Math.floor(Math.random() * 10)}`;
    const newBooking = {
      date: getLocalDateString(),
      status: 'مؤكد',
      ...bookingData,
      id: nextId,
    };

    // If promoCode is present but agentId is missing, resolve agent
    if (newBooking.promoCode && !newBooking.agentId) {
      const val = await validatePromoCode(newBooking.promoCode);
      if (val && val.isValid && val.agentId) {
        newBooking.agentId = val.agentId;
        if (!newBooking.agentName || newBooking.agentName === 'مباشر (بدون وكيل)' || newBooking.agentName === 'directAgent') {
          newBooking.agentName = val.agentName;
        }
      }
    }

    await setDoc(doc(adb(), COL.BOOKINGS, nextId), newBooking);

    // Update agent sales
    if (newBooking.agentId) {
      const agentRef = doc(adb(), COL.AGENTS, String(newBooking.agentId));
      const agentSnap = await safeGetDoc(agentRef);
      if (agentSnap && agentSnap.exists()) {
        await safeUpdateDoc(agentRef, { sales: increment(newBooking.finalAmount || 0) });
      }
    }

    // Record promo code use
    if (newBooking.promoCode) {
      await consumePromoCode(newBooking.promoCode);
    }

    return newBooking;
  } catch (e) {
    console.error('Error adding booking:', e);
    return false;
  }
}

// ── Agent commission, frozen at confirmation ────────────────────────────────
// The rate belongs to the service and to the agent's tier at the moment the
// booking is confirmed. Reading it back later from whatever the service or the
// agent says today would silently rewrite a settled commission, so the numbers
// are written onto the booking once and read from there afterwards.
async function freezeCommissionOnRef(bookingRef, booking) {
  if (!bookingRef || !booking) return null;
  if (!booking.agentId) return null; // no agent, no commission
  if (booking.commissionFrozenAt) return null; // already settled
  try {
    const [trips, packages, agent] = await Promise.all([
      getAllTripsOrThrow().catch(() => []),
      getAllPackagesOrThrow().catch(() => []),
      getAgentById(booking.agentId).catch(() => null),
    ]);
    const result = computeBookingCommission({
      booking,
      services: [...(trips || []), ...(packages || [])],
      agent,
    });
    if (!result) return null;
    await safeUpdateDoc(bookingRef, {
      serviceCommissionRate: result.rate,
      serviceCommissionAmount: result.amount,
      commissionBaseAmount: result.base,
      commissionBaseKind: result.baseKind,
      commissionTaxAmount: result.taxAmount,
      commissionBaseSource: result.baseSource,
      commissionServiceId: result.serviceId,
      agentTierAtConfirmation: result.agentTier,
      commissionCategory: result.category,
      commissionRateSource: result.rateSource,
      commissionFrozenAt: new Date().toISOString(),
      commissionPayoutStatus: booking.commissionPayoutStatus === 'transferred' ? 'transferred' : 'processing',
    });
    return result;
  } catch (e) {
    console.error('Error freezing booking commission:', e);
    return null;
  }
}

/**
 * Freeze the commission for a booking that has just been confirmed.
 * Safe to call more than once: an already frozen booking is left untouched.
 */
export async function freezeBookingCommission(bookingId) {
  if (!bookingId) return null;
  try {
    let bookingRef = doc(adb(), COL.BOOKINGS, String(bookingId));
    let snap = await safeGetDoc(bookingRef);
    if (!snap || !snap.exists()) {
      const q = query(collection(adb(), COL.BOOKINGS), where('id', '==', String(bookingId)), limit(1));
      const found = await safeGetDocs(q);
      if (!found || found.empty) return null;
      bookingRef = found.docs[0].ref;
      snap = found.docs[0];
    }
    return await freezeCommissionOnRef(bookingRef, { id: bookingId, ...snap.data() });
  } catch (e) {
    console.error('Error freezing booking commission:', e);
    return null;
  }
}

export async function updateBookingCommissionPayout(id, commissionPayoutStatus) {
  try {
    let bookingRef = doc(adb(), COL.BOOKINGS, id);
    let bookingSnap = await safeGetDoc(bookingRef);
    if (!bookingSnap.exists()) {
      const q = query(collection(adb(), COL.BOOKINGS), where('id', '==', id), limit(1));
      const snapshot = await safeGetDocs(q);
      if (snapshot.empty) return false;
      bookingRef = snapshot.docs[0].ref;
    }
    await safeUpdateDoc(bookingRef, {
      commissionPayoutStatus,
      commissionTransferredAt: commissionPayoutStatus === 'transferred' ? new Date().toISOString() : null
    });
    return true;
  } catch (e) {
    console.error('Error updating booking commission payout:', e);
    return false;
  }
}

/**
 * Remember the xPay payment reference on the booking. The refund API reverses a
 * payment by its payment intent (pi_…), which the webhook carries; without this
 * a refund could only be done by hand in the xPay dashboard.
 */
export async function recordXPayPaymentRef(id, paymentIntentId) {
  const pi = String(paymentIntentId || '').trim();
  if (!id || !pi) return false;
  try {
    let bookingRef = doc(adb(), COL.BOOKINGS, String(id));
    let snap = await safeGetDoc(bookingRef);
    if (!snap.exists()) {
      const q = query(collection(adb(), COL.BOOKINGS), where('id', '==', String(id)), limit(1));
      const found = await safeGetDocs(q);
      if (found.empty) return false;
      bookingRef = found.docs[0].ref;
    }
    await safeUpdateDoc(bookingRef, { xpayPaymentIntentId: pi, xpayPaymentRefAt: new Date().toISOString() });
    return true;
  } catch (e) {
    console.error('Error recording xPay payment reference:', e);
    return false;
  }
}

export async function updateBookingStatus(id, newStatus) {
  try {
    // 1) Try direct document path lookup first
    let bookingRef = doc(adb(), COL.BOOKINGS, id);
    let bookingSnap = await safeGetDoc(bookingRef);

    // 2) If not found by path, query by data field 'id' (handles legacy bookings)
    if (!bookingSnap.exists()) {
      const q = query(collection(adb(), COL.BOOKINGS), where('id', '==', id), limit(1));
      const snapshot = await safeGetDocs(q);
      if (snapshot.empty) {
        console.error('updateBookingStatus: booking not found for id:', id);
        return false;
      }
      bookingRef = snapshot.docs[0].ref;
      bookingSnap = snapshot.docs[0];
    }

    const oldBooking = bookingSnap.data();
    const oldStatus = oldBooking.status;

    await safeUpdateDoc(bookingRef, { status: newStatus });

    // Confirmation is the moment the commission is settled: the service's own
    // rate for the agent's tier, on the total after discount, stored on the
    // booking so later edits to either cannot change it.
    if (isConfirmedStatus(newStatus) && !isConfirmedStatus(oldStatus)) {
      await freezeCommissionOnRef(bookingRef, { ...oldBooking, id: oldBooking.id || id, status: newStatus });
    }

    // Handle agent sales adjustment on cancel/restore
    if (newStatus === 'ملغي' && oldStatus !== 'ملغي' && oldStatus !== 'فاشل' && oldBooking.agentId) {
      const agentRef = doc(adb(), COL.AGENTS, String(oldBooking.agentId));
      await safeUpdateDoc(agentRef, { sales: increment(-(oldBooking.finalAmount || 0)) });
    } else if (oldStatus === 'ملغي' && newStatus !== 'ملغي' && newStatus !== 'فاشل' && oldBooking.agentId) {
      const agentRef = doc(adb(), COL.AGENTS, String(oldBooking.agentId));
      await safeUpdateDoc(agentRef, { sales: increment(oldBooking.finalAmount || 0) });
    }

    return true;
  } catch (e) {
    console.error('Error updating booking status:', e);
    return false;
  }
}

export async function deleteBooking(id) {
  try {
    await deleteDoc(doc(adb(), COL.BOOKINGS, id));
    return true;
  } catch (e) {
    console.error('Error deleting booking:', e);
    return false;
  }
}

// ==========================================
// PROMO CODES CRUD
// ==========================================

export async function getPromoCodes() {
  try {
    const snapshot = await getDocs(collection(adb(), COL.PROMO_CODES));
    const all = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    // Deduplicate legacy twin docs (e.g. `agent_<id>_<CODE>` alongside `<CODE>`)
    const byCode = new Map();
    for (const item of all) {
      const key = String(item.code || item.id || '').trim().toUpperCase();
      if (!key) continue;
      const existing = byCode.get(key);
      if (!existing) {
        byCode.set(key, item);
      } else if (String(item.id).trim().toUpperCase() === key && String(existing.id).trim().toUpperCase() !== key) {
        // Prefer canonical doc whose Firestore ID matches the promo code
        byCode.set(key, item);
      }
    }
    return Array.from(byCode.values());
  } catch (e) {
    console.error('Error loading promo codes:', e);
    return DEFAULT_PROMO_CODES;
  }
}

export async function savePromoCodes(codes) {
  try {
    const batch = safeWriteBatch(adb());
    const existing = await getDocs(collection(adb(), COL.PROMO_CODES));
    existing.docs.forEach(d => batch.delete(d.ref));
    codes.forEach(code => {
      batch.set(doc(adb(), COL.PROMO_CODES, code.code), code);
    });
    await batch.commit();
    return true;
  } catch (e) {
    console.error('Error saving promo codes:', e);
    return false;
  }
}

export async function addPromoCode(codeData) {
  try {
    const cleanCode = codeData.code.trim().toUpperCase();

    // Check if code already exists (by doc ID or case-insensitive code field)
    const existingSnap = await getDoc(doc(adb(), COL.PROMO_CODES, cleanCode));
    if (existingSnap.exists()) {
      return { error: 'كود الخصم هذا موجود بالفعل!' };
    }
    const allExisting = await getDocs(collection(adb(), COL.PROMO_CODES));
    if (allExisting.docs.some(d => String(d.data()?.code || '').trim().toUpperCase() === cleanCode)) {
      return { error: 'كود الخصم هذا موجود بالفعل!' };
    }

    const newCode = {
      code: cleanCode,
      usedCount: 0,
      isActive: true,
      createdAt: getLocalDateString(),
      ...codeData,
      code: cleanCode,
    };

    await setDoc(doc(adb(), COL.PROMO_CODES, cleanCode), newCode);

    // Update agent promoCodes array
    if (newCode.agentId) {
      const agentRef = doc(adb(), COL.AGENTS, String(newCode.agentId));
      const agentSnap = await getDoc(agentRef);
      if (agentSnap.exists()) {
        const agentData = agentSnap.data();
        const currentCodes = agentData.promoCodes || [];
        if (!currentCodes.includes(cleanCode)) {
          await updateDoc(agentRef, { promoCodes: [...currentCodes, cleanCode] });
        }
      }
    }

    return newCode;
  } catch (e) {
    console.error('Error adding promo code:', e);
    return false;
  }
}

export async function deletePromoCode(code, docId = null) {
  try {
    let targetRef = null;
    let deletedCode = null;

    if (docId) {
      const byIdRef = doc(adb(), COL.PROMO_CODES, String(docId));
      const byIdSnap = await getDoc(byIdRef);
      if (byIdSnap.exists()) {
        targetRef = byIdRef;
        deletedCode = byIdSnap.data();
      }
    }

    if (!targetRef && code) {
      const directRef = doc(adb(), COL.PROMO_CODES, String(code));
      const directSnap = await getDoc(directRef);
      if (directSnap.exists()) {
        targetRef = directRef;
        deletedCode = directSnap.data();
      } else {
        const allSnap = await getDocs(collection(adb(), COL.PROMO_CODES));
        const normalized = String(code).trim().toUpperCase();
        const match = allSnap.docs.find(d =>
          String(d.id).trim().toUpperCase() === normalized ||
          String(d.data()?.code || '').trim().toUpperCase() === normalized
        );
        if (match) {
          targetRef = match.ref;
          deletedCode = match.data();
        }
      }
    }

    if (!targetRef) return false;

    await deleteDoc(targetRef);

    // Also clean up any legacy twin documents with the same promo code (e.g. `agent_<id>_<CODE>`)
    const codeStr = String(deletedCode?.code || code || '').trim().toUpperCase();
    if (codeStr) {
      const allDocsSnap = await getDocs(collection(adb(), COL.PROMO_CODES));
      for (const d of allDocsSnap.docs) {
        if (String(d.data()?.code || '').trim().toUpperCase() === codeStr) {
          await deleteDoc(d.ref);
        }
      }
    }

    // Remove from agent promoCodes array
    if (deletedCode?.agentId && codeStr) {
      const agentRef = doc(adb(), COL.AGENTS, String(deletedCode.agentId));
      const agentSnap = await getDoc(agentRef);
      if (agentSnap.exists()) {
        const agentData = agentSnap.data();
        await updateDoc(agentRef, {
          promoCodes: (agentData.promoCodes || []).filter(c => String(c).trim().toUpperCase() !== codeStr)
        });
      }
    }

    return true;
  } catch (e) {
    console.error('Error deleting promo code:', e);
    return false;
  }
}

export async function validatePromoCode(codeStr) {
  if (!codeStr) return { isValid: false, reason: 'الرجاء إدخال كود الخصم' };

  try {
    const cleanCode = codeStr.trim().toUpperCase();

    // 1. Check in PROMO_CODES collection by direct doc ID (code itself)
    const codeSnap = await safeGetDoc(doc(adb(), COL.PROMO_CODES, cleanCode));
    if (codeSnap && codeSnap.exists()) {
      const promo = codeSnap.data();

      // Handle both isActive (new) and active (legacy) field names
      const isActive = promo.isActive !== undefined ? promo.isActive : (promo.active !== undefined ? promo.active : true);
      if (isActive === false) {
        return { isValid: false, reason: 'كود الخصم غير نشط حالياً!' };
      }
      if (promo.maxUses && promo.usedCount >= promo.maxUses) {
        return { isValid: false, reason: 'عذراً، انتهت صلاحية استخدام هذا الكود لتجاوز الحد الأقصى!' };
      }
      if (promo.expiryDate && getLocalDateString() > promo.expiryDate) {
        return { isValid: false, reason: 'عذراً، هذا الكود منتهي الصلاحية!' };
      }

      let agentName = 'مباشر (بدون وكيل)';
      if (promo.agentId) {
        const agent = await getAgentById(promo.agentId);
        if (agent) {
          if (agent.status === 'موقوف' || agent.status === 'مرفوض') {
            return { isValid: false, reason: 'كود الخصم هذا تابع لوكيل غير نشط حالياً!' };
          }
          agentName = agent.name;
        }
      }

      return {
        isValid: true,
        code: promo.code || cleanCode,
        agentId: promo.agentId || null,
        agentName,
        discountType: promo.discountType || 'percentage',
        // Handle both discountValue (new) and discount (legacy) field names
        discountValue: Number(promo.discountValue || promo.discount) || 10
      };
    }

    // 1b. Scan PROMO_CODES collection by code field value (handles legacy agent_id_code doc IDs)
    const allPromoSnap = await safeGetDocs(collection(adb(), COL.PROMO_CODES));
    if (allPromoSnap && !allPromoSnap.empty) {
      const matchedPromoDoc = allPromoSnap.docs.find(d => {
        const data = d.data();
        return String(data.code || '').toUpperCase() === cleanCode;
      });
      if (matchedPromoDoc) {
        const promo = matchedPromoDoc.data();
        const isActive = promo.isActive !== undefined ? promo.isActive : (promo.active !== undefined ? promo.active : true);
        if (isActive === false) return { isValid: false, reason: 'كود الخصم غير نشط حالياً!' };
        if (promo.maxUses && promo.usedCount >= promo.maxUses) return { isValid: false, reason: 'عذراً، انتهت صلاحية استخدام هذا الكود!' };
        if (promo.expiryDate && getLocalDateString() > promo.expiryDate) return { isValid: false, reason: 'عذراً، هذا الكود منتهي الصلاحية!' };

        let agentName = 'مباشر (بدون وكيل)';
        if (promo.agentId) {
          const agent = await getAgentById(promo.agentId);
          if (agent) {
            if (agent.status === 'موقوف' || agent.status === 'مرفوض') return { isValid: false, reason: 'كود الخصم هذا تابع لوكيل غير نشط!' };
            agentName = agent.name;
          }
        }
        return {
          isValid: true,
          code: promo.code || cleanCode,
          agentId: promo.agentId || null,
          agentName,
          discountType: promo.discountType || 'percentage',
          discountValue: Number(promo.discountValue || promo.discount) || 10
        };
      }
    }

    // 2. Fallback: Search in AGENTS collection by promoCodes array or username or code
    const agents = await getAgents();
    const matchingAgent = (agents || []).find(a => {
      const codes = (a.promoCodes || []).map(c => String(c).trim().toUpperCase());
      const usernameMatch = a.username && String(a.username).trim().toUpperCase() === cleanCode;
      const codeMatch = a.code && String(a.code).trim().toUpperCase() === cleanCode;
      const idMatch = String(a.id) === cleanCode;
      return codes.includes(cleanCode) || usernameMatch || codeMatch || idMatch;
    });

    if (matchingAgent) {
      if (matchingAgent.status === 'موقوف' || matchingAgent.status === 'مرفوض') {
        return { isValid: false, reason: 'كود الخصم هذا تابع لوكيل غير نشط حالياً!' };
      }

      // Auto-create document in PROMO_CODES so future lookups are instant
      try {
        await setDoc(doc(adb(), COL.PROMO_CODES, cleanCode), {
          code: cleanCode,
          agentId: matchingAgent.id,
          discountType: 'percentage',
          discountValue: Number(matchingAgent.promoDiscount) || 10,
          usedCount: 0,
          isActive: true,
          createdAt: getLocalDateString(),
        });
      } catch (_) {}

      return {
        isValid: true,
        code: cleanCode,
        agentId: matchingAgent.id,
        agentName: matchingAgent.name,
        discountType: 'percentage',
        discountValue: Number(matchingAgent.promoDiscount) || 10
      };
    }

    return { isValid: false, reason: 'كود الخصم غير صحيح!' };
  } catch (e) {
    console.error('Error validating promo code:', e);
    return { isValid: false, reason: 'حدث خطأ في التحقق من الكود' };
  }
}

export async function consumePromoCode(codeStr) {
  try {
    if (!codeStr) return false;
    const cleanCode = codeStr.trim().toUpperCase();
    const codeRef = doc(adb(), COL.PROMO_CODES, cleanCode);
    const codeSnap = await safeGetDoc(codeRef);
    if (codeSnap && codeSnap.exists()) {
      await updateDoc(codeRef, { usedCount: increment(1) });
    }
    return true;
  } catch (e) {
    console.error('Error using promo code:', e);
    return false;
  }
}

// ==========================================
// REVIEWS CRUD
// ==========================================

export async function getReviewsOrThrow() {

  const q = query(collection(adb(), COL.REVIEWS), orderBy('date', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function getReviews() {
  try {
    return await getReviewsOrThrow();
  } catch (e) {
    console.error('[db.admin] getReviews failed:', e);
    return DEFAULT_REVIEWS;
  }
}

export async function addReview(reviewData) {
  try {
    const id = `rev-${Date.now()}`;
    const newReview = {
      id,
      date: getLocalDateString(),
      image: null,
      ...reviewData,
    };
    await setDoc(doc(adb(), COL.REVIEWS, id), newReview);
    return newReview;
  } catch (e) {
    console.error('Error adding review:', e);
    return false;
  }
}

export async function updateReview(id, reviewData) {
  try {
    await safeUpdateDoc(doc(adb(), COL.REVIEWS, id), reviewData);
    return true;
  } catch (e) {
    console.error('Error updating review:', e);
    return false;
  }
}

export async function deleteReview(id) {
  try {
    await safeDeleteDoc(doc(adb(), COL.REVIEWS, id));
    return true;
  } catch (e) {
    console.error('Error deleting review:', e);
    return false;
  }
}

// ==========================================
// SERVICE REVIEWS (verified per-service reviews)
// ==========================================

/**
 * Get all verified reviews for a specific service/trip.
 * @param {string} serviceId - The trip/service ID
 */
export async function getServiceReviews(serviceId) {
  if (!serviceId) return [];
  try {
    const q = query(
      collection(adb(), COL.SERVICE_REVIEWS),
      where('serviceId', '==', serviceId),
      orderBy('createdAt', 'desc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.error('Error fetching service reviews:', e);
    return [];
  }
}

/**
 * Add or update a verified review for a service.
 * Document ID = serviceId_userId to prevent duplicate reviews from same user.
 * @param {Object} reviewData
 * @param {string} reviewData.serviceId
 * @param {string} reviewData.userId - Firebase Auth UID
 * @param {string} reviewData.userName
 * @param {string} reviewData.userPhoto
 * @param {string} reviewData.userEmail
 * @param {number} reviewData.rating - 1 to 5
 * @param {string} reviewData.comment
 */
export async function addServiceReview({ serviceId, userId, userName, userPhoto, userEmail, rating, comment }) {
  if (!serviceId || !userId || !rating) return false;
  try {
    // Use composite key so same user can only have one review per service
    const docId = `${serviceId}_${userId}`;
    const reviewDoc = {
      serviceId,
      userId,
      userName: userName || 'Anonymous',
      userPhoto: userPhoto || '',
      userEmail: userEmail || '',
      rating: Math.min(5, Math.max(1, Math.round(rating))),
      comment: (comment || '').trim().slice(0, 1000),
      verified: true,
      createdAt: new Date().toISOString(),
      date: getLocalDateString(),
    };
    await setDoc(doc(adb(), COL.SERVICE_REVIEWS, docId), reviewDoc, { merge: true });
    return { id: docId, ...reviewDoc };
  } catch (e) {
    console.error('Error adding service review:', e);
    return false;
  }
}

/**
 * Check if a specific user has already reviewed a service.
 * @param {string} serviceId
 * @param {string} userId
 */
export async function getUserServiceReview(serviceId, userId) {
  if (!serviceId || !userId) return null;
  try {
    const docId = `${serviceId}_${userId}`;
    const snapshot = await getDoc(doc(adb(), COL.SERVICE_REVIEWS, docId));
    if (snapshot.exists()) return { id: snapshot.id, ...snapshot.data() };
    return null;
  } catch (e) {
    return null;
  }
}

// ==========================================
// SOCIAL MEDIA & SETTINGS
// ==========================================

export async function getSocialMediaOrThrow() {

  const snap = await safeGetDoc(doc(adb(), COL.SOCIAL, 'main'));
  return snap.exists() ? snap.data() : DEFAULT_SOCIAL;
}

export async function getSocialMedia() {
  try {
    return await getSocialMediaOrThrow();
  } catch (e) {
    console.error('[db.admin] getSocialMedia failed:', e);
    return DEFAULT_SOCIAL;
  }
}

export async function saveSocialMedia(socialData) {
  try {
    await safeSetDoc(doc(adb(), COL.SOCIAL, 'main'), socialData, { merge: true });
    return true;
  } catch (e) {
    console.error('Error saving social media:', e);
    return false;
  }
}

export async function getSettingsOrThrow() {

  const snap = await getDoc(doc(adb(), COL.SETTINGS, 'main'));
  const data = snap.exists() ? snap.data() : DEFAULT_SETTINGS;
  // The seeded document (and every fallback) carries a placeholder number that
  // never connects. Swap it for the real one instead of shipping a dead link.
  if (!data || PLACEHOLDER_PHONES.has(String(data.whatsapp || '').trim())) {
    return { ...DEFAULT_SETTINGS, ...(data || {}), whatsapp: REAL_WHATSAPP };
  }
  return data;
}

export async function getSettings() {
  try {
    return await getSettingsOrThrow();
  } catch (e) {
    console.error('[db.admin] getSettings failed:', e);
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settingsData) {
  try {
    // Reset circuit breaker for save operations
    _circuitBreaker.tripped = false;
    _circuitBreaker.trippedAt = null;
    _circuitBreaker.errorLogged = false;

    console.log('Saving settings to Firebase:', Object.keys(settingsData));
    const { stripSecretSettings } = await import('./settingsProjection');
    await safeSetDoc(doc(adb(), COL.SETTINGS, 'main'), stripSecretSettings(settingsData), { merge: true });
    console.log('Settings saved successfully');
    return true;
  } catch (e) {
    console.error('Error saving settings:', e);
    // Reset circuit breaker on error to allow retry
    _circuitBreaker.tripped = false;
    _circuitBreaker.trippedAt = null;
    _circuitBreaker.errorLogged = false;
    return false;
  }
}

// ==========================================
// BANK ACCOUNTS & CUSTOM PAYMENT GATEWAY
// ==========================================

export async function getBankAccounts() {
  try {
    const snapshot = await safeGetDocs(collection(adb(), COL.BANK_ACCOUNTS));
    if (snapshot && !snapshot.empty) {
      return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    }
    // Fallback: check inside settings
    const settings = await getSettings();
    if (settings && settings.bankAccounts && Array.isArray(settings.bankAccounts)) {
      return settings.bankAccounts;
    }
    return [];
  } catch (e) {
    console.error('Error fetching bank accounts:', e);
    return [];
  }
}

export async function addBankAccount(accountData) {
  try {
    const id = accountData.id || `bank_${Date.now()}`;
    const newAccount = {
      id,
      bankName: accountData.bankName || '',
      accountName: accountData.accountName || '',
      accountNumber: accountData.accountNumber || '',
      iban: accountData.iban || '',
      swift: accountData.swift || '',
      currency: accountData.currency || 'EUR',
      country: accountData.country || 'EG',
      instructions: accountData.instructions || '',
      instructionsAr: accountData.instructionsAr || '',
      instructionsEn: accountData.instructionsEn || '',
      instructionsDe: accountData.instructionsDe || '',
      qrCodeUrl: accountData.qrCodeUrl || '',
      logoUrl: accountData.logoUrl || '',
      isActive: accountData.isActive !== undefined ? accountData.isActive : true,
      displayOrder: Number(accountData.displayOrder) || 0,
      createdAt: new Date().toISOString()
    };
    await setDoc(doc(adb(), COL.BANK_ACCOUNTS, id), newAccount);
    return newAccount;
  } catch (e) {
    console.error('Error adding bank account:', e);
    return null;
  }
}

export async function updateBankAccount(id, data) {
  try {
    const ref = doc(adb(), COL.BANK_ACCOUNTS, String(id));
    await safeUpdateDoc(ref, {
      ...data,
      updatedAt: new Date().toISOString()
    });
    return true;
  } catch (e) {
    console.error('Error updating bank account:', e);
    return false;
  }
}

export async function deleteBankAccount(id) {
  try {
    await deleteDoc(doc(adb(), COL.BANK_ACCOUNTS, String(id)));
    return true;
  } catch (e) {
    console.error('Error deleting bank account:', e);
    return false;
  }
}

export async function saveBankAccounts(accounts) {
  try {
    const batch = safeWriteBatch(adb());
    const existing = await safeGetDocs(collection(adb(), COL.BANK_ACCOUNTS));
    if (existing && !existing.empty) {
      existing.docs.forEach(d => batch.delete(d.ref));
    }
    accounts.forEach(acc => {
      const id = acc.id || `bank_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      batch.set(doc(adb(), COL.BANK_ACCOUNTS, id), {
        ...acc,
        id,
        updatedAt: new Date().toISOString()
      });
    });
    await batch.commit();
    return true;
  } catch (e) {
    console.error('Error saving bank accounts batch:', e);
    return false;
  }
}

export async function updateBookingReceipt(bookingId, receiptData) {
  try {
    let bookingRef = doc(adb(), COL.BOOKINGS, String(bookingId));
    let bookingSnap = await safeGetDoc(bookingRef);

    if (!bookingSnap || !bookingSnap.exists()) {
      const q = query(collection(adb(), COL.BOOKINGS), where('id', '==', String(bookingId)), limit(1));
      const snapshot = await safeGetDocs(q);
      if (!snapshot || snapshot.empty) {
        console.error('updateBookingReceipt: booking not found for id:', bookingId);
        return false;
      }
      bookingRef = snapshot.docs[0].ref;
    }

    const payload = {
      receiptUrl: receiptData.receiptUrl || '',
      receiptTxRef: receiptData.receiptTxRef || '',
      receiptBankName: receiptData.receiptBankName || '',
      receiptBankAccountId: receiptData.receiptBankAccountId || '',
      receiptUploadedAt: new Date().toISOString(),
      clientReceiptNotes: receiptData.clientNotes || '',
      status: 'في انتظار تأكيد الدفع',
      paymentType: 'bank_transfer_custom'
    };

    await safeUpdateDoc(bookingRef, payload);
    return true;
  } catch (e) {
    console.error('Error updating booking receipt:', e);
    return false;
  }
}

export async function confirmBankPayment(bookingId, adminNote = '') {
  try {
    let bookingRef = doc(adb(), COL.BOOKINGS, String(bookingId));
    let bookingSnap = await safeGetDoc(bookingRef);

    if (!bookingSnap || !bookingSnap.exists()) {
      const q = query(collection(adb(), COL.BOOKINGS), where('id', '==', String(bookingId)), limit(1));
      const snapshot = await safeGetDocs(q);
      if (!snapshot || snapshot.empty) {
        return false;
      }
      bookingRef = snapshot.docs[0].ref;
      bookingSnap = snapshot.docs[0];
    }

    const bookingData = bookingSnap.data();

    await safeUpdateDoc(bookingRef, {
      status: 'مؤكد',
      paymentConfirmedAt: new Date().toISOString(),
      adminNote: adminNote || '',
      paymentVerified: true
    });

    // If booking has agent, update agent sales
    if (bookingData.agentId && bookingData.status !== 'مؤكد') {
      const agentRef = doc(adb(), COL.AGENTS, String(bookingData.agentId));
      await safeUpdateDoc(agentRef, { sales: increment(bookingData.finalAmount || 0) });
    }

    // A confirmed bank transfer settles the commission exactly like any other
    // confirmation: same per-service rate, same after-discount base.
    if (bookingData.status !== 'مؤكد') {
      await freezeCommissionOnRef(bookingRef, { ...bookingData, id: bookingData.id || bookingId, status: 'مؤكد' });
    }

    return true;
  } catch (e) {
    console.error('Error confirming bank payment:', e);
    return false;
  }
}

export async function rejectBankPayment(bookingId, rejectionReason = '') {
  try {
    let bookingRef = doc(adb(), COL.BOOKINGS, String(bookingId));
    let bookingSnap = await safeGetDoc(bookingRef);

    if (!bookingSnap || !bookingSnap.exists()) {
      const q = query(collection(adb(), COL.BOOKINGS), where('id', '==', String(bookingId)), limit(1));
      const snapshot = await safeGetDocs(q);
      if (!snapshot || snapshot.empty) {
        return false;
      }
      bookingRef = snapshot.docs[0].ref;
    }

    await safeUpdateDoc(bookingRef, {
      status: 'مرفوض',
      paymentRejectedAt: new Date().toISOString(),
      rejectionReason: rejectionReason || 'Payment receipt could not be verified'
    });

    return true;
  } catch (e) {
    console.error('Error rejecting bank payment:', e);
    return false;
  }
}

// ==========================================
// PARTNERS CRUD (Hotels, Restaurants, Yachts, Activities)
// ==========================================

export const DEFAULT_PARTNERS = [
  {
    id: 'partner-rixos-hurghada',
    nameAr: 'ريكسوس بريميوم مجاويش سويتس وفلل',
    nameEn: 'Rixos Premium Magawish Suites & Villas',
    category: 'hotel',
    categoryLabelAr: 'فندق ومنتجع فاخر',
    categoryLabelEn: 'Luxury Resort & Villas',
    city: 'hurghada',
    cityLabelAr: 'الغردقة',
    cityLabelEn: 'Hurghada',
    image: '/tourism_bg_1781458159506.png',
    rating: 5.0,
    descriptionAr: 'منتجع فندقي فائق الفخامة على شواطئ البحر الأحمر مع أجنحة وفلل خاصة وتجارب طعام عالمية وخدمات VIP لضيوف أورلوكسوس.',
    descriptionEn: 'Ultra-luxury Red Sea beachfront resort featuring private villas, world-class dining, and bespoke VIP hospitality for ORLUXUS guests.',
    websiteUrl: 'https://www.orluxus.com',
    featured: true,
    discountOffer: 'خصم حصري 15% لعملاء أورلوكسوس'
  },
  {
    id: 'partner-steigenberger-aldau',
    nameAr: 'شتايجنبرجر ألدو بيتش ريزورت',
    nameEn: 'Steigenberger ALDAU Beach Hotel',
    category: 'hotel',
    categoryLabelAr: 'منتجع وسبا عالمي',
    categoryLabelEn: 'World-Class Spa Resort',
    city: 'hurghada',
    cityLabelAr: 'الغردقة',
    cityLabelEn: 'Hurghada',
    image: '/egypt_bg.webp',
    rating: 4.9,
    descriptionAr: 'أحد أرقى منتجعات الغردقة مع ملاعب جولف وشاطئ رملي خاص وخدمات استجمام متكاملة.',
    descriptionEn: 'One of the most prestigious luxury resorts in Hurghada featuring a championship golf course and private sandy beach.',
    websiteUrl: 'https://www.orluxus.com',
    featured: true,
    discountOffer: 'مشروب ترحيبي وترقية مجانية للغرف'
  },
  {
    id: 'partner-marina-yachts',
    nameAr: 'مارينا لاكجري لليخوت الملكية',
    nameEn: 'Red Sea Royal Yachts Marina',
    category: 'yacht',
    categoryLabelAr: 'يخوت بحرية خاصة',
    categoryLabelEn: 'Private Marine Yachts',
    city: 'el-gouna',
    cityLabelAr: 'الجونة',
    cityLabelEn: 'El Gouna',
    image: '/tourism_bg_1781458159506.png',
    rating: 5.0,
    descriptionAr: 'أسطول يخوت حديث ومجهز بأحدث تقنيات الإبحار وطهاة محترفين لرحلات جزر البحر الأحمر الخاصة.',
    descriptionEn: 'State-of-the-art private yacht fleet with professional crew and private chefs for custom island exploration.',
    websiteUrl: 'https://www.orluxus.com',
    featured: true,
    discountOffer: 'باقات إبحار VIP بأسعار خاصة'
  },
  {
    id: 'partner-le-bistro-sharm',
    nameAr: 'مطعم وبار لو بيسترو للمأكولات البحرية',
    nameEn: 'Le Bistro Seafood & Fine Dining',
    category: 'restaurant',
    categoryLabelAr: 'مطعم مأكولات بحرية فاخر',
    categoryLabelEn: 'Seafood Fine Dining',
    city: 'sharm-el-sheikh',
    cityLabelAr: 'شرم الشيخ',
    cityLabelEn: 'Sharm El Sheikh',
    image: '/egypt_bg.webp',
    rating: 4.8,
    descriptionAr: 'تجربة طعام استثنائية بإطلالة بانورامية على خليج نعمة مع أرقى الأسماك والمأكولات البحرية الطازجة.',
    descriptionEn: 'Exceptional dining experience with panoramic Naama Bay views serving the freshest catch and international gourmet dishes.',
    websiteUrl: 'https://www.orluxus.com',
    featured: true,
    discountOffer: 'حجز طاولات VIP مع خصم 10%'
  }
];

export async function getPartners() {
  try {
    const snapshot = await safeGetDocs(collection(adb(), COL.PARTNERS));
    if (snapshot && !snapshot.empty) {
      const items = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      return items.filter(p => !p.deleted);
    }
    return DEFAULT_PARTNERS;
  } catch (e) {
    console.error('Error fetching partners:', e);
    return DEFAULT_PARTNERS;
  }
}

export async function addPartner(partnerData) {
  try {
    const id = partnerData.id || `partner-${Date.now()}`;
    const newPartner = {
      id,
      createdAt: new Date().toISOString(),
      ...partnerData,
    };
    await safeSetDoc(doc(adb(), COL.PARTNERS, id), newPartner);
    return newPartner;
  } catch (e) {
    console.error('Error adding partner:', e);
    return false;
  }
}

export async function updatePartner(id, partnerData) {
  try {
    const partnerRef = doc(adb(), COL.PARTNERS, String(id));
    await safeUpdateDoc(partnerRef, {
      ...partnerData,
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (e) {
    console.error('Error updating partner:', e);
    return false;
  }
}

export async function deletePartner(id) {
  try {
    const partnerRef = doc(adb(), COL.PARTNERS, String(id));
    await safeDeleteDoc(partnerRef);
    return true;
  } catch (e) {
    console.error('Error deleting partner:', e);
    return false;
  }
}

// تحقق من إعداد Firebase
export const isFirebaseConfigured = () => {
  return isAdminSdkConfigured();
};

// تفريغ كامل النظام (للاستخدام من قبل المسؤول فقط)
export async function clearAllData() {
  if (!isAdminSdkConfigured()) return { success: false, error: 'Firebase not configured' };
  
  try {
    const collections = [COL.BOOKINGS, COL.AGENTS, COL.PROMO_CODES, COL.REVIEWS, COL.SOCIAL, COL.SETTINGS];
    
    for (const colName of collections) {
      const colRef = collection(adb(), colName);
      const snapshot = await getDocs(colRef);
      
      const batch = writeBatch(adb());
      snapshot.docs.forEach((doc) => {
        batch.delete(doc.ref);
      });
      
      if (snapshot.size > 0) {
        await batch.commit();
      }
    }
    
    return { success: true };
  } catch (error) {
    console.error('Error clearing all data:', error);
    return { success: false, error: error.message };
  }
}
