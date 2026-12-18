'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

// Served from our own domain as a pre-compressed WebP. The photo used to come
// from images.unsplash.com through the Next.js image optimizer, which meant a
// 626 KB download plus a serverless invocation before the hero could paint -
// and an external host that is slow or unreachable on some Egyptian networks.
const BG_IMAGES = ['/hero_bg.webp'];

export default function GlobalBackground() {
  const [currentImg, setCurrentImg] = useState(BG_IMAGES[0]);
  const [nextImg, setNextImg] = useState(null);
  const [showNext, setShowNext] = useState(false);
  const indexRef = useRef(0);
  const isMounted = useRef(true);

  const rotateImage = useCallback(() => {
    const nextIdx = (indexRef.current + 1) % BG_IMAGES.length;
    const nextSrc = BG_IMAGES[nextIdx];

    if (!isMounted.current) return;

    indexRef.current = nextIdx;
    setNextImg(nextSrc);
    setTimeout(() => {
      if (!isMounted.current) return;
      setShowNext(true);
    }, 50);

    setTimeout(() => {
      if (!isMounted.current) return;
      setCurrentImg(nextSrc);
      setNextImg(null);
      setShowNext(false);
    }, 2600);
  }, []);

  useEffect(() => {
    isMounted.current = true;
    const isHome =
      window.location.pathname === '/' ||
      window.location.pathname === '/ar' ||
      window.location.pathname === '/en';
    if (!isHome) return;

    const interval = setInterval(rotateImage, 10000);
    return () => {
      isMounted.current = false;
      clearInterval(interval);
    };
  }, [rotateImage]);

  return (
    <div className="global-bg-container">
      {/* Hero photo: a plain <img> served from our own domain, preloaded in the head */}
      <div className="global-bg-slide active">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={currentImg}
          alt="ORLUXUS Hero Experience"
          fetchPriority="high"
          decoding="async"
          srcSet="/hero_bg-960.webp 960w, /hero_bg.webp 1400w"
          sizes="100vw"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center' }}
        />
      </div>

      {/* Next image for smooth cross-fade */}
      {nextImg && (
        <div className={`global-bg-slide${showNext ? ' active' : ''}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={nextImg}
            alt="ORLUXUS Luxury Destination"
            decoding="async"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center' }}
          />
        </div>
      )}

      <div className="global-bg-overlay" />

      <style jsx global>{`
        .global-bg-container {
          position: fixed;
          inset: 0;
          width: 100vw;
          height: 100vh;
          z-index: -100;
          overflow: hidden;
          pointer-events: none;
          background-color: var(--bg-primary);
        }

        .global-bg-slide {
          position: absolute;
          inset: -2%;
          opacity: 0;
          pointer-events: none;
          transform: scale(1.02);
          transition: opacity 2.5s ease-in-out, transform 10s linear;
          will-change: opacity, transform;
        }

        .global-bg-slide.active {
          opacity: 0.22;
          transform: scale(1.06);
        }

        [data-theme="dark"] .global-bg-slide.active {
          opacity: 0.13;
        }

        .global-bg-overlay {
          position: absolute;
          inset: 0;
          background: radial-gradient(
            circle at 50% 50%,
            transparent 40%,
            var(--bg-primary) 100%
          );
          pointer-events: none;
        }
      `}</style>
    </div>
  );
}
