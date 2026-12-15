'use client';

import { useMemo, useRef, useState } from 'react';
import NaturalImage from '@/components/NaturalImage';

// Mirrors the trip page's video presentation for packages: the same play button
// over the hero image and the same "Trip Videos" section, reading the fields the
// admin form already saves (videoUrl and videos). Nothing renders when a package
// has no video.
const VIDEO_LABELS = {
  ar: 'فيديوهات الرحلة',
  de: 'Reisevideos',
  fr: 'Vidéos du voyage',
  es: 'Videos del viaje',
  it: 'Video del viaggio',
  ru: 'Видео поездки',
  tr: 'Tur Videoları',
  zh: '旅行视频',
  ja: '旅行動画',
  en: 'Trip Videos',
};

function embedFor(url) {
  const clean = String(url || '').trim();
  if (!clean) return { embedUrl: null, raw: clean };
  if (clean.includes('youtube.com') || clean.includes('youtu.be')) {
    let id = '';
    if (clean.includes('youtu.be/')) id = clean.split('youtu.be/')[1]?.split('?')[0]?.split('&')[0];
    else if (clean.includes('watch')) {
      try { id = new URLSearchParams(clean.split('?')[1]).get('v') || ''; } catch (e) { id = ''; }
    } else if (clean.includes('embed/')) id = clean.split('embed/')[1]?.split('?')[0];
    else if (clean.includes('shorts/')) id = clean.split('shorts/')[1]?.split('?')[0];
    if (id && id.length >= 11) {
      const cleanId = id.substring(0, 11);
      return { embedUrl: `https://www.youtube-nocookie.com/embed/${cleanId}?rel=0&modestbranding=1&enablejsapi=1`, raw: `https://www.youtube.com/watch?v=${cleanId}` };
    }
  } else if (clean.includes('vimeo.com')) {
    const m = clean.match(/vimeo\.com\/(\d+)/);
    if (m) return { embedUrl: `https://player.vimeo.com/video/${m[1]}`, raw: clean };
  }
  return { embedUrl: null, raw: clean };
}

export default function PackageMedia({ image, name, videoUrl, videos, locale = 'en' }) {
  const sectionRef = useRef(null);
  const [open, setOpen] = useState(false);

  const list = useMemo(() => {
    const fromArray = Array.isArray(videos) ? videos.filter((v) => typeof v === 'string' && v.trim()) : [];
    if (fromArray.length > 0) return fromArray;
    return typeof videoUrl === 'string' && videoUrl.trim() ? [videoUrl] : [];
  }, [videoUrl, videos]);

  const hasVideo = list.length > 0;
  const label = VIDEO_LABELS[locale] || VIDEO_LABELS.en;

  const revealSection = () => {
    setOpen(true);
    if (sectionRef.current) {
      sectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <>
      {image ? (
        <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 10', background: 'var(--bg-tertiary)' }}>
          <NaturalImage src={image} alt={name} wrapStyle={{ height: '100%' }} style={{ height: '100%', objectFit: 'cover' }} />
          {hasVideo ? (
            <div
              data-prevent-nav="true"
              onClick={revealSection}
              style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              aria-label={label}
            >
              <div style={{ width: '52px', height: '52px', borderRadius: '50%', background: 'rgba(255,255,255,0.2)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid rgba(255,255,255,0.5)' }}>
                <span style={{ width: 0, height: 0, marginInlineStart: '4px', borderTop: '9px solid transparent', borderBottom: '9px solid transparent', borderInlineStart: '15px solid #fff' }} />
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {hasVideo ? (
        <div ref={sectionRef} id="package-videos" style={{ padding: open ? '20px 22px 0' : 0 }}>
          <h4 style={{ color: 'var(--gold-400)', fontSize: '0.82rem', fontWeight: '800', marginBottom: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
            🎬 {label}
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {list.map((url, index) => {
              const { embedUrl, raw } = embedFor(url);
              return (
                <div key={index} style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', borderRadius: '12px', overflow: 'hidden', background: '#000', border: '1px solid var(--border-subtle)', boxShadow: '0 4px 20px rgba(0,0,0,0.3)' }}>
                    {embedUrl ? (
                      <iframe
                        src={embedUrl}
                        style={{ width: '100%', height: '100%', border: 'none' }}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        title={`Video ${index + 1}`}
                        loading="lazy"
                      />
                    ) : (
                      <video src={raw} controls style={{ width: '100%', height: '100%' }} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </>
  );
}
