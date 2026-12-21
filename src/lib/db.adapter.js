/**
 * db.adapter.js — Unified Database Layer
 * 
 * Uses Firebase Firestore when configured.
 * Falls back to localStorage in development mode.
 * Upstash Redis is removed for better performance and reliability.
 */

import { reportDataFailure, reportDataSuccess } from './dataStatus';
import { getSettingsCached } from '@/lib/settingsCache';

import {
  getTrips as fbGetTrips,
  getAllTrips as fbGetAllTrips,
  addTrip as fbAddTrip,
  updateTrip as fbUpdateTrip,
  deleteTrip as fbDeleteTrip,
  getPackages as fbGetPackages,
  addPackage as fbAddPackage,
  updatePackage as fbUpdatePackage,
  deletePackage as fbDeletePackage,
  getAgents as fbGetAgents,
  saveAgents as fbSaveAgents,
  getAgentById as fbGetAgentById,
  getAgentByUsername as fbGetAgentByUsername,
  addAgent as fbAddAgent,
  updateAgent as fbUpdateAgent,
  deleteAgent as fbDeleteAgent,
  getBookings as fbGetBookings,
  saveBookings as fbSaveBookings,
  addBooking as fbAddBooking,
  updateBookingStatus as fbUpdateBookingStatus,
  deleteBooking as fbDeleteBooking,
  getPromoCodes as fbGetPromoCodes,
  savePromoCodes as fbSavePromoCodes,
  addPromoCode as fbAddPromoCode,
  deletePromoCode as fbDeletePromoCode,
  validatePromoCode as fbValidatePromoCode,
  consumePromoCode as fbConsumePromoCode,
  clearAllData as fbClearAllData,
  getReviews as fbGetReviews,
  addReview as fbAddReview,
  updateReview as fbUpdateReview,
  deleteReview as fbDeleteReview,
  getSocialMedia as fbGetSocialMedia,
  saveSocialMedia as fbSaveSocialMedia,
  getSettings as fbGetSettings,
  saveSettings as fbSaveSettings,
  initializeDB as fbInitializeDB,
  isFirebaseConfigured,
  subscribeToBookings,
  subscribeToReviews,
  subscribeToAgents,
  getServiceReviews as fbGetServiceReviews,
  addServiceReview as fbAddServiceReview,
  getUserServiceReview as fbGetUserServiceReview,
  getBankAccounts as fbGetBankAccounts,
  addBankAccount as fbAddBankAccount,
  updateBankAccount as fbUpdateBankAccount,
  deleteBankAccount as fbDeleteBankAccount,
  saveBankAccounts as fbSaveBankAccounts,
  updateBookingReceipt as fbUpdateBookingReceipt,
  confirmBankPayment as fbConfirmBankPayment,
  rejectBankPayment as fbRejectBankPayment,
  getPartners as fbGetPartners,
  addPartner as fbAddPartner,
  updatePartner as fbUpdatePartner,
  deletePartner as fbDeletePartner,
} from './db.firebase';


// Define DEFAULT constants locally since they're not in db.firebase
const DEFAULT_SOCIAL = {
  email: 'info@orluxus.com',
  facebook: '',
  instagram: '',
  tiktok: '',
  whatsapp: '+201038820019'
};

const DEFAULT_SETTINGS = {
  siteName: 'ORLUXUS',
  whatsapp: '+201038820019',
  emergencyPhone: '+201038820014',
  currency: 'EGP',
  paypalEmail: 'info@orluxus.com',
  allowReg: true,
  allowPromo: true,
  notifyEmail: false,
  commission: '10'
};

const DEFAULT_REVIEWS = [];

const DEFAULT_PROMO_CODES = [];

const DEFAULT_AGENTS = [];

const DEFAULT_BOOKINGS = [];

// ==========================================
// CLIENT-SIDE (browser) localStorage helpers
// ==========================================
const isClient = typeof window !== 'undefined';
const isProd = process.env.NODE_ENV === 'production';

function lsGet(key, fallback = null) {
  if (!isClient) return fallback;
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch { return fallback; }
}

function lsSet(key, value) {
  if (!isClient) return false;
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}

// Browser-only localStorage layer (dev mode only)
const ls = {
  getTrips: (slug, category) => {
    const staticTrips = [];
    const custom = lsGet(`trips_${slug}_${category}`, []);
    return [...staticTrips, ...custom];
  },
  addTrip: (slug, category, tripData) => {
    const existing = lsGet(`trips_${slug}_${category}`, []);
    const newTrip = { id: `custom-trip-${Date.now()}`, currency: 'EUR', rating: 5.0, reviews: 1, image: tripData.image || '/egypt_bg.webp', ...tripData };
    lsSet(`trips_${slug}_${category}`, [...existing, newTrip]);
    return newTrip;
  },
  getPackages: (pkgId) => lsGet(`packages_${pkgId}`, []),
  addPackage: (pkgId, packageData) => {
    const existing = lsGet(`packages_${pkgId}`, []);
    const newPkg = { id: `custom-pkg-${Date.now()}`, currency: 'EUR', rating: 5.0, reviews: 1, ...packageData };
    lsSet(`packages_${pkgId}`, [...existing, newPkg]);
    return newPkg;
  },
  getAgents: () => lsGet('agents_data', DEFAULT_AGENTS),
  saveAgents: (agents) => lsSet('agents_data', agents),
  getAgentById: (id) => {
    const agents = lsGet('agents_data', DEFAULT_AGENTS);
    return agents.find(a => String(a.id) === String(id)) || null;
  },
  getAgentByUsername: (username) => {
    const agents = lsGet('agents_data', DEFAULT_AGENTS);
    return agents.find(a => a.username?.toLowerCase() === username?.toLowerCase()) || null;
  },
  addAgent: (agentData) => {
    const agents = lsGet('agents_data', DEFAULT_AGENTS);
    const nextId = String(agents.length > 0 ? Math.max(...agents.map(a => parseInt(a.id) || 0)) + 1 : 1);
    const newAgent = { id: nextId, sales: 0, subAgents: 0, joinDate: getLocalDateString(), status: 'نشط', promoCodes: [], parentId: null, ...agentData };
    lsSet('agents_data', [...agents, newAgent]);
    return newAgent;
  },
  getBookings: () => lsGet('bookings_data', DEFAULT_BOOKINGS),
  saveBookings: (bookings) => lsSet('bookings_data', bookings),
  addBooking: (bookingData) => {
    const bookings = lsGet('bookings_data', DEFAULT_BOOKINGS);
    const nextId = `BK-${Date.now().toString().slice(-6)}`;
    const newBooking = { id: nextId, date: new Date().toISOString().split('T')[0], status: 'مؤكد', ...bookingData };
    lsSet('bookings_data', [newBooking, ...bookings]);
    return newBooking;
  },
  updateBookingStatus: (id, newStatus) => {
    const bookings = lsGet('bookings_data', DEFAULT_BOOKINGS);
    const idx = bookings.findIndex(b => b.id === id);
    if (idx === -1) return false;
    bookings[idx] = { ...bookings[idx], status: newStatus };
    lsSet('bookings_data', bookings);
    return true;
  },
  getPromoCodes: () => lsGet('promo_codes', DEFAULT_PROMO_CODES),
  savePromoCodes: (codes) => lsSet('promo_codes', codes),
  addPromoCode: (codeData) => {
    const codes = lsGet('promo_codes', DEFAULT_PROMO_CODES);
    const cleanCode = codeData.code.trim().toUpperCase();
    if (codes.some(c => c.code === cleanCode)) return { error: 'كود الخصم هذا موجود بالفعل!' };
    const newCode = { ...codeData, code: cleanCode, usedCount: 0, isActive: true, createdAt: new Date().toISOString().split('T')[0] };
    lsSet('promo_codes', [...codes, newCode]);
    if (newCode.agentId) {
      const agents = lsGet('agents_data', DEFAULT_AGENTS);
      const aIdx = agents.findIndex(a => String(a.id) === String(newCode.agentId));
      if (aIdx !== -1) { agents[aIdx].promoCodes = [...(agents[aIdx].promoCodes || []), cleanCode]; lsSet('agents_data', agents); }
    }
    return newCode;
  },
  deletePromoCode: (code, id) => {
    const codes = lsGet('promo_codes', DEFAULT_PROMO_CODES);
    let removed = false;
    const next = codes.filter(c => {
      if (!removed && ((id && c.id === id) || (!id && c.code === code))) {
        removed = true;
        return false;
      }
      return true;
    });
    lsSet('promo_codes', next);
    return true;
  },
  validatePromoCode: (codeStr) => {
    if (!codeStr) return { isValid: false, reason: 'الرجاء إدخال كود الخصم' };
    const codes = lsGet('promo_codes', DEFAULT_PROMO_CODES);
    const promo = codes.find(c => c.code.toUpperCase() === codeStr.trim().toUpperCase());
    if (!promo) return { isValid: false, reason: 'كود الخصم غير صحيح!' };
    // Default to true if isActive field doesn't exist (for backward compatibility)
    if (promo.isActive !== undefined && !promo.isActive) return { isValid: false, reason: 'كود الخصم غير نشط حالياً!' };
    if (promo.maxUses && promo.usedCount >= promo.maxUses) return { isValid: false, reason: 'انتهى الحد الأقصى لهذا الكود!' };
    if (promo.expiryDate && new Date().toISOString().split('T')[0] > promo.expiryDate) return { isValid: false, reason: 'هذا الكود منتهي الصلاحية!' };
    const agents = lsGet('agents_data', DEFAULT_AGENTS);
    const agent = agents.find(a => String(a.id) === String(promo.agentId));
    if (agent && agent.status !== 'نشط') return { isValid: false, reason: 'كود الخصم هذا تابع لوكيل موقوف!' };
    return { isValid: true, code: promo.code, agentId: promo.agentId, agentName: agent?.name || 'مباشر', discountType: promo.discountType, discountValue: promo.discountValue };
  },
  consumePromoCode: (codeStr) => {
    const codes = lsGet('promo_codes', DEFAULT_PROMO_CODES);
    const idx = codes.findIndex(c => c.code.toUpperCase() === codeStr.trim().toUpperCase());
    if (idx === -1) return false;
    codes[idx].usedCount = (codes[idx].usedCount || 0) + 1;
    return lsSet('promo_codes', codes);
  },
  clearAllData: () => {
    try {
      localStorage.removeItem('bookings_data');
      localStorage.removeItem('agents_data');
      localStorage.removeItem('promo_codes');
      localStorage.removeItem('site_reviews');
      localStorage.removeItem('settings_data');
      return { success: true };
    } catch (error) {
      console.error('Error clearing localStorage:', error);
      return { success: false, error: error.message };
    }
  },
  getReviews: () => lsGet('site_reviews', DEFAULT_REVIEWS),
  addReview: (reviewData) => {
    const reviews = lsGet('site_reviews', DEFAULT_REVIEWS);
    const newReview = { id: `rev-${Date.now()}`, date: new Date().toISOString().split('T')[0], ...reviewData };
    lsSet('site_reviews', [newReview, ...reviews]);
    return newReview;
  },
  getSocialMedia: () => DEFAULT_SOCIAL,
  saveSocialMedia: () => false,
  getSettings: () => lsGet('settings_data', DEFAULT_SETTINGS),
  saveSettings: (settingsData) => lsSet('settings_data', settingsData),
  initializeDB: () => {
    if (!isClient || isProd) return;
    if (!localStorage.getItem('agents_data')) lsSet('agents_data', DEFAULT_AGENTS);
    if (!localStorage.getItem('promo_codes')) lsSet('promo_codes', DEFAULT_PROMO_CODES);
    if (!localStorage.getItem('bookings_data')) lsSet('bookings_data', DEFAULT_BOOKINGS);
    if (!localStorage.getItem('site_reviews')) lsSet('site_reviews', DEFAULT_REVIEWS);
  },
};

// Auto-init localStorage in dev/browser
if (isClient && !isProd) ls.initializeDB();

// ==========================================
// ROUTING LOGIC
// Uses Upstash when on server (API routes).
// Uses localStorage when in browser (dev only).
// Always falls back to hardcoded defaults.
// ==========================================
// Client-side API caller
// Which public dataset an API call belongs to, so a failure can be surfaced in
// the UI instead of being rendered as an empty catalogue.
function datasetFor(url) {
  if (typeof url !== 'string') return null;
  if (url.includes('/api/trips')) return 'trips';
  if (url.includes('/api/packages')) return 'packages';
  if (url.includes('/api/reviews')) return 'reviews';
  if (url.includes('/api/events')) return 'events';
  if (url.includes('/api/settings')) return 'settings';
  return null;
}

async function apiCall(url, method = 'GET', body = null) {
  try {
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      cache: 'no-store',
    };
    if (body) {
      options.body = JSON.stringify(body);
    }
    const res = await fetch(url, options);
    if (!res.ok) {
      // 503 means the server could not read the catalogue. Remember it so the
      // UI can say so instead of showing an empty catalogue as "no trips".
      if (res.status === 503) {
        let message = null;
        try {
          message = (await res.clone().json())?.message || null;
        } catch (e) {
          // Not JSON: fall back to the generic message.
        }
        reportDataFailure(datasetFor(url), message);
      }
      return null;
    }
    const data = await res.json();
    reportDataSuccess(datasetFor(url));
    return data;
  } catch (err) {
    // Graceful fallback for network issues or aborted requests without polluting console
    return null;
  }
}

// ==========================================
// Uses Upstash when on server (API routes / SSR).
// Uses fetch API calls when in browser (client-side).
// ==========================================

// -- TRIPS --
// Client-side reads always go through /api/* (Admin SDK). The client
// Firestore SDK is server-side only — public pages must not open a
// direct Firestore connection (rules deny most collections anyway).
export async function getTrips(slug, category) {
  if (!isClient) return fbGetTrips(slug, category);

  const res = await apiCall(`/api/trips?slug=${encodeURIComponent(slug)}&category=${encodeURIComponent(category)}`);
  if (Array.isArray(res)) {
    // Never let an intermediary's catalogue/list response mix another
    // category or city into this page while it refreshes after hydration.
    return res.filter(trip => trip && !trip.deleted &&
      String(trip.slug || trip.citySlug || '').toLowerCase() === String(slug).toLowerCase() &&
      String(trip.category || trip.catId || '').toLowerCase() === String(category).toLowerCase());
  }

  // Static sample fallback
  return [];
}

// Admin reads go through their own path so they can never be answered by the
// shared public cache entry for /api/trips.
// Single-record reads used to confirm a save. They hit the admin-only path and
// read the document itself, so a warm list can never answer for a write.
export async function getTripForAdmin(id, slug, category) {
  if (!isClient) return null;
  return apiCall(
    `/api/admin/trips?id=${encodeURIComponent(id)}&slug=${encodeURIComponent(slug || '')}&category=${encodeURIComponent(category || '')}`
  );
}

export async function getPackageForAdmin(pkgId, id) {
  if (!isClient) return null;
  return apiCall(`/api/admin/packages?id=${encodeURIComponent(id)}&pkgId=${encodeURIComponent(pkgId || '')}`);
}

export async function getTripsForAdmin(slug, category) {
  if (!isClient) return fbGetTrips(slug, category);
  const res = await apiCall(`/api/admin/trips?slug=${slug}&category=${category}`);
  return Array.isArray(res) ? res : [];
}

export async function getAllTrips() {
  if (!isClient) return fbGetAllTrips();

  const res = await apiCall('/api/trips?all=true');
  return Array.isArray(res) ? res : [];
}

export async function addTrip(slug, category, tripData) {
  // Always use API route for writes (avoids Firebase client-side permission errors)
  if (!isClient) return fbAddTrip(slug, category, tripData);
  return await apiCall('/api/trips', 'POST', { slug, category, ...tripData });
}

export async function updateTrip(id, tripData) {
  if (!isClient) return fbUpdateTrip(id, tripData);
  const res = await apiCall('/api/trips', 'PUT', { id, ...tripData });
  return res ? (res.success === true || !!res.message) : false;
}

// Deletes need the server's own answer, including why it refused: apiCall drops
// a non-2xx body, which would turn "delete_not_confirmed" into a bare failure.
async function apiCallWithError(url, method, body) {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      cache: 'no-store',
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      data = null;
    }
    if (!res.ok) {
      if (data && typeof data === 'object' && (data.error || data.message)) return data;
      return { error: 'http_' + res.status };
    }
    return data || {};
  } catch (err) {
    return null;
  }
}

export async function deleteTrip(slug, category, id) {
  if (!isClient) return fbDeleteTrip(slug, category, id);
  return apiCallWithError('/api/trips', 'DELETE', { slug, category, id });
}

// -- PACKAGES --
export async function getPackages(pkgId) {
  if (!isClient) return fbGetPackages(pkgId);
  // The panel reads its own writes: this goes through the admin-only path so it
  // can never be answered by the shared public cache entry for /api/packages.
  const res = await apiCall(`/api/admin/packages?pkgId=${pkgId}`);
  return Array.isArray(res) ? res : [];
}

export async function addPackage(pkgId, packageData) {
  // Always use API route for writes
  if (!isClient) return fbAddPackage(pkgId, packageData);
  return await apiCall('/api/packages', 'POST', { pkgId, ...packageData });
}

export async function updatePackage(pkgId, id, packageData) {
  if (!isClient) return fbUpdatePackage(pkgId, id, packageData);
  // The caller needs the server's own verdict, not just a boolean: a save the
  // server refused carries the reason ("the stored values do not match", "the
  // database could not be reached") and the panel shows it instead of a generic
  // failure. apiCall drops a non-2xx body, so this goes through the variant that
  // keeps it.
  const res = await apiCallWithError('/api/packages', 'PUT', { pkgId, id, ...packageData });
  if (!res) return { ok: false, message: 'The panel could not reach the server. Nothing was saved.' };
  if (res.success === true) return { ok: true, response: res };
  return {
    ok: false,
    message: res.message || res.error || 'The server did not confirm the save.',
    fields: res.fields || null,
  };
}

export async function deletePackage(pkgId, id) {
  if (!isClient) return fbDeletePackage(pkgId, id);
  return apiCallWithError('/api/packages', 'DELETE', { pkgId, id });
}

// -- AGENTS --
export async function getAgents() {
  if (!isClient) return fbGetAgents();
  // Agents contain credentials — always go through the admin-only API route
  return await apiCall('/api/agents') || DEFAULT_AGENTS;
}

export async function saveAgents(agents) {
  if (!isClient) return fbSaveAgents(agents);
  const res = await apiCall('/api/agents', 'PUT', { bulk: true, agents });
  return res ? res.success : false;
}

export async function getAgentById(id) {
  if (!isClient) return fbGetAgentById(id);
  const agents = await getAgents();
  return agents.find(a => String(a.id) === String(id)) || null;
}

export async function getAgentByUsername(username) {
  if (!isClient) return fbGetAgentByUsername(username);
  const agents = await getAgents();
  return agents.find(a => a.username?.toLowerCase() === username?.toLowerCase()) || null;
}

export async function addAgent(agentData) {
  if (!isClient) return fbAddAgent(agentData);
  // With errors kept: the server names the field that clashed, and the admin
  // form shows that message instead of a generic failure.
  return await apiCallWithError('/api/agents', 'POST', agentData);
}

// Edit with the server's message preserved (field-named duplicate errors).
export async function updateAgentDetailed(id, agentData) {
  if (!isClient) {
    const ok = await fbUpdateAgent(id, agentData);
    return { success: ok };
  }
  return await apiCallWithError('/api/agents', 'PUT', { id, ...agentData });
}

// Issue a fresh password. The plaintext comes back exactly once.
export async function resetAgentPassword(id) {
  if (!isClient) return { error: 'Password reset needs the admin session.' };
  return await apiCallWithError('/api/agents/password', 'POST', { id });
}

export async function updateAgent(id, agentData) {
  if (!isClient) return fbUpdateAgent(id, agentData);
  const res = await apiCall('/api/agents', 'PUT', { id, ...agentData });
  return res ? res.success : false;
}

export async function deleteAgent(id) {
  if (!isClient) return fbDeleteAgent(id);
  const res = await apiCall('/api/agents', 'DELETE', { id });
  return res ? res.success : false;
}

// -- BOOKINGS --
export async function getBookings() {
  if (!isClient) return fbGetBookings();
  // Bookings contain customer PII — always go through the admin-only API route
  return await apiCall('/api/bookings') || DEFAULT_BOOKINGS;
}

export async function saveBookings(bookings) {
  if (!isClient) return fbSaveBookings(bookings);
  return false;
}

export async function addBooking(bookingData) {
  if (!isClient) return fbAddBooking(bookingData);
  return await apiCall('/api/bookings', 'POST', bookingData);
}

export async function updateBookingStatus(id, newStatus) {
  if (!isClient) return fbUpdateBookingStatus(id, newStatus);
  const res = await apiCall('/api/bookings', 'PUT', { id, status: newStatus });
  return res ? res.success : false;
}

export async function deleteBooking(id) {
  if (!isClient) return fbDeleteBooking(id);
  const res = await apiCall('/api/bookings', 'DELETE', { id });
  return res ? res.success : false;
}

// -- PROMO CODES --
export async function getPromoCodes() {
  if (!isClient) return fbGetPromoCodes();
  return await apiCall('/api/promo-codes') || DEFAULT_PROMO_CODES;
}

export async function savePromoCodes(codes) {
  if (!isClient) return fbSavePromoCodes(codes);
  const res = await apiCall('/api/promo-codes', 'PUT', codes);
  return res ? res.success : false;
}

export async function addPromoCode(codeData) {
  if (!isClient) return fbAddPromoCode(codeData);
  return await apiCall('/api/promo-codes', 'POST', codeData);
}

export async function deletePromoCode(code, id) {
  if (!isClient) return fbDeletePromoCode(code, id);
  const res = await apiCall('/api/promo-codes', 'DELETE', { code, id });
  return res ? res.success : false;
}

export async function validatePromoCode(codeStr) {
  if (!isClient) return fbValidatePromoCode(codeStr);
  return await apiCall(`/api/promo-codes?validate=${codeStr}`);
}

export async function consumePromoCode(codeStr) {
  if (!isClient) return fbConsumePromoCode(codeStr);
  const res = await apiCall('/api/promo-codes', 'POST', { action: 'use', code: codeStr });
  return res ? res.success : false;
}

// -- REVIEWS --
export async function getReviews() {
  if (!isClient) return fbGetReviews();
  return await apiCall('/api/reviews') || DEFAULT_REVIEWS;
}

export async function addReview(reviewData) {
  if (!isClient) return fbAddReview(reviewData);
  return await apiCall('/api/reviews', 'POST', reviewData);
}

export async function updateReview(id, data) {
  if (!isClient) return fbUpdateReview(id, data);
  const res = await apiCall('/api/reviews', 'PUT', { id, ...data });
  return res ? res.success : false;
}

export async function deleteReview(id) {
  if (!isClient) return fbDeleteReview(id);
  const res = await apiCall('/api/reviews?id=' + encodeURIComponent(id), 'DELETE');
  return res ? res.success : false;
}

// -- SOCIAL MEDIA --
export async function getSocialMedia() {
  if (!isClient) return fbGetSocialMedia();
  // Shares the single cached /api/settings request with the rest of the page
  const settings = await getSettingsCached();
  return settings || DEFAULT_SOCIAL;
}

export async function saveSocialMedia(data) {
  if (!isClient) return fbSaveSocialMedia(data);
  const res = await apiCall('/api/settings', 'POST', { type: 'social', data });
  return res ? res.success : false;
}

// -- SETTINGS --
export async function getSettings() {
  if (!isClient) return fbGetSettings();
  const settings = await apiCall('/api/settings');
  return settings || DEFAULT_SETTINGS;
}

export async function saveSettings(data) {
  if (!isClient) return fbSaveSettings(data);
  const res = await apiCall('/api/settings', 'POST', data);
  return res ? res.success : false;
}

// -- CLEAR ALL DATA --
export async function clearAllData() {
  if (!isClient) return fbClearAllData();
  const res = await apiCall('/api/settings', 'POST', { action: 'clearAllData' });
  return res || { success: false, error: 'Failed to clear data' };
}

// -- INIT --
export async function initializeDB() {
  if (!isClient) return fbInitializeDB();
  if (isFirebaseConfigured()) {
    const result = await fbInitializeDB();
    if (result) {
      console.log('تم تهيئة قاعدة البيانات Firebase بنجاح');
      return true;
    } else {
      console.error('فشل تهيئة قاعدة البيانات Firebase، سيتم استخدام localStorage بديلاً');
    }
  }
  // تهيئة localStorage إذا لم تكن موجودة بالفعل
  if (!isProd) {
    if (!localStorage.getItem('agents_data')) lsSet('agents_data', DEFAULT_AGENTS);
    if (!localStorage.getItem('promo_codes')) lsSet('promo_codes', DEFAULT_PROMO_CODES);
    if (!localStorage.getItem('bookings_data')) lsSet('bookings_data', DEFAULT_BOOKINGS);
    if (!localStorage.getItem('site_reviews')) lsSet('site_reviews', DEFAULT_REVIEWS);
  }
  return true;
}

// تصدير الدوال المفقودة
export { subscribeToBookings, subscribeToReviews, subscribeToAgents };

// -- SERVICE REVIEWS (verified per-trip reviews via Google Auth) --
export async function getServiceReviews(serviceId) {
  return fbGetServiceReviews(serviceId);
}

export async function addServiceReview(reviewData) {
  return fbAddServiceReview(reviewData);
}

export async function getUserServiceReview(serviceId, userId) {
  return fbGetUserServiceReview(serviceId, userId);
}

// -- BANK ACCOUNTS & CUSTOM GATEWAY --
export async function getBankAccounts() {
  return fbGetBankAccounts();
}

export async function addBankAccount(accountData) {
  return fbAddBankAccount(accountData);
}

export async function updateBankAccount(id, data) {
  return fbUpdateBankAccount(id, data);
}

export async function deleteBankAccount(id) {
  return fbDeleteBankAccount(id);
}

export async function saveBankAccounts(accounts) {
  return fbSaveBankAccounts(accounts);
}

export async function updateBookingReceipt(bookingId, receiptData) {
  return fbUpdateBookingReceipt(bookingId, receiptData);
}

export async function confirmBankPayment(bookingId, adminNote) {
  return fbConfirmBankPayment(bookingId, adminNote);
}

export async function rejectBankPayment(bookingId, reason) {
  return fbRejectBankPayment(bookingId, reason);
}

// -- PARTNERS CRUD --
export async function getPartners() {
  return fbGetPartners();
}

export async function addPartner(partnerData) {
  return fbAddPartner(partnerData);
}

export async function updatePartner(id, partnerData) {
  return fbUpdatePartner(id, partnerData);
}

export async function deletePartner(id) {
  return fbDeletePartner(id);
}
