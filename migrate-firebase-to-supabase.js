/**
 * Firebase to Supabase Data Migration Script
 * 
 * This script migrates all data from Firebase Firestore to Supabase PostgreSQL.
 * 
 * Usage:
 *   node migrate-firebase-to-supabase.js
 * 
 * Prerequisites:
 *   - Install dependencies: npm install firebase @supabase/supabase-js
 *   - Add Supabase credentials to .env.local
 *   - Firebase credentials are already in firebase.js
 */

const { initializeApp } = require('firebase/app');
const { getFirestore, collection, getDocs } = require('firebase/firestore');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

// Firebase Config (from firebase.js)
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyA3Q9bwzj9Xr05ha_gMIMrg-pOTIhSeCTI',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'orluxus.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'orluxus',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'orluxus.firebasestorage.app',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '872645887221',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:872645887221:web:bff0ea7fd48b18f21e31bc',
};

// Supabase Config
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Initialize Supabase
const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Migration functions
async function migrateTrips() {
  console.log('🔄 Migrating Trips...');
  const snapshot = await getDocs(collection(db, 'trips'));
  let count = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const trip = {
      id: doc.id,
      slug: data.slug || '',
      category: data.category || '',
      title: data.title || data.titleEn || '',
      titleEn: data.titleEn || '',
      titleAr: data.titleAr || '',
      description: data.description || '',
      descriptionEn: data.descriptionEn || '',
      descriptionAr: data.descriptionAr || '',
      image: data.image || '',
      images: data.images || [],
      price: data.price || 0,
      childPrice: data.childPrice || 0,
      infantPrice: data.infantPrice || 0,
      economyPrice: data.economyPrice || 0,
      businessPrice: data.businessPrice || 0,
      vipPrice: data.vipPrice || 0,
      duration: data.duration || '',
      location: data.location || '',
      locationUrl: data.locationUrl || '',
      videoUrl: data.videoUrl || '',
      videos: data.videos || [],
      rating: data.rating || 5.0,
      reviews: data.reviews || 1,
      currency: data.currency || 'EUR',
      deleted: data.deleted || false,
      updated_at: data.updatedAt ? new Date(data.updatedAt) : new Date(),
    };

    const { error } = await supabase.from('trips').upsert(trip);
    if (error) console.error(`Error migrating trip ${doc.id}:`, error);
    else count++;
  }
  console.log(`✅ Migrated ${count} trips`);
}

async function migratePackages() {
  console.log('🔄 Migrating Packages...');
  const snapshot = await getDocs(collection(db, 'packages'));
  let count = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const pkg = {
      id: doc.id,
      packageId: data.packageId || data.pkgId || '',
      title: data.title || data.titleEn || '',
      titleEn: data.titleEn || '',
      titleAr: data.titleAr || '',
      description: data.description || '',
      descriptionEn: data.descriptionEn || '',
      descriptionAr: data.descriptionAr || '',
      image: data.image || '',
      images: data.images || [],
      price: data.price || 0,
      childPrice: data.childPrice || 0,
      infantPrice: data.infantPrice || 0,
      duration: data.duration || '',
      location: data.location || '',
      rating: data.rating || 5.0,
      reviews: data.reviews || 1,
      currency: data.currency || 'EUR',
      hotelRating: data.hotelRating || '',
      hotelCity: data.hotelCity || '',
      deleted: data.deleted || false,
      updated_at: data.updatedAt ? new Date(data.updatedAt) : new Date(),
    };

    const { error } = await supabase.from('packages').upsert(pkg);
    if (error) console.error(`Error migrating package ${doc.id}:`, error);
    else count++;
  }
  console.log(`✅ Migrated ${count} packages`);
}

async function migrateBookings() {
  console.log('🔄 Migrating Bookings...');
  const snapshot = await getDocs(collection(db, 'bookings'));
  let count = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const booking = {
      id: doc.id,
      tripId: data.tripId || '',
      packageId: data.packageId || '',
      pkgId: data.pkgId || '',
      itemId: data.itemId || '',
      customerName: data.customerName || '',
      customerEmail: data.customerEmail || '',
      customerPhone: data.customerPhone || '',
      adults: data.adults || 0,
      children: data.children || 0,
      infants: data.infants || 0,
      totalPrice: data.totalPrice || 0,
      originalAmount: data.originalAmount || 0,
      finalAmount: data.finalAmount || 0,
      discountAmount: data.discountAmount || 0,
      promoCode: data.promoCode || '',
      agentId: data.agentId || '',
      agentName: data.agentName || '',
      bookingDate: data.bookingDate || '',
      tourDate: data.tourDate || '',
      status: data.status || 'pending',
      paymentStatus: data.paymentStatus || 'unpaid',
      paymentMethod: data.paymentMethod || '',
      paymentId: data.paymentId || '',
      commissionAmount: data.commissionAmount || 0,
      serviceCommissionAmount: data.serviceCommissionAmount || 0,
      commissionPayoutStatus: data.commissionPayoutStatus || '',
      specialRequests: data.specialRequests || [],
      tier: data.tier || '',
      tierDesc: data.tierDesc || '',
      currency: data.currency || 'EUR',
      notes: data.notes || '',
      updated_at: data.updatedAt ? new Date(data.updatedAt) : new Date(),
    };

    const { error } = await supabase.from('bookings').upsert(booking);
    if (error) console.error(`Error migrating booking ${doc.id}:`, error);
    else count++;
  }
  console.log(`✅ Migrated ${count} bookings`);
}

async function migrateAgents() {
  console.log('🔄 Migrating Agents...');
  const snapshot = await getDocs(collection(db, 'agents'));
  let count = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const agent = {
      id: doc.id,
      name: data.name || '',
      username: data.username || '',
      email: data.email || '',
      password: data.password || '',
      phone: data.phone || '',
      tier: data.tier || 'bronze',
      commission: data.commission || 10,
      sales: data.sales || 0,
      subAgents: data.subAgents || 0,
      parentId: data.parentId || '',
      status: data.status || 'active',
      promoCodes: data.promoCodes || [],
      joinDate: data.joinDate || new Date().toISOString().split('T')[0],
      annualTarget: data.annualTarget || 0,
      updated_at: data.updatedAt ? new Date(data.updatedAt) : new Date(),
    };

    const { error } = await supabase.from('agents').upsert(agent);
    if (error) console.error(`Error migrating agent ${doc.id}:`, error);
    else count++;
  }
  console.log(`✅ Migrated ${count} agents`);
}

async function migratePromoCodes() {
  console.log('🔄 Migrating Promo Codes...');
  const snapshot = await getDocs(collection(db, 'promo_codes'));
  let count = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const promo = {
      id: doc.id,
      code: data.code || '',
      discountType: data.discountType || 'percentage',
      discountValue: data.discountValue || 0,
      maxUses: data.maxUses || null,
      usedCount: data.usedCount || 0,
      expiryDate: data.expiryDate || null,
      agentId: data.agentId || '',
      agentName: data.agentName || '',
      isActive: data.isActive !== false,
      createdAt: data.createdAt || new Date().toISOString().split('T')[0],
      updated_at: data.updatedAt ? new Date(data.updatedAt) : new Date(),
    };

    const { error } = await supabase.from('promo_codes').upsert(promo);
    if (error) console.error(`Error migrating promo code ${doc.id}:`, error);
    else count++;
  }
  console.log(`✅ Migrated ${count} promo codes`);
}

async function migrateReviews() {
  console.log('🔄 Migrating Reviews...');
  const snapshot = await getDocs(collection(db, 'reviews'));
  let count = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const review = {
      id: doc.id,
      name: data.name || '',
      country: data.country || '',
      rating: data.rating || 5,
      text: data.text || '',
      image: data.image || '',
      date: data.date || new Date().toISOString().split('T')[0],
      tripId: data.tripId || '',
      packageId: data.packageId || '',
      updated_at: data.updatedAt ? new Date(data.updatedAt) : new Date(),
    };

    const { error } = await supabase.from('reviews').upsert(review);
    if (error) console.error(`Error migrating review ${doc.id}:`, error);
    else count++;
  }
  console.log(`✅ Migrated ${count} reviews`);
}

async function migrateSettings() {
  console.log('🔄 Migrating Settings...');
  const snapshot = await getDocs(collection(db, 'settings'));

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const settings = {
      id: 'global', // Single settings document
      siteName: data.siteName || 'ORLUXUS',
      whatsapp: data.whatsapp || '+201038820019',
      emergencyPhone: data.emergencyPhone || '+201038820014',
      currency: data.currency || 'EGP',
      paypalEmail: data.paypalEmail || 'info@orluxus.com',
      allowReg: data.allowReg !== false,
      allowPromo: data.allowPromo !== false,
      notifyEmail: data.notifyEmail || false,
      commission: data.commission || 10,
      tierCommissions: data.tierCommissions || {},
      tierCriteria: data.tierCriteria || {},
      vision: data.vision || '',
      visionEn: data.visionEn || '',
      goals: data.goals || '',
      goalsEn: data.goalsEn || '',
      sustainability: data.sustainability || '',
      sustainabilityEn: data.sustainabilityEn || '',
      staff: data.staff || '',
      staffEn: data.staffEn || '',
      legalCompany: data.legalCompany || '',
      legalCompanyEn: data.legalCompanyEn || '',
      legalCancellation: data.legalCancellation || '',
      legalCancellationEn: data.legalCancellationEn || '',
      dataProtection: data.dataProtection || '',
      dataProtectionEn: data.dataProtectionEn || '',
      updated_at: data.updatedAt ? new Date(data.updatedAt) : new Date(),
    };

    const { error } = await supabase.from('settings').upsert(settings);
    if (error) console.error('Error migrating settings:', error);
    else console.log('✅ Migrated settings');
  }
}

async function migrateSocialMedia() {
  console.log('🔄 Migrating Social Media...');
  const snapshot = await getDocs(collection(db, 'social_media'));

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const social = {
      id: 'global',
      email: data.email || 'info@orluxus.com',
      facebook: data.facebook || '',
      instagram: data.instagram || '',
      tiktok: data.tiktok || '',
      whatsapp: data.whatsapp || '+201038820019',
      updated_at: data.updatedAt ? new Date(data.updatedAt) : new Date(),
    };

    const { error } = await supabase.from('social_media').upsert(social);
    if (error) console.error('Error migrating social media:', error);
    else console.log('✅ Migrated social media');
  }
}

async function migrateBankAccounts() {
  console.log('🔄 Migrating Bank Accounts...');
  const snapshot = await getDocs(collection(db, 'bank_accounts'));
  let count = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const account = {
      id: doc.id,
      bankName: data.bankName || '',
      accountNumber: data.accountNumber || '',
      iban: data.iban || '',
      accountHolder: data.accountHolder || '',
      currency: data.currency || 'EGP',
      isActive: data.isActive !== false,
      updated_at: data.updatedAt ? new Date(data.updatedAt) : new Date(),
    };

    const { error } = await supabase.from('bank_accounts').upsert(account);
    if (error) console.error(`Error migrating bank account ${doc.id}:`, error);
    else count++;
  }
  console.log(`✅ Migrated ${count} bank accounts`);
}

async function migratePartners() {
  console.log('🔄 Migrating Partners...');
  const snapshot = await getDocs(collection(db, 'partners'));
  let count = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const partner = {
      id: doc.id,
      name: data.name || '',
      nameEn: data.nameEn || '',
      nameAr: data.nameAr || '',
      description: data.description || '',
      descriptionEn: data.descriptionEn || '',
      descriptionAr: data.descriptionAr || '',
      image: data.image || '',
      logo: data.logo || '',
      website: data.website || '',
      category: data.category || '',
      location: data.location || '',
      rating: data.rating || 5.0,
      isActive: data.isActive !== false,
      updated_at: data.updatedAt ? new Date(data.updatedAt) : new Date(),
    };

    const { error } = await supabase.from('partners').upsert(partner);
    if (error) console.error(`Error migrating partner ${doc.id}:`, error);
    else count++;
  }
  console.log(`✅ Migrated ${count} partners`);
}

async function migrateServiceReviews() {
  console.log('🔄 Migrating Service Reviews...');
  const snapshot = await getDocs(collection(db, 'serviceReviews'));
  let count = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const review = {
      id: doc.id,
      tripId: data.tripId || '',
      packageId: data.packageId || '',
      userName: data.userName || '',
      userEmail: data.userEmail || '',
      rating: data.rating || 5,
      comment: data.comment || '',
      created_at: data.createdAt ? new Date(data.createdAt) : new Date(),
    };

    const { error } = await supabase.from('service_reviews').upsert(review);
    if (error) console.error(`Error migrating service review ${doc.id}:`, error);
    else count++;
  }
  console.log(`✅ Migrated ${count} service reviews`);
}

// Main migration function
async function migrateAll() {
  console.log('🚀 Starting Firebase to Supabase migration...\n');

  try {
    await migrateTrips();
    await migratePackages();
    await migrateBookings();
    await migrateAgents();
    await migratePromoCodes();
    await migrateReviews();
    await migrateServiceReviews();
    await migrateSettings();
    await migrateSocialMedia();
    await migrateBankAccounts();
    await migratePartners();

    console.log('\n✅ Migration completed successfully!');
  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  }
}

// Run migration
migrateAll();
