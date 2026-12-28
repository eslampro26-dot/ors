'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cities, internalPackages, getLocalizedCity, getLocalizedPackage, getCategoryName } from '@/lib/data';
import styles from './Navbar.module.css';
import LanguageSwitcher from './LanguageSwitcher';
import CurrencySwitcher from './CurrencySwitcher';
import { useLanguage } from '@/context/LanguageContext';
import { useCategoryAvailability, isCategoryAvailable } from '@/lib/useCategoryAvailability';
import { useEventsAvailability } from '@/lib/useEventsAvailability';

// Official Site Logo — Orluxus Marketing and Branding Tourism LLC (Text Only)
function Logo() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
      <span className={styles.logoTextString}>ORLUXUS</span>
    </div>
  );
}

// Restaurants and cafes are one section on the city page; the data keeps them
// as two categories. The menu merges them the same way, keeping the position of
// the first one, so the site never offers two entries for one section.
function mergeVenueCategories(list) {
  const hasMerged = (list || []).some(c => c.id === 'restaurants' || c.id === 'cafes');
  const out = [];
  let pushed = false;
  (list || []).forEach((cat) => {
    if (cat.id === 'restaurants' || cat.id === 'cafes') {
      if (hasMerged && !pushed) { out.push({ ...cat, id: 'restaurants-cafes' }); pushed = true; }
      return;
    }
    out.push(cat);
  });
  return out;
}

export default function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  // The Install App button used to be a dead click on desktop: no prompt, no
  // dialog, no message. It only renders when the browser has offered an install
  // prompt, or on a device where the guided install instructions apply.
  const [canInstall, setCanInstall] = useState(false);
  const navRef = useRef(null);
  const pathname = usePathname();
  const { locale, t, isReady } = useLanguage();
  const availableCategories = useCategoryAvailability();
  const hasEvents = useEventsAvailability();
  // Only the homepage has a dark hero behind the bar. Everywhere else the page
  // starts on a light background, where white text is unreadable.
  const isHomePage = pathname === '/';

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mobileDevice = /android|iphone|ipad|ipod|mobile/i.test(window.navigator.userAgent || '');
    if (mobileDevice || window.__deferredPwaPrompt) setCanInstall(true);
    const onPrompt = () => setCanInstall(true);
    const onInstalled = () => setCanInstall(false);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const handleDropdownToggle = (id) => {
    setActiveDropdown(activeDropdown === id ? null : id);
  };

  if (!isReady) {
    return (
      <nav className={styles.navbar}>
        <div className={styles.navContainer}>
          <div className={styles.logo}>
            <Logo />
          </div>
        </div>
      </nav>
    );
  }

  return (
    <nav
      ref={navRef}
      className={`${styles.navbar} ${isScrolled || !isHomePage || mobileOpen ? styles.scrolled : styles.transparent}`}
    >
      <div className={styles.navContainer}>
        {/* Logo */}
        <Link href="/" className={styles.logo}>
          <Logo />
        </Link>

        {/* Desktop Navigation */}
        <div className={`${styles.navLinks} ${mobileOpen ? styles.navLinksOpen : ''}`}>
          {/* The drawer covers the header on a phone, so it needs its own close
              control instead of relying on the hamburger behind it. */}
          <button
            type="button"
            className={styles.mobileClose}
            aria-label={locale === 'ar' ? 'إغلاق القائمة' : 'Close menu'}
            onClick={() => setMobileOpen(false)}
          >
            <span aria-hidden="true">✕</span>
          </button>
          {/* 1. Home */}
          <Link href="/" className={styles.navLink} onClick={() => setMobileOpen(false)}>
            {t('nav.home')}
          </Link>

          {/* 2. Internal Packages Dropdown */}
          <div className={styles.dropdown}>
            <button
              className={`${styles.navLink} ${styles.dropdownTrigger} ${activeDropdown === 'packages' ? styles.active : ''}`}
              onClick={() => handleDropdownToggle('packages')}
            >
              <span>{t('nav.egyptPackages')}</span>
              <svg className={`${styles.chevron} ${activeDropdown === 'packages' ? styles.chevronUp : ''}`} width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <div className={`${styles.megaDropdown} ${activeDropdown === 'packages' ? styles.megaDropdownOpen : ''}`}>
              <div className={styles.megaHeader}>
                <div>
                  <h3 className={styles.megaTitle}>{t('nav.egyptPackages')}</h3>
                  <p className={styles.megaDesc}>{t('nav.egyptPackagesDesc')}</p>
                </div>
              </div>
              <div className={styles.megaGrid}>
                {internalPackages.map((pkg) => {
                  const locPkg = getLocalizedPackage(pkg, locale);
                  return (
                    <Link
                      key={pkg.id}
                      href={`/packages/${pkg.id}`}
                      className={styles.megaItem}
                      onClick={() => { setActiveDropdown(null); setMobileOpen(false); }}
                    >
                      <div>
                        <span className={styles.megaItemName}>{locPkg.name}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. City Dropdowns */}
          {cities.map((city) => {
            const locCity = getLocalizedCity(city, locale);
            return (
              <div key={city.id} className={styles.dropdown}>
                <button
                  className={`${styles.navLink} ${styles.dropdownTrigger} ${activeDropdown === city.id ? styles.active : ''}`}
                  onClick={() => handleDropdownToggle(city.id)}
                >
                  <span>{locCity.name}</span>
                  <svg className={`${styles.chevron} ${activeDropdown === city.id ? styles.chevronUp : ''}`} width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <div className={`${styles.megaDropdown} ${activeDropdown === city.id ? styles.megaDropdownOpen : ''}`}>
                  <div className={styles.megaHeader}>
                    <div>
                      <h3 className={styles.megaTitle}>{locCity.name}</h3>
                    </div>
                  </div>
                  <div className={styles.megaGrid}>
                    {mergeVenueCategories(city.categories.filter(cat => isCategoryAvailable(availableCategories, city.slug, cat.id))).map((cat) => (
                      <Link
                        key={cat.id}
                        href={`/city/${city.slug}/${cat.id}`}
                        className={styles.megaItem}
                        onClick={() => { setActiveDropdown(null); setMobileOpen(false); }}
                      >
                        <div>
                          <span className={styles.megaItemName}>{getCategoryName(cat.id, locale)}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}


          {/* Boats sits in the destinations row and behaves exactly like a city
              tab: same label style, same chevron, same dropdown. Its menu is the
              two sections plus the whole fleet. */}
          <div className={styles.dropdown}>
            <button
              className={`${styles.navLink} ${styles.dropdownTrigger} ${activeDropdown === 'boats' ? styles.active : ''}`}
              onClick={() => handleDropdownToggle('boats')}
            >
              <span>{t('nav.boats')}</span>
              <svg className={`${styles.chevron} ${activeDropdown === 'boats' ? styles.chevronUp : ''}`} width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <div className={`${styles.megaDropdown} ${activeDropdown === 'boats' ? styles.megaDropdownOpen : ''}`}>
              <div className={styles.megaHeader}>
                <div>
                  <h3 className={styles.megaTitle}>{t('nav.boats')}</h3>
                </div>
              </div>
              <div className={styles.megaGrid}>
                <Link href="/boats/liveaboard" className={styles.megaItem} onClick={() => { setActiveDropdown(null); setMobileOpen(false); }}>
                  <div>
                    <span className={styles.megaItemName}>{t('nav.boatsLiveaboard')}</span>
                  </div>
                </Link>
                <Link href="/boats/nile-cruise" className={styles.megaItem} onClick={() => { setActiveDropdown(null); setMobileOpen(false); }}>
                  <div>
                    <span className={styles.megaItemName}>{t('nav.boatsNile')}</span>
                  </div>
                </Link>
                <Link href="/boats" className={styles.megaItem} onClick={() => { setActiveDropdown(null); setMobileOpen(false); }}>
                  <div>
                    <span className={styles.megaItemName}>{t('nav.boatsAll')}</span>
                  </div>
                </Link>
              </div>
            </div>
          </div>

          {/* 6. Entertainment — hidden until the events feed has real entries */}
          {hasEvents !== false && (
            <Link href="/entertainment" className={styles.navLink} onClick={() => setMobileOpen(false)}>
              {t('nav.entertainment')}
            </Link>
          )}

          {/* 7. Booking Confirmation */}
          <Link href="/booking-confirmation" className={styles.navLink} onClick={() => setMobileOpen(false)}>
            {t('nav.myBooking')}
          </Link>

          {/* 9. Install App PWA Trigger — hidden when the browser has no prompt */}
          {canInstall && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('open-pwa-install'));
              }
            }}
            className={`${styles.navLink} ${styles.installBtn}`}
            aria-label="Install App"
          >
            <span>📲</span>
            <span className={styles.installLabel}>{locale === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
          </button>
          )}
        </div>

        {/* Right Header Actions: Currency, Language & Mobile Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', zIndex: 60, flexShrink: 0 }}>
          <CurrencySwitcher />
          <LanguageSwitcher onLanguageChange={() => setMobileOpen(false)} />
          <button 
            className={styles.mobileToggle} 
            onClick={() => setMobileOpen(!mobileOpen)} 
            aria-label="Toggle menu"
            style={{ minWidth: '42px', minHeight: '42px' }}
          >
            <span className={`${styles.hamburger} ${mobileOpen ? styles.hamburgerOpen : ''}`}>
              <span></span>
              <span></span>
              <span></span>
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Overlay */}
      {mobileOpen && <div className={styles.overlay} onClick={() => setMobileOpen(false)} />}
    </nav>
  );
}
