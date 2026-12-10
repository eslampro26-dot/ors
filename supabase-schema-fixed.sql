-- ==========================================
-- ORLUXUS Database Schema (Fixed)
-- ==========================================

-- Drop existing tables first (clean slate)
DROP TABLE IF EXISTS trips CASCADE;
DROP TABLE IF EXISTS packages CASCADE;
DROP TABLE IF EXISTS bookings CASCADE;
DROP TABLE IF EXISTS agents CASCADE;
DROP TABLE IF EXISTS promo_codes CASCADE;
DROP TABLE IF EXISTS reviews CASCADE;
DROP TABLE IF EXISTS service_reviews CASCADE;
DROP TABLE IF EXISTS settings CASCADE;
DROP TABLE IF EXISTS social_media CASCADE;
DROP TABLE IF EXISTS bank_accounts CASCADE;
DROP TABLE IF EXISTS partners CASCADE;

-- 1. Trips Table
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT,
  "titleEn" TEXT,
  "titleAr" TEXT,
  description TEXT,
  "descriptionEn" TEXT,
  "descriptionAr" TEXT,
  image TEXT,
  images TEXT[],
  price DECIMAL(10,2),
  "childPrice" DECIMAL(10,2),
  "infantPrice" DECIMAL(10,2),
  "economyPrice" DECIMAL(10,2),
  "businessPrice" DECIMAL(10,2),
  "vipPrice" DECIMAL(10,2),
  duration TEXT,
  location TEXT,
  "locationUrl" TEXT,
  "videoUrl" TEXT,
  videos TEXT[],
  rating DECIMAL(3,2),
  reviews INTEGER,
  currency TEXT DEFAULT 'EUR',
  deleted BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Packages Table
CREATE TABLE IF NOT EXISTS packages (
  id TEXT PRIMARY KEY,
  "packageId" TEXT NOT NULL,
  title TEXT,
  "titleEn" TEXT,
  "titleAr" TEXT,
  description TEXT,
  "descriptionEn" TEXT,
  "descriptionAr" TEXT,
  image TEXT,
  images TEXT[],
  price DECIMAL(10,2),
  "childPrice" DECIMAL(10,2),
  "infantPrice" DECIMAL(10,2),
  duration TEXT,
  location TEXT,
  rating DECIMAL(3,2),
  reviews INTEGER,
  currency TEXT DEFAULT 'EUR',
  "hotelRating" TEXT,
  "hotelCity" TEXT,
  deleted BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Bookings Table
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  "tripId" TEXT,
  "packageId" TEXT,
  "pkgId" TEXT,
  "itemId" TEXT,
  "customerName" TEXT,
  "customerEmail" TEXT,
  "customerPhone" TEXT,
  adults INTEGER,
  children INTEGER,
  infants INTEGER,
  "totalPrice" DECIMAL(10,2),
  "originalAmount" DECIMAL(10,2),
  "finalAmount" DECIMAL(10,2),
  "discountAmount" DECIMAL(10,2),
  "promoCode" TEXT,
  "agentId" TEXT,
  "agentName" TEXT,
  "bookingDate" TEXT,
  "tourDate" TEXT,
  status TEXT DEFAULT 'pending',
  "paymentStatus" TEXT DEFAULT 'unpaid',
  "paymentMethod" TEXT,
  "paymentId" TEXT,
  "commissionAmount" DECIMAL(10,2),
  "serviceCommissionAmount" DECIMAL(10,2),
  "commissionPayoutStatus" TEXT,
  "specialRequests" TEXT[],
  tier TEXT,
  "tierDesc" TEXT,
  currency TEXT DEFAULT 'EUR',
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Agents Table
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT UNIQUE,
  email TEXT,
  password TEXT,
  phone TEXT,
  tier TEXT DEFAULT 'bronze',
  commission DECIMAL(5,2) DEFAULT 10.00,
  sales DECIMAL(10,2) DEFAULT 0,
  "subAgents" INTEGER DEFAULT 0,
  "parentId" TEXT,
  status TEXT DEFAULT 'active',
  "promoCodes" TEXT[],
  "joinDate" DATE,
  "annualTarget" DECIMAL(10,2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Promo Codes Table
CREATE TABLE IF NOT EXISTS promo_codes (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  "discountType" TEXT,
  "discountValue" DECIMAL(10,2),
  "maxUses" INTEGER,
  "usedCount" INTEGER DEFAULT 0,
  "expiryDate" DATE,
  "agentId" TEXT,
  "agentName" TEXT,
  "isActive" BOOLEAN DEFAULT true,
  "createdAt" DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6. Reviews Table
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  name TEXT,
  country TEXT,
  rating INTEGER,
  text TEXT,
  image TEXT,
  date DATE DEFAULT CURRENT_DATE,
  "tripId" TEXT,
  "packageId" TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 7. Service Reviews Table
CREATE TABLE IF NOT EXISTS service_reviews (
  id TEXT PRIMARY KEY,
  "tripId" TEXT,
  "packageId" TEXT,
  "userName" TEXT,
  "userEmail" TEXT,
  rating INTEGER,
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 8. Settings Table
CREATE TABLE IF NOT EXISTS settings (
  id TEXT PRIMARY KEY DEFAULT 'global',
  "siteName" TEXT DEFAULT 'ORLUXUS',
  whatsapp TEXT DEFAULT '+201038820019',
  "emergencyPhone" TEXT DEFAULT '+201038820014',
  currency TEXT DEFAULT 'EGP',
  "paypalEmail" TEXT DEFAULT 'info@orluxus.com',
  "allowReg" BOOLEAN DEFAULT true,
  "allowPromo" BOOLEAN DEFAULT true,
  "notifyEmail" BOOLEAN DEFAULT false,
  commission DECIMAL(5,2) DEFAULT 10.00,
  "tierCommissions" JSONB,
  "tierCriteria" JSONB,
  vision TEXT,
  "visionEn" TEXT,
  goals TEXT,
  "goalsEn" TEXT,
  sustainability TEXT,
  "sustainabilityEn" TEXT,
  staff TEXT,
  "staffEn" TEXT,
  "legalCompany" TEXT,
  "legalCompanyEn" TEXT,
  "legalCancellation" TEXT,
  "legalCancellationEn" TEXT,
  "dataProtection" TEXT,
  "dataProtectionEn" TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 9. Social Media Table
CREATE TABLE IF NOT EXISTS social_media (
  id TEXT PRIMARY KEY DEFAULT 'global',
  email TEXT DEFAULT 'info@orluxus.com',
  facebook TEXT,
  instagram TEXT,
  tiktok TEXT,
  whatsapp TEXT DEFAULT '+201038820019',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 10. Bank Accounts Table
CREATE TABLE IF NOT EXISTS bank_accounts (
  id TEXT PRIMARY KEY,
  "bankName" TEXT,
  "accountNumber" TEXT,
  iban TEXT,
  "accountHolder" TEXT,
  currency TEXT DEFAULT 'EGP',
  "isActive" BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 11. Partners Table
CREATE TABLE IF NOT EXISTS partners (
  id TEXT PRIMARY KEY,
  name TEXT,
  "nameEn" TEXT,
  "nameAr" TEXT,
  description TEXT,
  "descriptionEn" TEXT,
  "descriptionAr" TEXT,
  image TEXT,
  logo TEXT,
  website TEXT,
  category TEXT,
  location TEXT,
  rating DECIMAL(3,2),
  "isActive" BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ==========================================
-- INDEXES for performance
-- ==========================================
CREATE INDEX IF NOT EXISTS idx_trips_slug_category ON trips(slug, category);
CREATE INDEX IF NOT EXISTS idx_bookings_agent ON bookings("agentId");
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_agents_username ON agents(username);
CREATE INDEX IF NOT EXISTS idx_promo_codes_code ON promo_codes(code);
CREATE INDEX IF NOT EXISTS idx_reviews_trip ON reviews("tripId");

-- ==========================================
-- ROW LEVEL SECURITY (RLS)
-- ==========================================

-- Enable RLS on all tables
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE promo_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE partners ENABLE ROW LEVEL SECURITY;

-- Public read access
CREATE POLICY "Public read trips" ON trips FOR SELECT USING (true);
CREATE POLICY "Public read packages" ON packages FOR SELECT USING (true);
CREATE POLICY "Public read reviews" ON reviews FOR SELECT USING (true);
CREATE POLICY "Public read service_reviews" ON service_reviews FOR SELECT USING (true);
CREATE POLICY "Public read settings" ON settings FOR SELECT USING (true);
CREATE POLICY "Public read social_media" ON social_media FOR SELECT USING (true);
CREATE POLICY "Public read partners" ON partners FOR SELECT USING (true);

-- Admin write access (use service role key in API routes)
