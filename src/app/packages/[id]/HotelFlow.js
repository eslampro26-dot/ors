'use client';
import { useState, useEffect } from 'react';
import RichText from '@/components/RichText';
import { looksLikeHtml } from '@/lib/richText';
import { reportFetchOutcome } from '@/lib/dataStatus';
import { internalPackages, getLocalizedPackage, getLocalizedCity, getTripTiers, translateDuration, cities } from '@/lib/data';
import Link from 'next/link';
import Navbar from '@/components/navigation/Navbar';
import { notFound } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';

import TranslatedText from '@/components/TranslatedText';
import DualPrice from '@/components/DualPrice';
import { useCurrency } from '@/context/CurrencyContext';
import { buildGoogleMapsEmbedUrl } from '@/lib/googleMaps';
import { priceStay } from '@/lib/hotelPricing';

const packageBackgrounds = {
  'relaxation': '/egypt_bg.webp',
  'cultural': '/tourism_bg_1781458159506.png',
  'relaxation-cultural': '/egypt_bg.webp',
  'nile-cruise': '/tourism_bg_1781458159506.png',
  'beach': '/egypt_bg.webp',
  'entertainment-pkg': '/tourism_bg_1781458159506.png'
};

// The hotel search and stay-selection flow that the package pages carried before
// commit 49ddf51 replaced them with trip lists. It is kept as its own component
// and rendered for the Hotels category only, so every other category keeps the
// trip list. Checkout is untouched: it still links to /checkout with the same
// tripId, tier, nights, checkIn, checkOut and occupancy parameters.
export default function HotelFlow({ id }) {
  // Prices print in the currency the guest picked, at the admin's rates.
  const { format } = useCurrency();
  const { locale, t, isReady } = useLanguage();
  const pkg = internalPackages.find(p => p.id === id);

  if (!pkg) {
    notFound();
  }

  const isHotelMode = id === 'relaxation';
  const isRtl = locale === 'ar';

  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  
  // Track selected tier per package item
  const [selectedTiers, setSelectedTiers] = useState({});
  const [modalConfig, setModalConfig] = useState({ isOpen: false, title: '', richDesc: '', images: [] });

  // Hotel Search & Booking Filters (Booking.com style)
  const [selectedCity, setSelectedCity] = useState('all');
  const [checkInDate, setCheckInDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [checkOutDate, setCheckOutDate] = useState(() => {
    const nextDay = new Date();
    nextDay.setDate(nextDay.getDate() + 2);
    return nextDay.toISOString().split('T')[0];
  });
  const [occupancy, setOccupancy] = useState('double'); // 'single' | 'double'
  const [selectedRoomPerHotel, setSelectedRoomPerHotel] = useState({});

  useEffect(() => {
    const cacheKey = `orluxus_pkg_${id}`;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setItems(parsed);
          const cachedTiers = {};
          const cachedRooms = {};
          parsed.forEach(item => {
            cachedTiers[item.id] = 'economy';
            if (item.hotelRooms && item.hotelRooms.length > 0) {
              cachedRooms[item.id] = item.hotelRooms[0].id || 'standard';
            }
          });
          setSelectedTiers(cachedTiers);
          setSelectedRoomPerHotel(cachedRooms);
          setIsLoading(false);
        }
      }
    } catch {}

    const loadPackages = async () => {
      try {
        const res = await fetch(`/api/packages?pkgId=${encodeURIComponent(id)}`);
        reportFetchOutcome('packages', res);
        if (res.status === 404) {
          // No items published for this package yet — a valid empty state, not an error
          setItems([]);
          setSelectedTiers({});
          setSelectedRoomPerHotel({});
          return;
        }
        if (!res.ok) {
          console.error('Error loading package items: HTTP', res.status);
          setLoadError('Failed to load package items. Please try again later.');
          return;
        }
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data?.data || []);
        setItems(list);
        try { sessionStorage.setItem(cacheKey, JSON.stringify(list)); } catch {}

        const initialTiers = {};
        const initialRooms = {};
        list.forEach(item => {
          initialTiers[item.id] = 'economy';
          if (item.hotelRooms && item.hotelRooms.length > 0) {
            initialRooms[item.id] = item.hotelRooms[0].id || 'standard';
          }
        });
        setSelectedTiers(initialTiers);
        setSelectedRoomPerHotel(initialRooms);
      } catch (err) {
        console.error('Error loading package items:', err);
        setLoadError('Failed to load package items. Please check your connection and try again.');
      } finally {
        setIsLoading(false);
      }
    };
    loadPackages();
  }, [id]);

  const handleTierSelect = (itemId, tierId) => {
    setSelectedTiers(prev => ({
      ...prev,
      [itemId]: tierId
    }));
  };

  // A stay has to end after it starts. Without this the night count silently
  // clamps to one and the card quotes a night the guest did not ask for.
  const dateError = (() => {
    if (!checkInDate || !checkOutDate) return 'both';
    const cin = new Date(checkInDate);
    const cout = new Date(checkOutDate);
    if (!(cout.getTime() > cin.getTime())) return 'order';
    return null;
  })();
  const dateErrorText = dateError === 'both'
    ? (isRtl ? 'اختر تاريخ الوصول والمغادرة.' : 'Select both a check-in and a check-out date.')
    : (isRtl ? 'تاريخ المغادرة يجب أن يكون بعد تاريخ الوصول.' : 'Check-out must be after check-in.');

  // Calculate nights between check-in and check-out
  const nightsCount = (() => {
    try {
      const cin = new Date(checkInDate);
      const cout = new Date(checkOutDate);
      const diffTime = cout.getTime() - cin.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays > 0 ? diffDays : 1;
    } catch (e) {
      return 1;
    }
  })();

  const locPkg = getLocalizedPackage(pkg, locale);

  if (!isReady) {
    return (
      <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div>Loading Package...</div>
      </main>
    );
  }

  // Filter items by city if in hotel mode
  const filteredItems = items.filter(item => {
    if (!isHotelMode || selectedCity === 'all') return true;
    return item.hotelCity === selectedCity || (item.slug && item.slug === selectedCity);
  });

  return (
    <main style={{ minHeight: '100vh', paddingBottom: '4rem', background: 'transparent' }}>
      <Navbar />
      
      {/* Package Hero */}
      <div style={{
        minHeight: isHotelMode ? '55vh' : '70vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 'var(--nav-height)',
        paddingBottom: '2rem',
        textAlign: 'center',
        backgroundImage: `linear-gradient(rgba(10, 14, 23, 0.65), rgba(10, 14, 23, 0.75)), url(${packageBackgrounds[pkg.id] || '/egypt_bg.webp'})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
        borderBottom: '1px solid var(--border-subtle)'
      }}>
        <div className="container animate-fade-in-up">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(201, 162, 39, 0.2)', border: '1px solid rgba(201, 162, 39, 0.4)', padding: '4px 14px', borderRadius: '20px', marginBottom: '12px' }}>
            <span>{pkg.icon}</span>
            <span style={{ color: 'var(--gold-400)', fontSize: '0.88rem', fontWeight: '700' }}>
              {isHotelMode ? (isRtl ? 'حجز الفنادق الفاخرة المعتمدة' : 'Verified Luxury Hotels & Resorts') : locPkg.name}
            </span>
          </div>
          <h1 className="section-title" style={{ fontSize: '3rem', color: '#fff', textShadow: '0 4px 12px rgba(0,0,0,0.6)', margin: '0 0 10px 0' }}>
            {locPkg.name}
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.85)', maxWidth: '650px', margin: '0 auto', fontSize: '1.05rem', lineHeight: 1.6 }}>
            {locPkg.description}
          </p>
        </div>
      </div>

      {/* Hotel Interactive Search & Filter Bar (Booking.com style) — hidden when the package has no items to search */}
      {isHotelMode && !loadError && (isLoading || items.length > 0) && (
        <div className="container" style={{ marginTop: '-40px', position: 'relative', zIndex: 30 }}>
          <div className="glass-card" style={{
            padding: '1.25rem 1.5rem',
            borderRadius: '16px',
            border: '1.5px solid rgba(201, 162, 39, 0.45)',
            boxShadow: '0 12px 35px rgba(0,0,0,0.5)',
            background: 'rgba(10, 14, 26, 0.95)',
            backdropFilter: 'blur(16px)',
            direction: isRtl ? 'rtl' : 'ltr'
          }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', alignItems: 'end' }}>
              
              {/* 1. Destination City */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--gold-400)', fontWeight: '700', marginBottom: '6px' }}>
                  📍 {isRtl ? 'المدينة المستهدفة' : 'Destination City'}
                </label>
                <select
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-medium)',
                    background: 'rgba(255, 255, 255, 0.05)',
                    color: '#fff',
                    fontSize: '0.9rem',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="all" style={{ background: '#0a0e1a' }}>{isRtl ? '🌟 جميع المدن والمنتجعات' : '🌟 All Cities & Resorts'}</option>
                  {cities.map(c => (
                    <option key={c.id} value={c.id} style={{ background: '#0a0e1a' }}>
                      {getLocalizedCity(c, locale).name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Check-in Date */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--gold-400)', fontWeight: '700', marginBottom: '6px' }}>
                  📅 {isRtl ? 'تاريخ الوصول' : 'Check-in'}
                </label>
                <input
                  type="date"
                  value={checkInDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setCheckInDate(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-medium)',
                    background: 'rgba(255, 255, 255, 0.05)',
                    color: '#fff',
                    fontSize: '0.9rem',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                />
              </div>

              {/* 3. Check-out Date */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--gold-400)', fontWeight: '700', marginBottom: '6px' }}>
                  📅 {isRtl ? 'تاريخ المغادرة' : 'Check-out'}
                </label>
                <input
                  type="date"
                  value={checkOutDate}
                  min={checkInDate}
                  onChange={(e) => setCheckOutDate(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-medium)',
                    background: 'rgba(255, 255, 255, 0.05)',
                    color: '#fff',
                    fontSize: '0.9rem',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                />
              </div>

              {/* 4. Occupancy (Single vs Double) */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--gold-400)', fontWeight: '700', marginBottom: '6px' }}>
                  👥 {isRtl ? 'الإشغال' : 'Occupancy'}
                </label>
                <select
                  value={occupancy}
                  onChange={(e) => setOccupancy(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-medium)',
                    background: 'rgba(255, 255, 255, 0.05)',
                    color: '#fff',
                    fontSize: '0.9rem',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="single" style={{ background: '#0a0e1a' }}>👤 {isRtl ? 'فرد واحد (Single)' : '1 Adult (Single)'}</option>
                  <option value="double" style={{ background: '#0a0e1a' }}>👥 {isRtl ? 'فردين (Double)' : '2 Adults (Double)'}</option>
                  <option value="triple" style={{ background: '#0a0e1a' }}>👨‍👩‍👦 {isRtl ? 'ثلاثة أفراد (Triple)' : '3 Adults (Triple)'}</option>
                </select>
              </div>

              {/* Summary of nights */}
              <div style={{
                background: 'rgba(201, 162, 39, 0.12)',
                border: '1px solid rgba(201, 162, 39, 0.3)',
                borderRadius: '8px',
                padding: '9px 12px',
                textAlign: 'center'
              }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'block' }}>
                  {isRtl ? 'مدة الإقامة' : 'Stay Duration'}
                </span>
                <span style={{ fontSize: '0.95rem', color: 'var(--gold-400)', fontWeight: '800' }}>
                  🌙 {nightsCount} {isRtl ? (nightsCount === 1 ? 'ليلة' : nightsCount === 2 ? 'ليلتان' : 'ليالٍ') : (nightsCount === 1 ? 'Night' : 'Nights')}
                </span>
              </div>

              {/* Search / Confirm Search Button */}
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('available-hotels-section');
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="btn btn-primary"
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  borderRadius: '10px',
                  fontSize: '0.95rem',
                  fontWeight: '800',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 6px 18px rgba(201, 162, 39, 0.35)',
                  cursor: 'pointer'
                }}
              >
                🔍 {isRtl ? 'تأكيد البحث' : 'Search Hotels'}
              </button>

            </div>
          </div>
        </div>
      )}

      {/* Hotel Cards & Listings Grid */}
      <div id="available-hotels-section" className="container" style={{ marginTop: isHotelMode ? '2.5rem' : '3rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexDirection: isRtl ? 'row' : 'row-reverse' }}>
          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.9rem' }}>
            {filteredItems.length} {isHotelMode ? (isRtl ? 'فندق معروض' : 'hotels shown') : t('common.availableOffers')}
          </span>
          <h2 style={{ fontSize: 'var(--font-size-xl)', fontWeight: '800', margin: 0 }}>
            {isHotelMode ? (isRtl ? '🏨 الفنادق والمنتجعات المتاحة' : '🏨 Available Luxury Hotels') : t('common.availableOffers')}
          </h2>
        </div>

        {loadError ? (
          <div className="glass-card" style={{ padding: '3rem', textAlign: 'center', borderRadius: '16px', border: '1px solid rgba(239,68,68,0.3)' }}>
            <span style={{ fontSize: '3rem' }}>⚠️</span>
            <h3 style={{ color: 'var(--text-primary)', marginTop: '1rem' }}>{loadError}</h3>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn btn-primary"
              style={{ marginTop: '1rem', padding: '10px 24px', borderRadius: '10px', cursor: 'pointer' }}
            >
              {isRtl ? 'إعادة المحاولة' : 'Retry'}
            </button>
          </div>
        ) : isLoading && filteredItems.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            {[1, 2].map(n => (
              <div key={n} className="glass-card" style={{ padding: '1.5rem', borderRadius: '16px', minHeight: '260px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '1.5rem' }}>
                <div style={{ height: '220px', borderRadius: '12px', background: 'rgba(15,41,66,0.08)' }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                  <div style={{ height: '24px', width: '60%', borderRadius: '6px', background: 'rgba(15,41,66,0.08)' }} />
                  <div style={{ height: '16px', width: '85%', borderRadius: '6px', background: 'rgba(15,41,66,0.06)' }} />
                  <div style={{ height: '64px', width: '100%', borderRadius: '10px', background: 'rgba(201,162,39,0.12)' }} />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length > 0 ? (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '2rem'
          }}>
            {filteredItems.map((item, idx) => {
              const currentTierId = selectedTiers[item.id] || 'economy';
              const tiers = getTripTiers(item);
              const activeTier = tiers.find(t => t.id === currentTierId) || tiers[0];
              
              // Hotel rooms configuration
              const hasCustomRooms = item.hotelRooms && Array.isArray(item.hotelRooms) && item.hotelRooms.length > 0;
              const roomsList = hasCustomRooms ? item.hotelRooms : [
                { id: 'standard', nameAr: 'غرفة قياسية (Standard Room)', nameEn: 'Standard Room', priceSingle: activeTier.price, priceDouble: activeTier.price * 1.35, descriptionAr: 'إفطار مجاني وواي فاي فائق السرعة', descriptionEn: 'Breakfast & Free Wi-Fi' }
              ];
              const selectedRoomId = selectedRoomPerHotel[item.id] || roomsList[0].id;
              const activeRoom = roomsList.find(r => r.id === selectedRoomId) || roomsList[0];

              // The stay is priced by lib/hotelPricing, the same engine the quote,
              // the hotel page and the checkout run: each night takes its own
              // pricing period, offers apply to the nights they cover, and a
              // stop-sale night blocks the booking. No arithmetic of its own.
              const quoteForRoom = (room) => priceStay({
                record: item,
                roomId: room?.id,
                checkIn: checkInDate,
                checkOut: checkOutDate,
                occupancy,
              });
              const stayQuote = quoteForRoom(activeRoom);
              const blocked = stayQuote.reason === 'stop_sale';
              const hasRate = stayQuote.ok || (blocked && stayQuote.originalTotal > 0);

              // The stay subtotal after the hotel's offers, then the tax the
              // checkout adds, so the card states the amount the guest will pay.
              const totalPriceForStay = stayQuote.finalTotal;
              const hotelTaxAmount = totalPriceForStay > 0 ? Math.round(totalPriceForStay * 14) / 100 : 0;
              const totalWithTax = Number((totalPriceForStay + hotelTaxAmount).toFixed(2));
              const discountPercent = stayQuote.originalTotal > 0
                ? Math.round((stayQuote.discountTotal / stayQuote.originalTotal) * 100)
                : 0;

              return (
                <div key={item.id} className="glass-card stagger-children" style={{ 
                  padding: '1.5rem', 
                  borderRadius: '16px',
                  overflow: 'hidden', 
                  animationDelay: `${idx * 0.1}s`,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
                  gap: '1.5rem',
                  border: '1.5px solid rgba(201, 162, 39, 0.3)',
                  boxShadow: '0 8px 30px rgba(0,0,0,0.4)',
                  direction: isRtl ? 'rtl' : 'ltr',
                  textAlign: isRtl ? 'right' : 'left'
                }}>
                  {/* Left Column: Image Gallery & Rating */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ position: 'relative', width: '100%', height: '240px', borderRadius: '12px', overflow: 'hidden' }}>
                      <img
                        src={item.image || (item.images && item.images[0]) || '/egypt_bg.webp'}
                        alt={item.titleEn || item.titleAr || 'Hotel'}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                      {discountPercent > 0 && (
                        <div style={{
                          position: 'absolute',
                          top: '12px',
                          right: isRtl ? '12px' : 'auto',
                          left: isRtl ? 'auto' : '12px',
                          background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                          color: '#fff',
                          fontWeight: '800',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '0.8rem',
                          boxShadow: '0 4px 12px rgba(220, 38, 38, 0.4)'
                        }}>
                          🔥 {discountPercent}% {isRtl ? 'خصم خاص' : 'OFF'}
                        </div>
                      )}
                      <div style={{
                        position: 'absolute',
                        bottom: '12px',
                        left: isRtl ? 'auto' : '12px',
                        right: isRtl ? '12px' : 'auto',
                        background: 'rgba(10, 14, 26, 0.85)',
                        backdropFilter: 'blur(8px)',
                        color: 'var(--gold-400)',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.8rem',
                        fontWeight: '700'
                      }}>
                        ⭐ {item.hotelRating ? `${item.hotelRating} ${isRtl ? 'نجوم' : 'Stars'}` : '5 Stars Luxury'}
                      </div>
                    </div>

                    {/* Additional small thumbnails */}
                    {item.images && item.images.length > 1 && (
                      <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
                        {item.images.slice(0, 4).map((img, imIdx) => (
                          <img
                            key={imIdx}
                            src={img}
                            alt=""
                            style={{ width: '70px', height: '50px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-subtle)', flexShrink: 0 }}
                          />
                        ))}
                      </div>
                    )}

                    {/* Embedded Location Map (In-site only, no external links) */}
                    {item.locationUrl && buildGoogleMapsEmbedUrl(item.locationUrl, item.hotelAddress || item.titleEn || item.titleAr) && (
                      <div style={{ marginTop: '4px' }}>
                        <div style={{ fontSize: '0.82rem', color: 'var(--gold-400)', fontWeight: '700', marginBottom: '6px' }}>
                          📍 {isRtl ? 'موقع الفندق على الخريطة' : 'Hotel Location Map'}
                        </div>
                        <div style={{ borderRadius: '10px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(0,0,0,0.25)' }}>
                          <iframe
                            src={buildGoogleMapsEmbedUrl(item.locationUrl, item.hotelAddress || item.titleEn || item.titleAr)}
                            title={item.titleEn || item.titleAr || 'Hotel Location'}
                            style={{ width: '100%', height: '160px', border: 0, display: 'block' }}
                            loading="lazy"
                            referrerPolicy="no-referrer-when-downgrade"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Middle Column: Details & 5 Room Categories */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', flex: 1.5 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <h3 style={{ fontSize: '1.4rem', color: 'var(--text-primary)', fontWeight: '800', margin: 0 }}>
                          <TranslatedText text={item.titleEn || item.titleAr} />
                        </h3>
                        {isRtl && item.titleAr && item.titleAr !== item.titleEn && (
                          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                            ({item.titleAr})
                          </span>
                        )}
                      </div>
                      {item.hotelAddress && (
                        <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                          📍 {item.hotelAddress}
                        </p>
                      )}
                    </div>

                    {/* Description */}
                    <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                      <TranslatedText text={item.description || item.tripDescription || ''} />
                    </p>

                    {/* 5 Room Categories Selector (Booking.com style) */}
                    <div>
                      <h4 style={{ fontSize: '0.92rem', color: 'var(--gold-400)', fontWeight: '800', margin: '0 0 8px 0' }}>
                        🛏️ {isRtl ? 'اختر تصنيف الغرفة المتاحة:' : 'Select Available Room Category:'}
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {roomsList.map(room => {
                          const isRoomSelected = room.id === selectedRoomId;
                          // Each room is priced for the same dates through the same
                          // engine, so the row, the summary and the checkout agree.
                          const roomQuote = quoteForRoom(room);
                          const roomNights = roomQuote.nightCount || nightsCount || 1;
                          const roomPrice = roomQuote.originalTotal > 0
                            ? Math.round((roomQuote.originalTotal / roomNights) * 100) / 100
                            : 0;
                          const discountedRoomPrice = roomQuote.finalTotal > 0
                            ? Math.round((roomQuote.finalTotal / roomNights) * 100) / 100
                            : 0;
                          const roomBlocked = roomQuote.reason === 'stop_sale';

                          return (
                            <div
                              key={room.id}
                              onClick={() => setSelectedRoomPerHotel(prev => ({ ...prev, [item.id]: room.id }))}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '10px 12px',
                                borderRadius: '10px',
                                border: isRoomSelected ? '1.5px solid var(--gold-500)' : '1px solid rgba(255, 255, 255, 0.08)',
                                background: isRoomSelected ? 'rgba(201, 162, 39, 0.15)' : 'rgba(255, 255, 255, 0.02)',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease',
                                gap: '10px'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                                {room.image && (
                                  <img
                                    src={room.image}
                                    alt={isRtl ? room.nameAr : room.nameEn}
                                    style={{ width: '64px', height: '48px', objectFit: 'cover', borderRadius: '8px', flexShrink: 0, border: '1px solid rgba(255,255,255,0.12)' }}
                                  />
                                )}
                                <div style={{ flex: 1 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <input
                                      type="radio"
                                      name={`room_${item.id}`}
                                      checked={isRoomSelected}
                                      onChange={() => {}}
                                      style={{ accentColor: 'var(--gold-500)', cursor: 'pointer' }}
                                    />
                                    <strong style={{ fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                                      {isRtl ? room.nameAr : room.nameEn}
                                    </strong>
                                  </div>
                                  <span style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '2px', paddingInlineStart: '20px' }}>
                                    {isRtl ? room.descriptionAr : room.descriptionEn}
                                  </span>
                                </div>
                              </div>

                              <div style={{ textAlign: isRtl ? 'left' : 'right', flexShrink: 0 }}>
                                {roomBlocked ? (
                                  <div style={{ fontSize: '0.78rem', color: '#f87171', fontWeight: 700 }}>
                                    {isRtl ? 'غير متاح في هذه التواريخ' : 'Not on sale for these dates'}
                                  </div>
                                ) : discountedRoomPrice > 0 ? (
                                  <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--gold-400)' }}>
                                    {format(discountedRoomPrice)}
                                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 'normal' }}>
                                      {' '}/ {isRtl ? 'ليلة' : 'night'}
                                    </span>
                                  </div>
                                ) : (
                                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                    {isRtl ? 'لا يوجد سعر' : 'No rate'}
                                  </div>
                                )}
                                {discountPercent > 0 && (
                                  <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', textDecoration: 'line-through' }}>
                                    {format(roomPrice)}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Hotel Cancellation Policy Notice */}
                    {item.hotelCancellationPolicy && (
                      <div style={{
                        background: 'rgba(255, 255, 255, 0.03)',
                        border: '1px dashed rgba(201, 162, 39, 0.3)',
                        borderRadius: '8px',
                        padding: '8px 12px',
                        fontSize: '0.78rem',
                        color: 'var(--text-secondary)',
                        lineHeight: 1.45
                      }}>
                        <strong style={{ color: 'var(--gold-400)', display: 'block', marginBottom: '2px' }}>
                          📜 {isRtl ? 'سياسة الإلغاء الخاصة بهذا الفندق:' : 'Cancellation Policy for this hotel:'}
                        </strong>
                        {item.hotelCancellationPolicy}
                      </div>
                    )}
                  </div>

                  {/* Right Column: Pricing Summary & Book Now */}
                  <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    padding: '1.25rem',
                    background: 'rgba(255, 255, 255, 0.03)',
                    borderRadius: '12px',
                    border: '1px solid rgba(255, 255, 255, 0.06)'
                  }}>
                    {hasRate && !dateError && !blocked ? (
                    <div>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', display: 'block' }}>
                        {isRtl ? 'إجمالي الإقامة لـ' : 'Stay subtotal for'} {nightsCount} {isRtl ? (nightsCount === 1 ? 'ليلة' : 'ليالٍ') : (nightsCount === 1 ? 'night' : 'nights')} ({occupancy === 'single' ? (isRtl ? 'فرد' : '1 guest') : occupancy === 'triple' ? (isRtl ? '3 أفراد' : '3 guests') : (isRtl ? 'فردين' : '2 guests')}):
                      </span>
                      <div style={{ margin: '6px 0 6px 0' }}>
                        <span style={{ fontFamily: 'var(--font-title)', fontSize: '1.6rem', fontWeight: 800, color: 'var(--gold-500)' }}>
                          {format(totalPriceForStay)}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span>🏨 {isRtl ? 'ضريبة الفندق (14%)' : 'Hotel VAT / Tax (14%)'}</span>
                        <span style={{ fontWeight: 700 }}>+{format(hotelTaxAmount)}</span>
                      </span>
                      <div style={{ margin: '8px 0 10px 0', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', display: 'block' }}>
                          {isRtl ? 'الإجمالي المستحق' : 'Total to pay'}
                        </span>
                        <span style={{ fontFamily: 'var(--font-title)', fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {format(totalWithTax)}
                        </span>
                      </div>
                    </div>
                    ) : (
                    <div>
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'block' }}>
                        {dateError
                          ? dateErrorText
                          : blocked
                            ? (isRtl
                              ? `التواريخ غير متاحة للحجز: ${stayQuote.blockedDates.map(b => b.date).join('، ')}`
                              : `Not on sale for these dates: ${stayQuote.blockedDates.map(b => b.date).join(', ')}`)
                            : (isRtl ? 'لا يوجد سعر ليلي مسجل لهذه الغرفة وهذا الإشغال، لذلك لا يمكن الحجز.' : 'No nightly rate is set for this room and occupancy, so it cannot be booked.')}
                      </span>
                    </div>
                    )}

                    <style>{`@media (max-width: 640px){ .hotel-card-cta{ margin-bottom: 4.5rem; } }`}</style>
                    <div className="hotel-card-cta" style={{ marginTop: '1.5rem' }}>
                      {hasRate && !dateError && !blocked && (
                      <Link 
                        href={`/checkout?tripId=${item.id}&price=${totalPriceForStay}&titleAr=${encodeURIComponent(item.titleAr + ' - ' + (activeRoom.nameAr || ''))}&titleEn=${encodeURIComponent((item.titleEn || item.titleAr) + ' - ' + (activeRoom.nameEn || ''))}&type=hotel&category=hotels&tier=${activeRoom.id}&itemTier=${currentTierId}&nights=${nightsCount}&checkIn=${checkInDate}&checkOut=${checkOutDate}&occupancy=${occupancy}&discount=${discountPercent}&policy=${encodeURIComponent(item.hotelCancellationPolicy || item.customCancellationPolicy || '')}`}
                        className="btn btn-primary" 
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          padding: '12px 18px',
                          fontSize: '0.98rem',
                          fontWeight: '800',
                          borderRadius: '10px',
                          boxShadow: '0 6px 20px rgba(201, 162, 39, 0.35)'
                        }}
                      >
                        <span>🏨 {isRtl ? 'متابعة إلى الدفع' : 'Continue to checkout'}</span>
                      </Link>
                      )}
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        ) : (
          <div className="glass-card" style={{ padding: '3rem', textAlign: 'center', borderRadius: '16px' }}>
            <span style={{ fontSize: '3rem' }}>🏨</span>
            <h3 style={{ color: 'var(--text-primary)', marginTop: '1rem' }}>
              {isRtl ? 'لا توجد فنادق متاحة حالياً في هذه المدينة' : 'No hotels currently available in this city'}
            </h3>
            <p style={{ color: 'var(--text-secondary)' }}>
              {isRtl ? 'يرجى اختيار مدينة أخرى أو متابعة التحديثات عبر لوحة التحكم' : 'Please select another city or check back soon'}
            </p>
          </div>
        )}
      </div>

      {/* Rich Description Modal */}
      {modalConfig.isOpen && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.8)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div className="glass-card animate-scale-in" style={{
            background: 'var(--bg-primary)',
            padding: '2rem',
            borderRadius: '16px',
            maxWidth: '600px',
            width: '100%',
            maxHeight: '80vh',
            overflowY: 'auto',
            border: '1px solid var(--gold-500)',
            position: 'relative'
          }}>
            <button 
              onClick={() => setModalConfig(prev => ({ ...prev, isOpen: false }))}
              style={{
                position: 'absolute',
                top: '15px',
                right: '15px',
                background: 'none',
                border: 'none',
                color: 'var(--text-secondary)',
                fontSize: '1.5rem',
                cursor: 'pointer',
                zIndex: 10
              }}
            >
              ×
            </button>
            <h3 style={{ color: 'var(--gold-500)', marginBottom: '1.5rem', marginTop: 0, paddingRight: '20px', textAlign: isRtl ? 'right' : 'left' }}>
              {modalConfig.title}
            </h3>

            {/* Gallery Images */}
            {modalConfig.images && modalConfig.images.length > 0 && (
              <div style={{ 
                display: 'flex', 
                gap: '0.8rem', 
                overflowX: 'auto', 
                paddingBottom: '1rem', 
                marginBottom: '1.5rem',
                borderRadius: '8px'
              }}>
                {modalConfig.images.map((imgSrc, idx) => (
                  <img 
                    key={idx} 
                    src={imgSrc} 
                    alt={`Preview ${idx}`} 
                    style={{ 
                      width: '280px', 
                      height: '180px', 
                      objectFit: 'cover', 
                      borderRadius: '8px', 
                      border: '1px solid var(--border-subtle)',
                      flexShrink: 0 
                    }} 
                  />
                ))}
              </div>
            )}

            <div style={{ 
              color: 'var(--text-primary)', 
              lineHeight: '1.8', 
              fontSize: '0.95rem',
              textAlign: isRtl ? 'right' : 'left',
              whiteSpace: looksLikeHtml(modalConfig.richDesc) ? 'normal' : 'pre-wrap'
            }}>
              {looksLikeHtml(modalConfig.richDesc)
                ? <RichText content={modalConfig.richDesc} prose />
                : <TranslatedText text={modalConfig.richDesc} />}
            </div>
            <div style={{ marginTop: '2rem', textAlign: 'center' }}>
              <button className="btn btn-primary" onClick={() => setModalConfig(prev => ({ ...prev, isOpen: false }))}>
                {isRtl ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
