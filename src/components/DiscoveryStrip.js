'use client';

import Link from 'next/link';
import OptimizedImage from '@/components/OptimizedImage';
import { useLanguage } from '@/context/LanguageContext';
import styles from './DiscoveryStrip.module.css';

/**
 * DiscoveryStrip — Luxury horizontal marquee rows, one per specialty
 * (each package, each trip category, destinations).
 * Purely visual: receives ready-made `groups` and renders links only.
 */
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

      {visibleGroups.map((group) => {
        // Duplicate for a seamless infinite marquee loop
        const trackItems = [...group.items, ...group.items];
        return (
          <div key={group.id} className={styles.group}>
            <div className={`container ${styles.groupHeader}`}>
              <h3 className={styles.groupTitle}>
                {group.icon && <span className={styles.groupIcon}>{group.icon}</span>}
                {group.title}
              </h3>
              <span className={styles.hint}>
                {isAr ? 'مرّر' : 'Scroll'}
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{ transform: isAr ? 'scaleX(-1)' : 'none' }}>
                  <path d="M3 8H13M13 8L9 4M13 8L9 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </div>

            <div className={styles.viewport}>
              <div className={styles.track}>
                {trackItems.map((item, idx) => (
                  <Link
                    key={`${item.id}-${idx}`}
                    href={item.url}
                    className={styles.card}
                    aria-hidden={idx >= group.items.length}
                    tabIndex={idx >= group.items.length ? -1 : undefined}
                  >
                    <div className={styles.imgWrap}>
                      <OptimizedImage
                        src={item.image}
                        alt={item.title}
                        fill
                        sizes="(max-width: 768px) 20vw, 14vw"
                        style={{ objectFit: 'cover' }}
                      />
                      <span className={styles.badge}>{item.type}</span>
                    </div>
                    <div className={styles.info}>
                      <span className={styles.name}>{item.title}</span>
                      {item.price ? (
                        <span className={styles.price}>€{item.price}</span>
                      ) : (
                        <span className={styles.meta}>{item.meta}</span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}
