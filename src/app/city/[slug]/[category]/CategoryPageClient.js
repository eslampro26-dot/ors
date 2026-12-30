'use client';

import { useState, useEffect } from 'react';
import RichText from '@/components/RichText';
import { looksLikeHtml, htmlToText } from '@/lib/richText';
import { tripDescriptionSource, hasStoredDescription } from '@/lib/tripDescription';
import { cities, getLocalizedCity, getCategoryName, getTripTiers, displayDuration } from '@/lib/data';
import { getTrips } from '@/lib/db';
import Link from 'next/link';
import Navbar from '@/components/navigation/Navbar';
import { notFound } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { useCurrency } from '@/context/CurrencyContext';

import TranslatedText from '@/components/TranslatedText';
import TranslatedTextWithFallback from '@/components/TranslatedTextWithFallback';
import ServiceReviews from '@/components/ServiceReviews';
import DualPrice from '@/components/DualPrice';
import { buildGoogleMapsEmbedUrl } from '@/lib/googleMaps';
import { tripPath } from '@/lib/trip-url';
import { tripTierExcerpt } from '@/lib/text';
import { unitPriceFor } from '@/lib/pricing';
import { storedPriceLadder } from '@/lib/personPricing';
import { personLabel } from '@/lib/detailLabels';
import GroupPriceGrid from '@/components/GroupPriceGrid';
import { normalizeGroupPricing } from '@/lib/groupPricing';


// Restaurants and cafes are places, not products: their stored 1 is a
// placeholder, so no price is shown for them anywhere on this page.
const VENUE_CATEGORIES = new Set(['restaurants', 'cafes', 'restaurants-cafes']);

export default function CategoryPageClient({ slug, category, initialTrips }) {
  // Prices print in the currency the guest picked, at the admin's rates.
  const { format } = useCurrency();
  const isVenue = VENUE_CATEGORIES.has(String(category || '').toLowerCase());
  const { locale, t, isReady } = useLanguage();
  
  const city = cities.find(c => c.slug === slug);
  if (!city) notFound();
  
  const venueCategories = category === 'restaurants-cafes' ? ['restaurants', 'cafes'] : null;
  const catInfo = city.categories.find(c => venueCategories ? venueCategories.includes(c.id) : c.id === category);
  if (!catInfo) notFound();

  // Localized city name stored on the booking — never the raw slug.
  const locCityName = getLocalizedCity(city, locale)?.name || city.nameEn || city.nameAr;

  const [trips, setTrips] = useState(initialTrips || []);
  const [isLoading, setIsLoading] = useState(!initialTrips);
  const [selectedTiersInit, setSelectedTiersInit] = useState(false);
  const [modalConfig, setModalConfig] = useState({ isOpen: false, trip: null, tier: null, images: [], videos: [] });
  const [activeVideoUrl, setActiveVideoUrl] = useState(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [cardImageIndexes, setCardImageIndexes] = useState({});
  const [selectedTiers, setSelectedTiers] = useState({});
  // Modal description translation state - lives here to avoid object reference issues in child components
  const [modalDesc, setModalDesc] = useState('');
  const [modalTitle, setModalTitle] = useState('');
  
  useEffect(() => {
    const cacheKey = `orluxus_trips_${slug}_${category}`;

    // Seed tier selection from server-rendered trips so cards are interactive immediately
    if (initialTrips && initialTrips.length > 0) {
      const initialTiers = {};
      initialTrips.forEach(trip => { initialTiers[trip.id] = 'economy'; });
      setSelectedTiers(initialTiers);
      try { sessionStorage.setItem(cacheKey, JSON.stringify(initialTrips)); } catch {}
    }

    const loadTrips = async () => {
      try {
        const data = venueCategories
          ? (await Promise.all(venueCategories.filter(key => city.categories.some(c => c.id === key))
              .map(key => getTrips(slug, key)))).flat()
          : await getTrips(slug, category);
        setTrips(data || []);
        try { sessionStorage.setItem(cacheKey, JSON.stringify(data || [])); } catch {}
        
        // Initialize all trips to economy tier
        const initialTiers = {};
        (data || []).forEach(trip => {
          initialTiers[trip.id] = 'economy';
        });
        setSelectedTiers(initialTiers);
      } catch (err) {
        console.error('Error loading category trips:', err);
      } finally {
        setIsLoading(false);
      }
    };
    loadTrips();
  }, [slug, category]);

  const handleTierSelect = (tripId, tierId) => {
    setSelectedTiers(prev => ({
      ...prev,
      [tripId]: tierId
    }));
  };

  const handleCardImageNext = (tripId, imagesArr) => {
    setCardImageIndexes(prev => ({ ...prev, [tripId]: ((prev[tripId] || 0) + 1) % imagesArr.length }));
  };

  const handleCardImagePrev = (tripId, imagesArr) => {
    setCardImageIndexes(prev => ({ ...prev, [tripId]: ((prev[tripId] || 0) - 1 + imagesArr.length) % imagesArr.length }));
  };

  const handleNextImage = () => {
    if (modalConfig.images.length > 0) {
      setCurrentImageIndex((prev) => (prev + 1) % modalConfig.images.length);
    }
  };

  const handlePrevImage = () => {
    if (modalConfig.images.length > 0) {
      setCurrentImageIndex((prev) => (prev - 1 + modalConfig.images.length) % modalConfig.images.length);
    }
  };

  const handleImageDotClick = (index) => {
    setCurrentImageIndex(index);
  };

  // Reset image index when modal opens
  useEffect(() => {
    if (modalConfig.isOpen) {
      setCurrentImageIndex(0);
    }
  }, [modalConfig.isOpen]);

  // Translate modal description and title whenever modal opens or locale changes
  // Translate modal description and title whenever modal opens or locale changes
  useEffect(() => {
    const trip = modalConfig.trip;
    if (!modalConfig.isOpen || !trip) {
      setModalDesc('');
      setModalTitle('');
      return;
    }

    const mdTier = modalConfig.tier;
    const capLocale = locale ? locale.charAt(0).toUpperCase() + locale.slice(1) : 'En';
    const titleSource = trip.titleEn || trip.titleAr || trip.title || '';

    // --- TITLE ---
    const storedTitle = trip[`title${capLocale}`] || trip[`titles`]?.[locale];
    if (storedTitle && storedTitle.trim()) {
      setModalTitle(storedTitle);
    } else if (locale === 'en' || !titleSource) {
      setModalTitle(titleSource);
    } else {
      const titleCacheKey = `orluxus_title_v2_${trip.id}_${locale}`;
      try {
        const cached = localStorage.getItem(titleCacheKey);
        if (cached) { setModalTitle(cached); }
        else { setModalTitle(titleSource); }
      } catch (e) { setModalTitle(titleSource); }

      fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: titleSource, to: locale })
      }).then(r => r.ok ? r.json() : {}).then(data => {
        if (data?.translatedText) {
          setModalTitle(data.translatedText);
          try { localStorage.setItem(titleCacheKey, data.translatedText); } catch(e){}
        }
      }).catch(() => {});
    }

    // --- DESCRIPTION ---
    // The stored description for this trip and this category, in the visitor's
    // language. It is the record's own text: the trip-level description, or the
    // category description the operator wrote when the record has no separate
    // one. Nothing is translated while the panel is open unless the record holds
    // no text in this language at all, because a translation fetched per card
    // runs into the translate route's rate limit and then quietly shows English.
    const descSource = tripDescriptionSource(trip, locale, { tierId: mdTier?.id, preferTier: true });
    if (!descSource) { setModalDesc(''); return; }

    if (locale === 'en' || hasStoredDescription(trip, locale, { tierId: mdTier?.id })) {
      setModalDesc(descSource);
      return;
    }

    const descCacheKey = `orluxus_desc_v2_${trip.id}_${mdTier?.id || 'economy'}_${locale}`;
    try {
      const cached = localStorage.getItem(descCacheKey);
      if (cached && cached.trim()) {
        setModalDesc(cached);
        return;
      }
    } catch (e) {}

    // Show the stored words immediately while the translation loads.
    setModalDesc(descSource);

    // A translation service is given the words, never the markup.
    const translatable = looksLikeHtml(descSource) ? htmlToText(descSource) : descSource;

    fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: translatable, to: locale })
    })
      .then(r => r.ok ? r.json() : {})
      .then(data => {
        if (data?.translatedText && data.translatedText.trim()) {
          setModalDesc(data.translatedText);
          try { localStorage.setItem(descCacheKey, data.translatedText); } catch (e) {}
        }
      })
      .catch(() => {});
  }, [modalConfig.isOpen, modalConfig.trip?.id, modalConfig.tier?.id, modalConfig.tier?.richDesc, locale]);

  const locCity = getLocalizedCity(city, locale);
  const localizedCategoryName = getCategoryName(category, locale);

  if (!isReady) {
    return (
      <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div>Loading...</div>
      </main>
    );
  }

  return (
    <main style={{ minHeight: '100vh', paddingBottom: '4rem', background: 'transparent' }}>
      <Navbar />
      
      {/* Category Hero */}
      <div style={{
        paddingTop: 'calc(var(--nav-height) + 4rem)',
        paddingBottom: '3rem',
        background: 'linear-gradient(to right, rgba(15, 23, 42, 0.02), rgba(251, 191, 36, 0.02))',
        borderBottom: '1px solid var(--border-subtle)'
      }}>
        <div className="container animate-fade-in-up" style={{ textAlign: locale === 'ar' ? 'right' : 'left' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', marginBottom: '1rem', fontSize: '0.9rem', flexDirection: locale === 'ar' ? 'row-reverse' : 'row' }}>
            <Link href={`/city/${city.slug}`} style={{ color: 'var(--gold-600)', fontWeight: 'bold' }}>{locCity.name}</Link>
            <span style={{ color: 'var(--text-tertiary)' }}>/</span>
            <span style={{ color: 'var(--text-secondary)' }}>{localizedCategoryName}</span>
          </div>
          
          <div>
            <h1 className="section-title" style={{ margin: 0, textAlign: locale === 'ar' ? 'right' : 'left', fontSize: '2.5rem' }}>{localizedCategoryName}</h1>
            <p style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-en)', fontSize: '0.9rem', marginTop: '0.3rem' }}>
              {t('common.explorePremium').replace('{category}', localizedCategoryName).replace('{city}', locCity.name)}
            </p>
          </div>
        </div>
      </div>

      <div className="container" style={{ marginTop: '3rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexDirection: locale === 'ar' ? 'row-reverse' : 'row' }}>
          <h2 style={{ fontSize: 'var(--font-size-xl)', fontWeight: '800' }}>{t('common.availableOffers')}</h2>
        </div>

        {isLoading && trips.length === 0 ? (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: 'var(--space-xl)'
          }}>
            {[1, 2, 3].map(n => (
              <div key={n} className="glass-card" style={{ padding: 0, overflow: 'hidden', minHeight: '420px', display: 'flex', flexDirection: 'column' }}>
                <div style={{ height: '240px', background: 'linear-gradient(90deg, rgba(15,41,66,0.06) 25%, rgba(212,175,55,0.12) 50%, rgba(15,41,66,0.06) 75%)', backgroundSize: '200% 100%' }} />
                <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ height: '22px', width: '70%', borderRadius: '6px', background: 'rgba(15,41,66,0.08)' }} />
                  <div style={{ height: '14px', width: '90%', borderRadius: '6px', background: 'rgba(15,41,66,0.06)' }} />
                  <div style={{ height: '42px', width: '100%', borderRadius: '10px', background: 'rgba(201,162,39,0.18)', marginTop: 'auto' }} />
                </div>
              </div>
            ))}
          </div>
        ) : trips.length > 0 ? (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: 'var(--space-xl)'
          }}>
            {trips.map((trip, idx) => {
              const currentTierId = selectedTiers[trip.id] || 'economy';
              const tiers = getTripTiers(trip);
              const activeTier = tiers.find(t => t.id === currentTierId) || tiers[0];
              // One number, and it is bookable: the first person's price in the
              // category the card is showing. The card used to take the cheapest
              // category whatever tier was selected, so switching to Business or
              // VIP still showed the Economy number. The per-person ladder itself
              // is stated on the trip page, not on the card. The stored showcase
              // price is not shown here at all.
              const selectedUnit = unitPriceFor({ tiers, record: trip, optionId: activeTier?.id });
              const cardPrice = selectedUnit?.price > 0 ? selectedUnit.price : null;
              
              return (
                <Link
                  key={trip.id}
                  href={activeTier.id === 'economy' ? tripPath(trip) : `${tripPath(trip)}?tier=${encodeURIComponent(activeTier.id)}`}
                  className="glass-card stagger-children"
                  style={{ padding: 0, overflow: 'hidden', animationDelay: `${idx * 0.1}s`, display: 'flex', flexDirection: 'column', textDecoration: 'none', color: 'inherit' }}
                  onClick={(e) => {
                    // Prevent navigation if clicking on interactive elements
                    if (e.target.closest('button') || e.target.closest('[data-prevent-nav]')) {
                      e.preventDefault();
                    }
                  }}
                >
                  {/* Full-width Trip Card Banner Image */}
                  <div style={{
                    position: 'relative',
                    width: '100%',
                    height: '260px',
                    overflow: 'hidden',
                    borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0',
                    flexShrink: 0
                  }}>
                    {/* Blurred background cover */}
                    <div style={{
                      position: 'absolute',
                      inset: 0,
                      backgroundImage: `url(${trip.image || '/egypt_bg.webp'})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center center',
                      backgroundRepeat: 'no-repeat',
                      filter: 'blur(8px)',
                      opacity: 0.5
                    }} />
                    {/* Contained full image foreground */}
                    <div style={{
                      position: 'absolute',
                      inset: 0,
                      backgroundImage: `url(${trip.image || '/egypt_bg.webp'})`,
                      backgroundSize: 'contain',
                      backgroundPosition: 'center center',
                      backgroundRepeat: 'no-repeat',
                      transition: 'transform 0.4s ease',
                    }} />
                    {/* Gradient overlay at bottom */}
                    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.55) 0%, transparent 60%)' }} />

                    {/* Video play button overlay */}
                    {trip.videoUrl && (
                      <div
                        data-prevent-nav="true"
                        onClick={() => setActiveVideoUrl(trip.videoUrl)}
                        style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ width: '52px', height: '52px', borderRadius: '50%', background: 'rgba(255,255,255,0.2)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid rgba(255,255,255,0.5)' }}>
                          <span style={{ fontSize: '1.4rem', color: '#fff', userSelect: 'none', paddingLeft: '3px' }}>&#9654;</span>
                        </div>
                      </div>
                    )}



                    {/* Multiple images indicator + touch swipe support */}
                    {(() => {
                      const cardImages = trip.images && trip.images.length > 0 ? [trip.image || '', ...trip.images] : null;
                      const cardIdx = cardImageIndexes[trip.id] || 0;
                      if (!cardImages || cardImages.length <= 1) return null;

                      return (
                        <div
                          data-prevent-nav="true"
                          onTouchStart={(e) => {
                            e.currentTarget.dataset.touchX = e.changedTouches[0].clientX;
                          }}
                          onTouchEnd={(e) => {
                            const startX = parseFloat(e.currentTarget.dataset.touchX || '0');
                            const endX = e.changedTouches[0].clientX;
                            const diff = startX - endX;
                            if (Math.abs(diff) > 30) {
                              if (diff > 0) {
                                handleCardImageNext(trip.id, cardImages);
                              } else {
                                handleCardImagePrev(trip.id, cardImages);
                              }
                            }
                          }}
                          style={{ position: 'absolute', inset: 0, cursor: 'grab', userSelect: 'none', touchAction: 'pan-y' }}
                          title={locale === 'ar' ? 'اسحب ليمين أو اليسار للتنقل بين الصور' : 'Swipe left or right to view photos'}
                        >
                          {/* Show current card image with smooth fade */}
                          {/* Blurred background cover */}
                          <div style={{ position: 'absolute', inset: 0, backgroundImage: `url(${cardImages[cardIdx] || cardImages[0]})`, backgroundSize: 'cover', backgroundPosition: 'center center', filter: 'blur(8px)', opacity: 0.5 }} />
                          {/* Contained full image foreground */}
                          <div style={{ position: 'absolute', inset: 0, backgroundImage: `url(${cardImages[cardIdx] || cardImages[0]})`, backgroundSize: 'contain', backgroundPosition: 'center center', backgroundRepeat: 'no-repeat', transition: 'background-image 0.3s ease' }} />
                          
                          {/* Photo Counter Badge */}
                          <div style={{ position: 'absolute', top: '12px', left: locale === 'ar' ? 'auto' : '12px', right: locale === 'ar' ? '12px' : 'auto', background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(4px)', color: '#fff', padding: '4px 10px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px', zIndex: 5 }}>
                            📷 {cardIdx + 1}/{cardImages.length}
                          </div>

                          {/* Touch swipeable image layer without prominent side arrows */}
                          {/* Dot indicators below provide visual page context */}

                          {/* Dots */}
                          <div style={{ position: 'absolute', bottom: '10px', left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: '5px', zIndex: 5 }}>
                            {cardImages.map((_, i) => (
                              <span
                                key={i}
                                data-prevent-nav="true"
                                onClick={(e) => { e.stopPropagation(); e.preventDefault(); setCardImageIndexes(prev => ({ ...prev, [trip.id]: i })); }}
                                style={{ width: '8px', height: '8px', borderRadius: '50%', background: i === cardIdx ? 'var(--gold-400)' : 'rgba(255,255,255,0.6)', transition: 'all 0.2s ease', cursor: 'pointer', display: 'block', boxShadow: '0 1px 3px rgba(0,0,0,0.4)' }}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                  
                  {/* Trip Card Content */}
                  <div style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', flex: 1, textAlign: locale === 'ar' ? 'right' : 'left' }}>
                    
                    {/* Header: Title and Pricing */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', gap: '0.5rem', flexDirection: locale === 'ar' ? 'row-reverse' : 'row' }}>
                      <div style={{ textAlign: locale === 'ar' ? 'right' : 'left' }}>
                        <h3 style={{ fontSize: '1.1rem', color: 'var(--text-primary)', fontWeight: '700', marginBottom: '4px' }}>
                          <TranslatedTextWithFallback trip={trip} locale={locale} />
                        </h3>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        {!isVenue && tiers.length > 1 && (
                          <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: '700' }}>
                            {t('common.from')}
                          </span>
                        )}
                        {isVenue || cardPrice === null ? null : (
                          <DualPrice
                            amount={cardPrice}
                            baseCurrency={trip.currency || '€'}
                            layout="stacked"
                            fontSize="1.35rem"
                            color="var(--gold-500)"
                          />
                        )}
                      </div>
                    </div>

                    {/* Tier Switcher Buttons (rendered ONLY if multiple tiers are enabled) */}
                    {tiers.length > 1 && (
                      <div style={{
                        display: 'flex',
                        background: 'var(--bg-tertiary)',
                        padding: '4px',
                        borderRadius: '12px',
                        gap: '4px',
                        marginBottom: '1rem',
                        direction: 'ltr' // Always keep tiers ltr left-to-right visually
                      }}>
                        {tiers.map(tier => {
                          const isSelected = tier.id === currentTierId;
                          let badgeColor = 'rgba(205, 127, 50, 0.15)';
                          let textColor = '#cd7f32';
                          
                          if (tier.id === 'business') {
                            badgeColor = 'rgba(149, 165, 166, 0.15)';
                            textColor = '#7f8c8d';
                          } else if (tier.id === 'vip') {
                            badgeColor = 'rgba(243, 156, 18, 0.15)';
                            textColor = '#f39c12';
                          }

                          return (
                            <button
                              key={tier.id}
                              data-prevent-nav="true"
                              type="button"
                              onClick={() => handleTierSelect(trip.id, tier.id)}
                              style={{
                                flex: 1,
                                padding: '6px 4px',
                                borderRadius: '8px',
                                fontSize: '0.72rem',
                                fontWeight: 'bold',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '2px',
                                transition: 'all 0.2s ease',
                                background: isSelected ? badgeColor : 'transparent',
                                color: isSelected ? textColor : 'var(--text-tertiary)',
                                border: isSelected ? `1px solid ${textColor}40` : '1px solid transparent',
                                boxShadow: isSelected ? 'var(--shadow-sm)' : 'none'
                              }}
                            >
                              <span>{tier.names[locale?.toLowerCase()] || tier.names[locale] || tier.names.en}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Active Tier / Service Short Description */}
                    {(() => {
                      const firstLine = tripTierExcerpt(trip, activeTier.id, locale);
                      if (!firstLine) return null;
                      return (
                        <p style={{
                          fontSize: '0.78rem',
                          color: 'var(--text-secondary)',
                          lineHeight: '1.45',
                          margin: '0 0 0.85rem 0',
                          padding: '6px 10px',
                          background: 'rgba(255,255,255,0.03)',
                          borderRadius: '6px',
                          border: '1px solid var(--border-subtle)',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          textAlign: locale === 'ar' ? 'right' : 'left'
                        }}>
                          {firstLine}
                        </p>
                      );
                    })()}

                    {/* View Full Details button */}
                    <div style={{ marginBottom: '1rem' }}>
                      <button
                        data-prevent-nav="true"
                        onClick={() => {
                          setCurrentImageIndex(0);
                          setModalConfig({
                            isOpen: true,
                            trip,
                            tier: activeTier,
                            images: trip.images && trip.images.length > 0 ? trip.images : (trip.image ? [trip.image] : ['/egypt_bg.webp']),
                            videos: trip.videos && trip.videos.length > 0 ? trip.videos : (trip.videoUrl ? [trip.videoUrl] : [])
                          });
                        }}
                        style={{
                          background: 'rgba(201,162,39,0.08)',
                          border: '1px solid rgba(201,162,39,0.4)',
                          color: 'var(--gold-400)',
                          fontSize: '0.8rem',
                          fontWeight: '700',
                          cursor: 'pointer',
                          padding: '7px 14px',
                          borderRadius: '8px',
                          width: '100%',
                          transition: 'all 0.2s ease',
                          letterSpacing: '0.3px'
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(201,162,39,0.18)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'rgba(201,162,39,0.08)'}
                      >
                        🔍 {t('common.viewDetails')}
                      </button>
                    </div>

                    {/* Stats */}
                    <div style={{ display: 'flex', gap: '1rem', color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)', marginBottom: '1.5rem', marginTop: 'auto', flexDirection: locale === 'ar' ? 'row-reverse' : 'row' }}>
                      <span>⏱️ {displayDuration(trip, locale)}</span>
                      <span>⭐ {trip.rating || '5.0'} ({trip.reviews || '1'})</span>
                    </div>

                    {trip.locationUrl && (
                      <button
                        data-prevent-nav="true"
                        type="button"
                        onClick={() => openTripDetailsModal(trip, activeTier)}
                        className="btn btn-secondary"
                        style={{
                          width: '100%',
                          display: 'inline-flex',
                          justifyContent: 'center',
                          alignItems: 'center',
                          gap: '0.4rem',
                          marginBottom: '0.6rem',
                          borderColor: 'var(--gold-500)',
                          color: 'var(--gold-400)',
                          cursor: 'pointer'
                        }}
                      >
                        📍 {t('common.locationOnMap')}
                      </button>
                    )}

                    {!isVenue && <span
                      className="btn btn-primary"
                      style={{ width: '100%', display: 'inline-flex', justifyContent: 'center' }}
                    >
                      {t('common.bookNow')}
                    </span>}
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="glass-card" style={{
            padding: '3rem 2rem',
            textAlign: 'center',
            color: 'var(--text-secondary)'
          }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>🧭</div>
            <p style={{ fontSize: '1.05rem', marginBottom: '0.5rem' }}>{t('common.noOffersYet')}</p>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)' }}>
              {locale === 'ar' ? 'تصفح فئات أخرى أو تواصل معنا لرحلة مخصصة.' : 'Browse other categories or contact us for a custom trip.'}
            </p>
          </div>
        )}
      </div>

      {/* Full-Screen Trip Details Panel */}
      {modalConfig.isOpen && modalConfig.trip && (() => {
        // Always get fresh trip data from live trips state so locale changes work
        const mdTrip = trips.find(t => t.id === modalConfig.trip.id) || modalConfig.trip;
        const mdTier = modalConfig.tier;
        const isAr = locale === 'ar';
        const allImages = modalConfig.images;
        const allVideos = modalConfig.videos;
        const mdTiers = getTripTiers(mdTrip, locale);
        // The stored per-person prices of the category on screen: what the panel
        // holds, in the order the operator entered them.
        const mdLadder = isVenue ? [] : storedPriceLadder({ tier: mdTier, record: mdTrip });
        const mdActivePrice = mdTier?.price || mdTrip.price;
        const mdChargePrice = mdActivePrice;
        // The group-size grid, only for a record whose stored table can price a party.
        const mdGroup = isVenue ? null : normalizeGroupPricing(mdTrip, mdTier?.id || 'economy');
        const capLocale = locale ? locale.charAt(0).toUpperCase() + locale.slice(1) : 'En';
        const tripTitle = mdTrip[`title${capLocale}`] || mdTrip.titleEn || mdTrip.titleAr || '';
        const tierLabel = mdTier ? (mdTier.names?.[locale] || mdTier.names?.en || '') : '';
        const richDesc = mdTier?.richDesc || '';

        // Multi-language UI labels for the modal
        const L = {
          tripDetails:   { ar: 'تفاصيل الرحلة', de: 'Reisedetails', fr: 'Détails du voyage', es: 'Detalles del viaje', it: 'Dettagli del viaggio', ru: 'Детали поездки', tr: 'Tur Detayları', zh: '旅行详情', ja: '旅行の詳細', en: 'Trip Details' },
          tripVideos:    { ar: 'فيديوهات الرحلة', de: 'Reisevideos', fr: 'Vidéos du voyage', es: 'Videos del viaje', it: 'Video del viaggio', ru: 'Видео поездки', tr: 'Tur Videoları', zh: '旅行视频', ja: '旅行動画', en: 'Trip Videos' },
          reviews:       { ar: 'تقييم', de: 'Bewertungen', fr: 'avis', es: 'reseñas', it: 'recensioni', ru: 'отзывы', tr: 'yorum', zh: '评价', ja: 'レビュー', en: 'reviews' },
          bookNow:       { ar: 'احجز الآن', de: 'Jetzt buchen', fr: 'Réserver maintenant', es: 'Reservar ahora', it: 'Prenota ora', ru: 'Забронировать', tr: 'Şimdi Rezervasyon', zh: '立即预订', ja: '今すぐ予約', en: 'Book Now' },
          close:         { ar: 'إغلاق', de: 'Schließen', fr: 'Fermer', es: 'Cerrar', it: 'Chiudi', ru: 'Закрыть', tr: 'Kapat', zh: '关闭', ja: '閉じる', en: 'Close' },
          viewMap:       { ar: 'الموقع على الخريطة', de: 'Auf Karte anzeigen', fr: 'Voir sur la carte', es: 'Ver en mapa', it: 'Vedi sulla mappa', ru: 'На карте', tr: 'Haritada gör', zh: '查看地图', ja: '地図を見る', en: 'View on Map' },
          watchYT:       { ar: 'مشاهدة على يوتيوب', de: 'Auf YouTube ansehen', fr: 'Voir sur YouTube', es: 'Ver en YouTube', it: 'Guarda su YouTube', ru: 'На YouTube', tr: "YouTube'da izle", zh: '在YouTube上观看', ja: 'YouTubeで見る', en: 'Watch on YouTube' },
        };
        const lbl = (key) => L[key]?.[locale] || L[key]?.en || '';

        // The checkout handoff, built once: the grid appends the party size it
        // chose, and the plain book button uses it unchanged.
        const mdCheckoutHref = `/checkout?tripId=${mdTrip.id}&price=${mdChargePrice}&titleAr=${encodeURIComponent(mdTiers.length > 1 ? (mdTrip.titleAr + ' - ' + (mdTier?.names?.ar || '')) : mdTrip.titleAr)}&titleEn=${encodeURIComponent(mdTiers.length > 1 ? ((mdTrip.titleEn || mdTrip.titleAr) + ' - ' + (mdTier?.names?.en || '')) : (mdTrip.titleEn || mdTrip.titleAr))}&type=trip&city=${encodeURIComponent(locCityName)}&category=${category}&tier=${mdTier?.id || 'economy'}&tierDesc=${encodeURIComponent(mdTiers.length > 1 ? tripTierExcerpt(mdTrip, mdTier?.id, locale) : '')}&childPrice=${mdTier?.childPrice ?? mdTrip.childPrice ?? 0}&childPrice2=${mdTier?.childPrice2 ?? mdTrip.childPrice2 ?? ''}&infantPrice=${mdTier?.infantPrice ?? mdTrip.infantPrice ?? 0}&additionalPersonPrice=${mdTier?.additionalPersonPrice ?? mdTrip.additionalPersonPrice ?? 0}&extraPersonTiers=${encodeURIComponent(JSON.stringify(mdTrip.extraPersonTiers || []))}&allowedRequests=${encodeURIComponent(JSON.stringify(mdTrip.specialRequests || []))}&allowedAddons=${encodeURIComponent(JSON.stringify(mdTrip.allowedAddons || []))}&policy=${encodeURIComponent(mdTrip.customCancellationPolicy || '')}`;

        return (
          <div
            onClick={e => { if (e.target === e.currentTarget) setModalConfig(prev => ({ ...prev, isOpen: false })); }}
            style={{
              position: 'fixed',
              top: 0, left: 0, right: 0, bottom: 0,
              backgroundColor: 'rgba(0,0,0,0.88)',
              zIndex: 99990,
              overflowY: 'auto',
              backdropFilter: 'blur(6px)',
              WebkitOverflowScrolling: 'touch'
            }}
          >
            <div style={{
              background: 'var(--bg-primary)',
              width: '100%',
              maxWidth: '900px',
              margin: '0 auto',
              minHeight: '100vh',
              direction: isAr ? 'rtl' : 'ltr',
              position: 'relative'
            }}>

              {/* Close Button */}
              <button
                onClick={() => setModalConfig(prev => ({ ...prev, isOpen: false }))}
                style={{
                  position: 'fixed',
                  top: '14px',
                  right: isAr ? 'auto' : '14px',
                  left: isAr ? '14px' : 'auto',
                  background: 'rgba(0,0,0,0.75)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255,255,255,0.25)',
                  color: '#fff',
                  width: '42px',
                  height: '42px',
                  borderRadius: '50%',
                  fontSize: '1.4rem',
                  cursor: 'pointer',
                  zIndex: 99999,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  lineHeight: 1,
                  transition: 'background 0.2s'
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(0,0,0,0.9)'}
                onMouseLeave={e => e.currentTarget.style.background = 'rgba(0,0,0,0.75)'}
              >×</button>

              {/* Hero Image Gallery */}
              <div style={{ position: 'relative', width: '100%', height: 'min(55vw, 460px)', background: '#111', overflow: 'hidden' }}>
                {allImages.length > 0 && (
                  <img
                    src={allImages[currentImageIndex]}
                    alt={tripTitle}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'opacity 0.35s ease' }}
                  />
                )}
                {/* Bottom gradient */}
                <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '45%', background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, transparent 100%)', pointerEvents: 'none' }} />

                {/* Navigation arrows */}
                {allImages.length > 1 && (
                  <>
                    <button onClick={handlePrevImage} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.88)', border: 'none', borderRadius: '50%', width: '44px', height: '44px', fontSize: '1.3rem', cursor: 'pointer', zIndex: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 12px rgba(0,0,0,0.3)', transition: 'background 0.2s' }}>‹</button>
                    <button onClick={handleNextImage} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.88)', border: 'none', borderRadius: '50%', width: '44px', height: '44px', fontSize: '1.3rem', cursor: 'pointer', zIndex: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 12px rgba(0,0,0,0.3)', transition: 'background 0.2s' }}>›</button>
                  </>
                )}

                {/* Image counter badge */}
                {allImages.length > 1 && (
                  <div style={{ position: 'absolute', top: '14px', left: isAr ? '14px' : 'auto', right: isAr ? 'auto' : '14px', background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(4px)', color: '#fff', padding: '4px 12px', borderRadius: '20px', fontSize: '0.82rem', fontWeight: '600', fontFamily: 'var(--font-en)' }}>
                    📷 {currentImageIndex + 1} / {allImages.length}
                  </div>
                )}

                {/* Dot indicators */}
                {allImages.length > 1 && allImages.length <= 12 && (
                  <div style={{ position: 'absolute', bottom: '14px', left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: '6px', zIndex: 5 }}>
                    {allImages.map((_, i) => (
                      <button key={i} onClick={() => setCurrentImageIndex(i)} style={{ width: i === currentImageIndex ? '22px' : '8px', height: '8px', borderRadius: '4px', background: i === currentImageIndex ? 'var(--gold-400)' : 'rgba(255,255,255,0.55)', border: 'none', cursor: 'pointer', transition: 'all 0.25s ease', padding: 0, flexShrink: 0 }} />
                    ))}
                  </div>
                )}
              </div>

              {/* Thumbnail strip (when 4+ images) */}
              {allImages.length >= 4 && (
                <div style={{ display: 'flex', gap: '5px', padding: '8px 12px', overflowX: 'auto', background: '#0a0a0a', borderBottom: '1px solid var(--border-subtle)' }}>
                  {allImages.map((img, i) => (
                    <img key={i} src={img} alt="" onClick={() => setCurrentImageIndex(i)} style={{ width: '60px', height: '46px', objectFit: 'cover', borderRadius: '6px', cursor: 'pointer', flexShrink: 0, border: i === currentImageIndex ? '2px solid var(--gold-400)' : '2px solid transparent', opacity: i === currentImageIndex ? 1 : 0.65, transition: 'all 0.2s' }} />
                  ))}
                </div>
              )}

              {/* Content Area */}
              <div style={{ padding: 'clamp(1.2rem, 4vw, 2.5rem)', maxWidth: '800px', margin: '0 auto' }}>

                {/* Title + Tier selector tabs */}
                <div style={{ marginBottom: '1.25rem' }}>
                  <h2 style={{ fontSize: 'clamp(1.4rem, 4vw, 2rem)', fontWeight: '800', color: 'var(--text-primary)', margin: '0 0 0.75rem', lineHeight: 1.25 }}>{modalTitle || tripTitle}</h2>
                  
                  {/* Interactive Tier Switcher (when multiple tiers exist) */}
                  {mdTiers.length > 1 && (
                    <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.9rem', alignItems: 'center' }}>
                      {mdTiers.map((t) => {
                        const isSelected = (mdTier?.id || 'economy') === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setModalConfig(prev => ({ ...prev, tier: t }));
                            }}
                            style={{
                              padding: '6px 14px',
                              borderRadius: '20px',
                              border: isSelected ? '2px solid var(--gold-400)' : '1px solid var(--border-medium)',
                              background: isSelected ? 'rgba(201,162,39,0.18)' : 'rgba(255,255,255,0.03)',
                              color: isSelected ? 'var(--gold-400)' : 'var(--text-secondary)',
                              fontWeight: isSelected ? '800' : '600',
                              fontSize: '0.82rem',
                              cursor: 'pointer',
                              transition: 'all 0.2s ease',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px'
                            }}
                          >
                            <span>{t.names?.[locale] || t.names?.en || t.id}</span>
                            {!isVenue && <span style={{ fontFamily: 'var(--font-en)', fontWeight: 'bold' }}>{format(t.price)}</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* The stored per-person prices of this category, exactly as the
                      operator entered them in the panel. */}
                  {mdLadder.length > 1 && (
                    <ul style={{ listStyle: 'none', margin: '0 0 0.9rem', padding: 0, display: 'flex', flexWrap: 'wrap', gap: '0.35rem 1.1rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                      {mdLadder.map((row) => (
                        <li key={row.person}>
                          <span style={{ fontWeight: 600 }}>{personLabel(locale, row.person)}</span>: {format(row.rate)}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                    {displayDuration(mdTrip, locale) ? <span>⏱️ {displayDuration(mdTrip, locale)}</span> : null}
                    <span>⭐ {mdTrip.rating || '5.0'} ({mdTrip.reviews || '1'} {lbl('reviews')})</span>
                    {isVenue ? null : (
                      <DualPrice
                        amount={mdActivePrice}
                        baseCurrency={mdTrip.currency || '€'}
                        fontSize="1.15rem"
                      />
                    )}
                  </div>
                </div>

                {/* Description */}
                {(() => {
                  const fallbackTripDesc = tripDescriptionSource(mdTrip, locale, { tierId: mdTier?.id, preferTier: true });

                  if (!modalDesc && !fallbackTripDesc) return null;

                  return (
                    <div style={{ marginBottom: '1.75rem', padding: '1.25rem', background: 'rgba(255,255,255,0.025)', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                      <h4 style={{ color: 'var(--gold-400)', fontSize: '0.82rem', fontWeight: '800', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.8px', margin: '0 0 0.75rem' }}>
                        📋 {lbl('tripDetails')}
                      </h4>
                      <div style={{ color: 'var(--text-secondary)', lineHeight: '1.85', fontSize: '0.95rem', textAlign: isAr ? 'right' : 'left' }}>
                        {/* Both branches render through the same block builder: a
                            description translated in the browser arrives as plain
                            text, and it has to keep the same headings, paragraphs
                            and list items the English record has. */}
                        <RichText content={modalDesc || fallbackTripDesc} prose />
                      </div>
                    </div>
                  );
                })()}

                {/* Embedded Videos */}
                {allVideos.length > 0 && (
                  <div style={{ marginBottom: '1.75rem' }}>
                    <h4 style={{ color: 'var(--gold-400)', fontSize: '0.82rem', fontWeight: '800', marginBottom: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                      🎬 {lbl('tripVideos')}
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {allVideos.map((vUrl, vi) => {
                        const url = vUrl.trim();
                        let embedUrl = null;
                        let rawVideoUrl = url;
                        if (url.includes('youtube.com') || url.includes('youtu.be')) {
                          let videoId = '';
                          if (url.includes('youtu.be/')) videoId = url.split('youtu.be/')[1]?.split('?')[0]?.split('&')[0];
                          else if (url.includes('watch')) { try { videoId = new URLSearchParams(url.split('?')[1]).get('v') || ''; } catch(e){} }
                          else if (url.includes('embed/')) videoId = url.split('embed/')[1]?.split('?')[0];
                          else if (url.includes('shorts/')) videoId = url.split('shorts/')[1]?.split('?')[0];
                          if (videoId && videoId.length >= 11) {
                            const cleanId = videoId.substring(0, 11);
                            embedUrl = `https://www.youtube-nocookie.com/embed/${cleanId}?rel=0&modestbranding=1&enablejsapi=1`;
                            rawVideoUrl = `https://www.youtube.com/watch?v=${cleanId}`;
                          }
                        } else if (url.includes('vimeo.com')) {
                          const m = url.match(/vimeo\.com\/(\d+)/);
                          if (m) embedUrl = `https://player.vimeo.com/video/${m[1]}`;
                        }
                        return (
                          <div key={vi} style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                            <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', borderRadius: '12px', overflow: 'hidden', background: '#000', border: '1px solid var(--border-subtle)', boxShadow: '0 4px 20px rgba(0,0,0,0.3)' }}>
                              {embedUrl ? (
                                <iframe
                                  src={embedUrl}
                                  style={{ width: '100%', height: '100%', border: 'none' }}
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                  allowFullScreen
                                  title={`Video ${vi + 1}`}
                                  loading="lazy"
                                />
                              ) : (
                                <video src={url} controls style={{ width: '100%', height: '100%' }} />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Embedded Google Map (In-Site Only — No External Link) */}
                {mdTrip.locationUrl && (
                  <div style={{ marginBottom: '1rem' }}>
                    <h4 style={{ color: 'var(--gold-400)', fontSize: '0.82rem', fontWeight: '800', marginBottom: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                      📍 Location Map
                    </h4>
                    <iframe
                      title="Location Map"
                      src={buildGoogleMapsEmbedUrl(mdTrip.locationUrl, `${mdTrip.titleEn || mdTrip.titleAr || ''}, ${city?.nameEn || city?.nameAr || ''}, Egypt`)}
                      width="100%"
                      height="220"
                      style={{ border: '1px solid rgba(255,255,255,0.12)', borderRadius: '10px' }}
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  </div>
                )}

                {/* Book Now: a service with group pricing shows the party-size grid and
                    the steppers, so the guest picks the size before booking; every
                    other service keeps the single book button. */}
                {mdGroup ? (
                  <GroupPriceGrid
                    locale={locale}
                    bands={mdGroup.bands}
                    maxPerBooking={mdGroup.maxPerBooking}
                    checkoutHref={mdCheckoutHref}
                    initial={{ adults: 1, children: 0, infants: 0 }}
                    bookLabel={`🛒 ${lbl('bookNow')}`}
                  />
                ) : (
                  <a
                    href={`/checkout?tripId=${mdTrip.id}&price=${mdChargePrice}&titleAr=${encodeURIComponent(mdTiers.length > 1 ? (mdTrip.titleAr + ' - ' + (mdTier?.names?.ar || '')) : mdTrip.titleAr)}&titleEn=${encodeURIComponent(mdTiers.length > 1 ? ((mdTrip.titleEn || mdTrip.titleAr) + ' - ' + (mdTier?.names?.en || '')) : (mdTrip.titleEn || mdTrip.titleAr))}&type=trip&city=${encodeURIComponent(locCityName)}&category=${category}&tier=${mdTier?.id || 'economy'}&tierDesc=${encodeURIComponent(mdTiers.length > 1 ? tripTierExcerpt(mdTrip, mdTier?.id, locale) : '')}&childPrice=${mdTier?.childPrice ?? mdTrip.childPrice ?? 0}&childPrice2=${mdTier?.childPrice2 ?? mdTrip.childPrice2 ?? ''}&infantPrice=${mdTier?.infantPrice ?? mdTrip.infantPrice ?? 0}&additionalPersonPrice=${mdTier?.additionalPersonPrice ?? mdTrip.additionalPersonPrice ?? 0}&extraPersonTiers=${encodeURIComponent(JSON.stringify(mdTrip.extraPersonTiers || []))}&allowedRequests=${encodeURIComponent(JSON.stringify(mdTrip.specialRequests || []))}&allowedAddons=${encodeURIComponent(JSON.stringify(mdTrip.allowedAddons || []))}&policy=${encodeURIComponent(mdTrip.customCancellationPolicy || '')}`}
                    className="btn btn-primary"
                    style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.6rem', padding: '15px', fontSize: '1.05rem', fontWeight: '800', borderRadius: '12px', boxShadow: '0 4px 20px rgba(201,162,39,0.3)', textDecoration: 'none' }}
                  >
                    🛒 {lbl('bookNow')}
                  </a>
                )}

                {/* Verified Reviews Section */}
                <ServiceReviews serviceId={mdTrip.id} locale={locale} />

                <div style={{ marginTop: '1rem', textAlign: 'center', paddingBottom: '2rem' }}>
                  <button onClick={() => setModalConfig(prev => ({ ...prev, isOpen: false }))} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '0.82rem', textDecoration: 'underline' }}>
                    {lbl('close')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}


      {/* Video Modal */}
      {activeVideoUrl && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.9)',
          zIndex: 99999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div style={{
            position: 'relative',
            width: '100%',
            maxWidth: '800px',
            aspectRatio: '16/9',
            background: '#000',
            borderRadius: '12px',
            overflow: 'hidden',
            border: '2px solid var(--gold-500)'
          }}>
            <button 
              onClick={() => setActiveVideoUrl(null)}
              style={{
                position: 'absolute',
                top: '10px',
                right: '10px',
                background: 'rgba(0,0,0,0.6)',
                border: 'none',
                color: '#fff',
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                fontSize: '1.25rem',
                cursor: 'pointer',
                zIndex: 10
              }}
            >
              ×
            </button>
            {(() => {
              const embedUrl = (() => {
                const url = activeVideoUrl.trim();
                
                // Handle YouTube URLs
                if (url.includes('youtube.com') || url.includes('youtu.be')) {
                  let videoId = '';
                  
                  // Extract video ID from various YouTube URL formats
                  if (url.includes('youtu.be/')) {
                    videoId = url.split('youtu.be/')[1]?.split('?')[0]?.split('&')[0];
                  } else if (url.includes('youtube.com/watch')) {
                    const urlParams = new URLSearchParams(url.split('?')[1]);
                    videoId = urlParams.get('v');
                  } else if (url.includes('youtube.com/embed/')) {
                    videoId = url.split('youtube.com/embed/')[1]?.split('?')[0]?.split('&')[0];
                  } else if (url.includes('youtube.com/v/')) {
                    videoId = url.split('youtube.com/v/')[1]?.split('?')[0]?.split('&')[0];
                  } else if (url.includes('youtube.com/shorts/')) {
                    videoId = url.split('youtube.com/shorts/')[1]?.split('?')[0]?.split('&')[0];
                  }
                  
                  if (videoId && videoId.length >= 11) {
                    return `https://www.youtube.com/embed/${videoId.substring(0, 11)}?autoplay=1&rel=0&modestbranding=1`;
                  }
                }
                
                // Handle Vimeo URLs
                if (url.includes('vimeo.com')) {
                  const vimeoId = url.match(/vimeo\.com\/(\d+)/);
                  if (vimeoId && vimeoId[1]) {
                    return `https://player.vimeo.com/video/${vimeoId[1]}?autoplay=1`;
                  }
                }
                
                return null;
              })();

              if (embedUrl) {
                return (
                  <iframe 
                    src={embedUrl}
                    style={{ width: '100%', height: '100%', border: 'none' }}
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    title="Video Player"
                  />
                );
              } else {
                return (
                  <video 
                    src={activeVideoUrl}
                    controls
                    autoPlay
                    style={{ width: '100%', height: '100%' }}
                  >
                    Your browser does not support the video tag.
                  </video>
                );
              }
            })()}
          </div>
        </div>
      )}
    </main>
  );
}
