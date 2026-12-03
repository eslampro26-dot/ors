'use client';

import { useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { useSettings, getPolicyText } from '@/hooks/useSettings';
import { getSocialMedia } from '@/lib/db';

const POLICY_FIELDS = {
  vision:            { arField: 'vision',            enField: 'visionEn',            msgKey: 'footer.visionBody' },
  goals:             { arField: 'goals',             enField: 'goalsEn',             msgKey: 'footer.goalsBody' },
  sustainability:    { arField: 'sustainability',    enField: 'sustainabilityEn',    msgKey: 'footer.sustainabilityBody' },
  staff:             { arField: 'staff',             enField: 'staffEn',             msgKey: 'footer.staffBody' },
  legalCompany:      { arField: 'legalCompany',      enField: 'legalCompanyEn',      msgKey: 'footer.legalCompanyBody' },
  legalCancellation: { arField: 'legalCancellation', enField: 'legalCancellationEn', msgKey: 'footer.legalCancellationBody' },
  dataProtection:    { arField: 'dataProtection',    enField: 'dataProtectionEn',    msgKey: 'footer.dataProtectionBody' },
};

export default function MainFooter() {
  const pathname = usePathname();
  const { locale, t } = useLanguage();
  const { settings: siteSettings } = useSettings();

  const [socialMedia, setSocialMedia] = useState({});
  const [modalConfig, setModalConfig] = useState({ isOpen: false, title: '', content: '' });

  // Load social media & contact info
  useEffect(() => {
    let isMounted = true;
    getSocialMedia()
      .then(data => {
        if (isMounted && data) setSocialMedia(data);
      })
      .catch(() => {});
    return () => { isMounted = false; };
  }, []);

  const whatsapp = siteSettings?.whatsapp || socialMedia?.whatsapp || '+20100000000';
  const emergencyPhone = siteSettings?.emergencyPhone || socialMedia?.emergencyPhone || '';
  const siteName = siteSettings?.siteName || 'ORLUXUS';

  const handleOpenContentModal = useCallback((type) => {
    const fields = POLICY_FIELDS[type];
    if (!fields) return;
    const title = t(`footer.${type}Title`);
    const content = getPolicyText(siteSettings, fields.arField, fields.enField, locale, t, fields.msgKey);
    setModalConfig({ isOpen: true, title, content });
  }, [locale, t, siteSettings]);

  // Hide on admin and agent dashboards
  if (pathname && (pathname.startsWith('/orluxus-management') || pathname.startsWith('/agent'))) {
    return null;
  }

  return (
    <>
      {/* ─── GLOBAL LUXURY COMPANY FOOTER ─── */}
      <footer style={{
        background: '#090d16',
        color: '#ffffff',
        padding: '4rem 0 2rem 0',
        borderTop: '2px solid rgba(251, 191, 36, 0.2)',
        marginTop: 'auto',
        position: 'relative',
        overflow: 'hidden',
        direction: locale === 'ar' ? 'rtl' : 'ltr'
      }}>
        <div className="container" style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '3rem',
          textAlign: locale === 'ar' ? 'right' : 'left',
          paddingBottom: '3rem',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          position: 'relative',
          zIndex: 2
        }}>

          {/* Column 1: About Us (من الشركة) */}
          <div>
            <h4 style={{ fontSize: '1rem', fontWeight: '700', color: '#ffffff', marginBottom: '1.2rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
              {t('footer.aboutUs')}
            </h4>
            <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', padding: 0, listStyle: 'none', margin: 0 }}>
              <li>
                <button onClick={() => handleOpenContentModal('vision')} className="footer-btn-link" style={{ background: 'none', border: 'none', padding: 0, color: 'rgba(255,255,255,0.6)', fontSize: 'var(--font-size-sm)', cursor: 'pointer', transition: 'color var(--transition-fast)' }}>
                  {t('footer.ourVision')}
                </button>
              </li>
              <li>
                <button onClick={() => handleOpenContentModal('goals')} className="footer-btn-link" style={{ background: 'none', border: 'none', padding: 0, color: 'rgba(255,255,255,0.6)', fontSize: 'var(--font-size-sm)', cursor: 'pointer', transition: 'color var(--transition-fast)' }}>
                  {t('footer.ourGoals')}
                </button>
              </li>
              <li>
                <button onClick={() => handleOpenContentModal('sustainability')} className="footer-btn-link" style={{ background: 'none', border: 'none', padding: 0, color: 'rgba(255,255,255,0.6)', fontSize: 'var(--font-size-sm)', cursor: 'pointer', transition: 'color var(--transition-fast)' }}>
                  {t('footer.sustainability')}
                </button>
              </li>
              <li>
                <button onClick={() => handleOpenContentModal('staff')} className="footer-btn-link" style={{ background: 'none', border: 'none', padding: 0, color: 'rgba(255,255,255,0.6)', fontSize: 'var(--font-size-sm)', cursor: 'pointer', transition: 'color var(--transition-fast)' }}>
                  {t('footer.ourStaff')}
                </button>
              </li>
            </ul>
          </div>

          {/* Column 2: Legal (قانوني) & Data Protection */}
          <div>
            <h4 style={{ fontSize: '1rem', fontWeight: '700', color: '#ffffff', marginBottom: '1.2rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
              {t('footer.legal')}
            </h4>
            <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', padding: 0, listStyle: 'none', margin: 0 }}>
              <li>
                <button onClick={() => handleOpenContentModal('legalCompany')} className="footer-btn-link" style={{ background: 'none', border: 'none', padding: 0, color: 'rgba(255,255,255,0.6)', fontSize: 'var(--font-size-sm)', cursor: 'pointer', transition: 'color var(--transition-fast)' }}>
                  {t('footer.companyLegalStatus')}
                </button>
              </li>
              <li>
                <button onClick={() => handleOpenContentModal('legalCancellation')} className="footer-btn-link" style={{ background: 'none', border: 'none', padding: 0, color: 'rgba(255,255,255,0.6)', fontSize: 'var(--font-size-sm)', cursor: 'pointer', transition: 'color var(--transition-fast)' }}>
                  {t('footer.cancellationPolicy')}
                </button>
              </li>
              <li>
                <button onClick={() => handleOpenContentModal('dataProtection')} className="footer-btn-link" style={{ background: 'none', border: 'none', padding: 0, color: 'rgba(255,255,255,0.6)', fontSize: 'var(--font-size-sm)', cursor: 'pointer', transition: 'color var(--transition-fast)' }}>
                  {t('footer.dataProtection')}
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Payment Methods */}
          <div>
            <h4 style={{ fontSize: '1rem', fontWeight: '700', color: '#ffffff', marginBottom: '1.2rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
              {t('footer.paymentMethods')}
            </h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '0.85rem', alignItems: 'center' }}>
              {/* VISA Badge */}
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#ffffff', color: '#1A1F71', borderRadius: '6px', padding: '4px 10px', fontWeight: '900', fontSize: '0.8rem', letterSpacing: '0.5px', boxShadow: '0 2px 6px rgba(0,0,0,0.25)', fontStyle: 'italic' }}>
                VISA
              </span>
              {/* Mastercard Badge */}
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#1e293b', color: '#ffffff', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '6px', padding: '4px 9px', fontWeight: '700', fontSize: '0.75rem', boxShadow: '0 2px 6px rgba(0,0,0,0.25)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                  <span style={{ width: '11px', height: '11px', borderRadius: '50%', background: '#EB001B', display: 'inline-block' }} />
                  <span style={{ width: '11px', height: '11px', borderRadius: '50%', background: '#F79E1B', display: 'inline-block', marginLeft: '-5px', opacity: 0.9 }} />
                </span>
                Mastercard
              </span>
              {/* Apple Pay Badge */}
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#000000', color: '#ffffff', border: '1px solid rgba(255,255,255,0.25)', borderRadius: '6px', padding: '4px 9px', fontWeight: '700', fontSize: '0.75rem', boxShadow: '0 2px 6px rgba(0,0,0,0.25)' }}>
                 Pay
              </span>
              {/* Google Pay Badge */}
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#ffffff', color: '#3c4043', borderRadius: '6px', padding: '4px 9px', fontWeight: '700', fontSize: '0.75rem', boxShadow: '0 2px 6px rgba(0,0,0,0.25)' }}>
                <span style={{ color: '#4285F4', fontWeight: '900' }}>G</span> Pay
              </span>
              {/* Bank Transfer Badge */}
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(201,162,39,0.16)', color: '#fbbf24', border: '1px solid rgba(201,162,39,0.45)', borderRadius: '6px', padding: '4px 9px', fontWeight: '700', fontSize: '0.75rem' }}>
                🏦 Bank Transfer
              </span>
            </div>
            <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: '12px', margin: 0, lineHeight: 1.6 }}>
              {t('footer.paymentMethodsDesc')}
            </p>
          </div>

          {/* Column 4: Contact Support (اتصل بالدعم) */}
          <div>
            <h4 style={{ fontSize: '1rem', fontWeight: '700', color: '#ffffff', marginBottom: '1.2rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
              {t('common.customSupport')}
            </h4>
            <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 'var(--font-size-sm)', marginBottom: '0.5rem' }}>
              {t('footer.contactEmail') ? t('footer.contactEmail').replace('{email}', socialMedia.email || 'info@orluxus.com') : `Contact us via email: ${socialMedia.email || 'info@orluxus.com'}`}
            </p>
            {/* Company Address with Google Maps link */}
            <a 
              href={siteSettings?.googleMapsUrl || "https://maps.app.goo.gl/7tsNKEHJ8cEBcR9Q6"} 
              target="_blank" 
              rel="noopener noreferrer"
              title="View on Google Maps"
              style={{
                color: 'rgba(255,255,255,0.7)',
                fontSize: '0.82rem',
                marginBottom: '1rem',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '6px',
                textDecoration: 'none',
                lineHeight: '1.4',
                transition: 'color 0.2s ease'
              }}
            >
              <span style={{ fontSize: '1rem', lineHeight: 1, flexShrink: 0 }}>📍</span>
              <span style={{ textDecoration: 'underline', textUnderlineOffset: '2px' }}>
                {siteSettings?.companyAddress || (locale === 'ar' ? 'الدور الثالث، عمارة 11، خلف بيتك، ش تقسيم طريق النصر - 111، الغردقة، البحر الأحمر' : '3rd Floor, Building 11, Behind Beitak, Taqseem Tareeq El Nasr St - 111, Hurghada, Red Sea')}
              </span>
            </a>

            {/* Tax Registration Number (البطاقة الضريبية) */}
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.82rem',
              color: 'rgba(255,255,255,0.85)',
              marginBottom: '1rem',
              background: 'rgba(212, 175, 55, 0.08)',
              border: '1px solid rgba(212, 175, 55, 0.25)',
              padding: '5px 12px',
              borderRadius: '6px'
            }}>
              <span>📜</span>
              <span>
                {locale === 'ar' ? 'رقم التسجيل الضريبي: ' : 'Tax Reg. No: '}
                <strong style={{ color: 'var(--gold-400)', fontFamily: 'monospace', letterSpacing: '0.5px' }}>
                  781-373-557
                </strong>
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'flex-start' }}>
              <a 
                href={`https://wa.me/${whatsapp.replace(/[^0-9]/g, '')}`} 
                target="_blank" 
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  background: '#10b981',
                  color: '#ffffff',
                  padding: '8px 18px',
                  borderRadius: '999px',
                  fontWeight: 'bold',
                  fontSize: '0.85rem',
                  textDecoration: 'none'
                }}
              >
                <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24" style={{ verticalAlign: 'middle' }}><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.247 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.313 1.592 5.528.002 10.026-4.495 10.028-10.024.001-2.678-1.043-5.197-2.939-7.094-1.896-1.897-4.417-2.94-7.098-2.94-5.529 0-10.026 4.497-10.028 10.026-.001 2.081.545 3.738 1.582 5.269l-.999 3.648 3.743-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.521.151-.174.2-.298.3-.497.099-.198.05-.372-.025-.521-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                <span style={{ marginInlineStart: '6px' }}>{t('common.whatsappBtn')}</span>
              </a>
              
              {emergencyPhone && (
                <a 
                  href={`tel:${emergencyPhone.replace(/[^0-9+]/g, '')}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    background: '#ef4444',
                    color: '#ffffff',
                    padding: '8px 18px',
                    borderRadius: '999px',
                    fontWeight: 'bold',
                    fontSize: '0.85rem',
                    textDecoration: 'none'
                  }}
                >
                  <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16" style={{ verticalAlign: 'middle' }}>
                    <path d="M3.654 1.328a.678.678 0 0 0-1.015-.063L1.605 2.3c-.483.484-.661 1.169-.45 1.77a17.568 17.568 0 0 0 4.168 6.608 17.569 17.569 0 0 0 6.608 4.168c.601.211 1.286.033 1.77-.45l1.034-1.034a.678.678 0 0 0-.063-1.015l-2.307-1.794a.678.678 0 0 0-.58-.122l-2.19.547a1.745 1.745 0 0 1-1.657-.459L5.482 8.062a1.745 1.745 0 0 1-.46-1.657l.548-2.19a.678.678 0 0 0-.122-.58L3.654 1.328z"/>
                  </svg>
                  <span style={{ marginInlineStart: '6px' }}>{t('common.emergency')}</span>
                </a>
              )}
            </div>
          </div>

          {/* Column 5: Follow Us (تابعنا) */}
          <div>
            <h4 style={{ fontSize: '1rem', fontWeight: '700', color: '#ffffff', marginBottom: '1.2rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
              {t('common.followUs')}
            </h4>
            <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 'var(--font-size-sm)', marginBottom: '1.2rem' }}>
              {t('common.followUsDesc')}
            </p>
            <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
              {socialMedia.facebook && (
                <a href={socialMedia.facebook} target="_blank" rel="noopener noreferrer" style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#ffffff',
                  transition: 'all 0.3s ease',
                  backdropFilter: 'blur(10px)'
                }} 
                className="social-btn">
                  <svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24"><path d="M9 8h-3v4h3v12h5v-12h3.642l.358-4h-4v-1.667c0-.955.192-1.333 1.115-1.333h2.885v-5h-3.808c-3.596 0-5.192 1.583-5.192 4.615v3.385z"/></svg>
                </a>
              )}
              {socialMedia.instagram && (
                <a href={socialMedia.instagram} target="_blank" rel="noopener noreferrer" style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#ffffff',
                  transition: 'all 0.3s ease',
                  backdropFilter: 'blur(10px)'
                }} 
                className="social-btn">
                  <svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
                </a>
              )}
              {socialMedia.tiktok && (
                <a href={socialMedia.tiktok} target="_blank" rel="noopener noreferrer" style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#ffffff',
                  transition: 'all 0.3s ease',
                  backdropFilter: 'blur(10px)'
                }} 
                className="social-btn">
                  <svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.02 1.59 4.23.95.83 2.19 1.34 3.48 1.47V9.7c-1.69-.17-3.24-.85-4.47-1.95v7.69c0 4.36-3.88 7.74-8.25 7.07-3.45-.53-6.05-3.61-5.95-7.11.16-3.87 3.65-6.85 7.52-6.22v4.06c-1.95-.51-4.04.53-4.52 2.5-.56 2.29.98 4.6 3.32 4.67 2.13.06 4.02-1.63 4.02-3.87.02-5.54.01-11.08.01-16.62z"/></svg>
                </a>
              )}
              {(socialMedia.email || 'info@orluxus.com') && (
                <a href={`mailto:${socialMedia.email || 'info@orluxus.com'}`} style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#ffffff',
                  transition: 'all 0.3s ease',
                  backdropFilter: 'blur(10px)'
                }} 
                className="social-btn">
                  <svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24"><path d="M0 3v18h24v-18h-24zm6.623 7.929l-4.623 5.712v-9.458l4.623 3.746zm-4.141-5.929h19.036l-9.518 7.713-9.518-7.713zm5.694 7.188l3.824 3.099 3.83-3.104 5.612 6.818h-18.905l5.639-6.813zm9.201-.735l4.623-3.746v9.458l-4.623-5.712z"/></svg>
                </a>
              )}
            </div>
          </div>

        </div>

        {/* Dynamic Copyright */}
        <div className="container" style={{
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
          marginTop: '2rem',
          fontSize: '0.78rem',
          color: 'rgba(255,255,255,0.4)',
          position: 'relative',
          zIndex: 2
        }}>
          <span>{t('footer.copyright', { year: new Date().getFullYear(), siteName })} • {locale === 'ar' ? 'س.ض: 781-373-557' : 'Tax ID: 781-373-557'}</span>
          <span>{t('common.designedBy')}</span>
        </div>
      </footer>

      {/* Policy Content Modal */}
      {modalConfig.isOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(10, 14, 23, 0.85)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          zIndex: 99999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem'
        }} onClick={() => setModalConfig({ ...modalConfig, isOpen: false })}>
          <div style={{
            background: 'var(--bg-secondary)',
            border: '2px solid var(--border-accent)',
            borderRadius: '20px',
            boxShadow: 'var(--shadow-xl), var(--shadow-glow-gold)',
            maxWidth: '680px',
            width: '100%',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            padding: '2rem',
            position: 'relative',
            textAlign: locale === 'ar' ? 'right' : 'left',
            animation: 'fadeInUp 0.3s ease-out'
          }} onClick={(e) => e.stopPropagation()}>
            {/* Close button */}
            <button 
              onClick={() => setModalConfig({ ...modalConfig, isOpen: false })}
              style={{
                position: 'absolute',
                top: '1.2rem',
                left: locale === 'ar' ? '1.2rem' : 'auto',
                right: locale === 'ar' ? 'auto' : '1.2rem',
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.2rem',
                fontWeight: 'bold',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                outline: 'none',
                zIndex: 10
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(251, 191, 36, 0.2)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
            >
              ✕
            </button>

            <h3 style={{
              color: 'var(--gold-400)',
              fontSize: '1.4rem',
              fontWeight: 'bold',
              marginBottom: '1rem',
              paddingRight: locale === 'ar' ? '0' : '40px',
              paddingLeft: locale === 'ar' ? '40px' : '0',
              fontFamily: 'var(--font-heading)',
              flexShrink: 0
            }}>
              {modalConfig.title}
            </h3>

            <div style={{
              color: 'var(--text-secondary)',
              fontSize: '0.95rem',
              lineHeight: '1.8',
              whiteSpace: 'pre-line',
              overflowY: 'auto',
              paddingRight: locale === 'ar' ? '0' : '8px',
              paddingLeft: locale === 'ar' ? '8px' : '0',
              flex: 1
            }}>
              {modalConfig.content}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
