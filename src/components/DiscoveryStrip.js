'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import OptimizedImage from '@/components/OptimizedImage';
import { useLanguage } from '@/context/LanguageContext';
import { useCurrency } from '@/context/CurrencyContext';
import styles from './DiscoveryStrip.module.css';

/**
 * One row of cards. Sized so a whole number of cards fits the content column
 * (2 on phones, 3 on tablets, 4 on desktop) and the rest is reached by swiping
 * or with the arrows. No auto-scrolling marquee: at this card size a moving
 * track makes the titles unreadable.
 */
function StripRow({ group, isAr }) {
  const { format } = useCurrency();
  const scrollerRef = useRef(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  const measure = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    setAtStart(pos <= 4);
    setAtEnd(max <= 4 || pos >= max - 4);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return undefined;
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    return () => {
      el.removeEventListener('scroll', measure);
      if (ro) ro.disconnect();
    };
  }, [measure]);

  const step = (dir) => {
    const el = scrollerRef.current;
    if (!el) return;
    const amount = el.clientWidth * 0.9 * (isAr ? -1 : 1) * dir;
    el.scrollBy({ left: amount, behavior: 'smooth' });
  };

  return (
    <div className={styles.group}>
      <div className={`container ${styles.groupHeader}`}>
        <h3 className={styles.groupTitle}>
          {group.icon && <span className={styles.groupIcon}>{group.icon}</span>}
          {group.title}
        </h3>
        <div className={styles.controls}>
          {group.seeAll ? (
            <Link href={group.seeAll} className={styles.seeAll}>
              {isAr ? 'عرض الكل' : 'See all'}
            </Link>
          ) : null}
          <button
            type="button"
            className={styles.arrow}
            onClick={() => step(-1)}
            disabled={atStart}
            aria-label={isAr ? 'السابق' : 'Previous'}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            className={styles.arrow}
            onClick={() => step(1)}
            disabled={atEnd}
            aria-label={isAr ? 'التالي' : 'Next'}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>

      <div className={styles.viewport}>
        <div className={styles.scroller} ref={scrollerRef}>
          <div className={styles.track}>
            {group.items.map((item) => (
              <Link key={item.id} href={item.url} className={styles.card}>
                <div className={styles.imgWrap}>
                  <OptimizedImage
                    src={item.image}
                    alt={item.title}
                    fill
                    sizes="(max-width: 768px) 46vw, (max-width: 1024px) 32vw, 24vw"
                    style={{ objectFit: 'cover' }}
                  />
                </div>
                <div className={styles.info}>
                  {item.type ? <span className={styles.kicker}>{item.type}</span> : null}
                  <span className={styles.name}>{item.title}</span>
                  {item.price ? (
                    <span className={styles.price}>{format(item.price)}</span>
                  ) : item.meta ? (
                    <span className={styles.meta}>{item.meta}</span>
                  ) : null}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DiscoveryStrip({ groups = [] }) {
  const { locale } = useLanguage();
  const isAr = locale === 'ar';

  const visibleGroups = (groups || []).filter(g => g && g.items && g.items.length > 0);
  if (visibleGroups.length === 0) return null;

  return (
    <section className={styles.section} aria-label={isAr ? 'اكتشف تجاربنا' : 'Discover our experiences'}>
      <div className={`container ${styles.header}`}>
        <div>
          <span className={styles.eyebrow}>✦ {isAr ? 'اختيارات أورلوكسوس' : 'ORLUXUS Picks'}</span>
          <h2 className={styles.title}>
            {isAr ? 'اكتشف أجمل الوجهات والتجارب' : 'Discover Egypt\u2019s Finest Experiences'}
          </h2>
        </div>
      </div>

      {visibleGroups.map((group) => (
        <StripRow key={group.id} group={group} isAr={isAr} />
      ))}
    </section>
  );
}
