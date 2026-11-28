'use client';

import { useState, useEffect, Suspense } from 'react';
import Navbar from '@/components/navigation/Navbar';
import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import { useSettings } from '@/hooks/useSettings';
import { useSearchParams } from 'next/navigation';

const STATUS_COLORS = {
  confirmed: '#10b981', pending: '#f59e0b', cancelled: '#ef4444', completed: '#6366f1',
};
const STATUS_BG = {
  confirmed: '#ecfdf5', pending: '#fef3c7', cancelled: '#fef2f2', completed: '#eef2ff',
};

function BookingConfirmationContent() {
  const { locale, t, isReady } = useLanguage();
  const { settings } = useSettings();
  const searchParams = useSearchParams();
  const urlRef = searchParams.get('ref') || searchParams.get('orderId') || '';
  const sessionId = searchParams.get('session_id') || '';

  const emergencyPhone = settings?.emergencyPhone || '+201038820014';
  const whatsappPhone = settings?.whatsapp || '+201038820019';

  const [refInput, setRefInput] = useState(urlRef);
  const [loading, setLoading] = useState(false);
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');

  const isAr = locale === 'ar';

  const lookupRef = async (targetRef) => {
    if (!targetRef) return;
    setLoading(true);
    setError('');
    setBooking(null);
    try {
      const res = await fetch('/api/booking-lookup?ref=' + encodeURIComponent(targetRef));
      const data = await res.json();
      if (!res.ok) { 
        setError(data.error || t('booking.notFound')); 
      } else { 
        setBooking(data); 
      }
    } catch { 
      setError(t('booking.notFound')); 
    } finally { 
      setLoading(false); 
    }
  };

  useEffect(() => {
    const handleInit = async () => {
      if (sessionId) {
        try {
          await fetch('/api/xpay/webhook?session_id=' + encodeURIComponent(sessionId));
        } catch (e) {
          console.error('Error verifying XPay session:', e);
        }
      }
      if (urlRef) {
        setRefInput(urlRef);
        lookupRef(urlRef);
      }
    };
    handleInit();
  }, [urlRef, sessionId]);

  const handleSearch = (e) => {
    e.preventDefault();
    const ref = refInput.trim();
    if (!ref) return;
    lookupRef(ref);
  };

  if (!isReady) {
    return (
      <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div>Loading...</div>
      </main>
    );
  }

  const statusKey = (booking?.status || 'pending').toLowerCase();
  
  const getStatusLabel = (status) => {
    const key = (status || 'pending').toLowerCase();
    if (key === 'confirmed') return t('booking.statusConfirmed');
    if (key === 'pending') return t('booking.statusPending');
    if (key === 'cancelled') return t('booking.statusCancelled');
    if (key === 'completed') return t('booking.statusCompleted');
    return status?.toUpperCase() || '';
  };

  const getPayMethodLabel = (type) => {
    if (type === 'bank_transfer') return t('booking.payBankTransfer');
    if (type === 'onsite') return t('booking.payOnsite');
    if (type === 'card') return 'Dafah Credit Card';
    return type?.toUpperCase() || '—';
  };

  const statusLabel = getStatusLabel(booking?.status);
  const payLabel = getPayMethodLabel(booking?.paymentType);

  const finalAmt = Number(booking?.amount || booking?.finalAmount || 0) || 0;
  const originalAmt = Number(booking?.originalAmount || finalAmt) || 0;
  const discountAmt = Number(booking?.discountAmount || 0) || 0;
  const adultPriceVal = Number(booking?.adultPrice) || 0;
  const childPriceVal = Number(booking?.childPrice) || 0;
  const infantPriceVal = Number(booking?.infantPrice) || 0;
  const numAdults = Number(booking?.travelers || 1);
  const numChildren = Number(booking?.children || 0);
  const numInfants = Number(booking?.infants || 0);

  const totalTravelers = numAdults + numChildren + numInfants;
  const travelersDisplay = totalTravelers > numAdults
    ? (locale === 'ar' 
        ? `${totalTravelers} أشخاص (${numAdults} كبار${numChildren > 0 ? `، ${numChildren} أطفال` : ''}${numInfants > 0 ? `، ${numInfants} رضع` : ''})`
        : locale === 'de'
        ? `${totalTravelers} Personen (${numAdults} Erwachsene${numChildren > 0 ? `, ${numChildren} Kinder` : ''}${numInfants > 0 ? `, ${numInfants} Kleinkinder` : ''})`
        : `${totalTravelers} Persons (${numAdults} Adults${numChildren > 0 ? `, ${numChildren} Child(ren)` : ''}${numInfants > 0 ? `, ${numInfants} Infant(s)` : ''})`)
    : `${numAdults} ${t('booking.persons')}`;

  const rows = booking ? [
    { label: t('booking.customer') || 'Customer Name', value: booking.customerName || booking.customer || '—' },
    { label: t('booking.service') || 'Service', value: booking.service || '—' },
    { label: isAr ? 'المدينة / الوجهة' : 'City / Destination', value: booking.city || '—' },
    { label: t('booking.date') || 'Scheduled Date', value: booking.date || '—' },
    { label: t('booking.travelers') || 'Travelers', value: travelersDisplay },
    { label: t('booking.amount') || 'Total Amount', value: '€' + finalAmt.toFixed(2) },
    { label: t('booking.payStatus') || 'Payment Status', value: statusLabel },
    { label: t('booking.payMethod') || 'Payment Method', value: payLabel },
    ...(booking.email ? [{ label: isAr ? 'البريد الإلكتروني' : 'Email Address', value: booking.email }] : []),
    ...(booking.phone ? [{ label: isAr ? 'رقم الهاتف' : 'Contact Phone', value: booking.phone }] : []),
    ...(booking.whatsapp ? [{ label: 'WhatsApp', value: booking.whatsapp }] : []),
    ...(booking.pickupLocation || booking.pickup ? [{ label: t('booking.pickup') || 'Pickup Location', value: booking.pickupLocation || booking.pickup }] : []),
    ...(booking.agentName && booking.agentName !== 'مباشر (بدون وكيل)' && booking.agentName !== 'مباشر' && booking.agentName !== 'Direct (No Agent)' && booking.agentName !== 'Direct'
      ? [{ label: t('booking.agent') || 'Agent', value: (booking.promoCode || booking.agentId || '—').toUpperCase() }]
      : []),
    ...(booking.promoCode && (!booking.agentId || booking.agentId === '') ? [{ label: isAr ? 'كود الخصم' : 'Promo Code', value: booking.promoCode }] : []),
    ...(booking.extras ? [{ label: isAr ? 'الخدمات الإضافية' : 'Add-ons / Extras', value: booking.extras, fullWidth: true }] : []),
    ...(booking.specialRequests ? [{ label: t('booking.specialRequests') || 'Special Requests / Notes', value: booking.specialRequests, fullWidth: true }] : []),
  ] : [];

  const statusEmoji = { confirmed: '✅', pending: '⏳', cancelled: '❌', completed: '✔️' }[statusKey] || '📋';

  return (
    <main style={{ minHeight: '100vh', paddingBottom: '5rem', background: 'transparent' }}>
      <Navbar />

      <div style={{
        paddingTop: 'calc(var(--nav-height) + 4rem)',
        paddingBottom: '3rem',
        textAlign: 'center',
        background: 'linear-gradient(180deg, rgba(180,83,9,0.06) 0%, transparent 100%)',
        borderBottom: '1px solid var(--border-subtle)',
      }}>
        <div className="container animate-fade-in-up" style={{ maxWidth: '680px' }}>
          <div style={{
            width: '72px', height: '72px', borderRadius: '50%',
            background: 'linear-gradient(135deg, #b45309, #c9a227)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 1.5rem auto', boxShadow: '0 8px 30px rgba(180,83,9,0.25)',
            fontSize: '2rem',
          }}>🔑</div>
          <h1 className="section-title" style={{ marginBottom: '0.75rem', fontSize: '2.2rem' }}>{t('booking.pageTitle')}</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', lineHeight: '1.6', maxWidth: '500px', margin: '0 auto' }}>{t('booking.subtitle')}</p>
        </div>
      </div>

      <div className="container animate-fade-in-up" style={{ maxWidth: '780px', paddingTop: '3rem' }}>
        <form onSubmit={handleSearch} style={{ marginBottom: '2.5rem' }}>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <input
              type="text" value={refInput}
              onChange={e => setRefInput(e.target.value)}
              placeholder={t('booking.placeholder')}
              style={{
                flex: 1, minWidth: '200px', padding: '0.9rem 1.2rem',
                borderRadius: '9999px', border: '1.5px solid var(--border-medium)',
                background: 'var(--bg-secondary)', color: 'var(--text-primary)',
                fontSize: '1rem', fontFamily: 'var(--font-en)', outline: 'none',
                textAlign: isAr ? 'right' : 'left',
              }}
              autoComplete="off" spellCheck="false"
            />
            <button type="submit" disabled={loading} className="btn btn-primary"
              style={{ padding: '0.9rem 1.8rem', fontSize: '0.95rem', borderRadius: '9999px', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1 }}>
              {loading ? '⏳' : t('booking.searchBtn')}
            </button>
          </div>
        </form>

        {error && (
          <div className="glass-card animate-fade-in-up" style={{ padding: '1.2rem 1.5rem', border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.05)', borderRadius: '12px', textAlign: 'center', color: '#ef4444', marginBottom: '2rem' }}>
            {error}
          </div>
        )}

        {booking && (
          <>
            <style dangerouslySetInnerHTML={{ __html: `
              @media print {
                @page { size: A4 portrait; margin: 8mm; }
                body { background: #ffffff !important; color: #0f172a !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                .hide-print, nav, footer, button { display: none !important; }
                #confirmation-sheet { border: none !important; box-shadow: none !important; padding: 0 !important; margin: 0 !important; width: 100% !important; max-width: 100% !important; page-break-inside: avoid !important; }
                #confirmation-sheet * { font-family: var(--font-en), var(--font-ar), sans-serif !important; }
              }
            ` }} />

            <div id="confirmation-sheet" className="glass-card animate-scale-in" style={{
              padding: '2rem 2.5rem', background: '#ffffff', color: '#0f172a',
              borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: 'var(--shadow-xl)',
              maxWidth: '100%', margin: '0 auto', width: '100%'
            }}>
              {/* Invoice Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem', paddingBottom: '1.2rem', borderBottom: '2px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div>
                    <h2 style={{ fontSize: '1.8rem', fontWeight: '900', color: '#d97706', margin: 0, letterSpacing: '2px', fontFamily: 'var(--font-en)' }}>ORLUXUS</h2>
                    <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: '700', display: 'block' }}>MARKETING &amp; TOURISM AGENCY</span>
                    <span style={{ fontSize: '0.75rem', color: '#334155', display: 'block', marginTop: '2px' }}>
                      📍 <a href="https://maps.app.goo.gl/7tsNKEHJ8cEBcR9Q6" target="_blank" rel="noopener noreferrer" style={{ color: '#0284c7', textDecoration: 'underline' }}>Taksim El-Nasr, Hurghada 1, Red Sea Governorate 1966533</a>
                    </span>
                  </div>
                </div>
                <div style={{ textAlign: isAr ? 'left' : 'right' }}>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '2px', textTransform: 'uppercase', fontWeight: 'bold' }}>{t('booking.ref')}</div>
                  <div style={{ fontFamily: 'var(--font-en)', fontWeight: '900', fontSize: '1.15rem', color: '#0f172a', letterSpacing: '1px' }}>{booking.ref}</div>
                </div>
              </div>

              {/* Status Header */}
              <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                <span style={{
                  display: 'inline-block', padding: '0.4rem 1.8rem', borderRadius: '9999px',
                  fontWeight: '800', fontSize: '0.95rem', letterSpacing: '1px',
                  color: STATUS_COLORS[statusKey] || '#64748b',
                  background: STATUS_BG[statusKey] || '#f8fafc',
                  border: '1.5px solid ' + (STATUS_COLORS[statusKey] || '#e2e8f0'),
                }}>
                  {statusLabel}
                </span>
              </div>

              {/* Data Table */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.8rem', marginBottom: '1.5rem' }}>
                {rows.map(({ label, value, fullWidth }, i) => (
                  <div key={i} style={{
                    background: fullWidth ? '#fff7ed' : '#f8fafc',
                    borderRadius: '8px',
                    padding: '0.75rem 1rem',
                    border: fullWidth ? '1px solid #fed7aa' : '1px solid #e2e8f0',
                    textAlign: isAr ? 'right' : 'left',
                    ...(fullWidth ? { gridColumn: '1 / -1' } : {})
                  }}>
                    <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '3px', fontWeight: 'bold' }}>
                      {label}
                    </div>
                    <div style={{ fontWeight: fullWidth ? '500' : '700', color: '#0f172a', fontSize: '0.92rem', wordBreak: 'break-word', lineHeight: '1.4' }}>{value || '—'}</div>
                  </div>
                ))}
              </div>

              {/* Price Breakdown Table */}
              {(finalAmt > 0 || originalAmt > 0 || adultPriceVal > 0 || childPriceVal > 0 || infantPriceVal > 0) && (() => {
                const effectiveAdultPrice = adultPriceVal > 0 
                  ? adultPriceVal 
                  : (numAdults > 0 ? Math.max(0, originalAmt - (numChildren * childPriceVal) - (numInfants * infantPriceVal)) / numAdults : 0);

                return (
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h4 style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '1.5px', fontWeight: 'bold', margin: '0 0 0.6rem', textAlign: isAr ? 'right' : 'left' }}>
                      💰 {isAr ? 'تفاصيل الحساب والفاتورة' : 'Price Breakdown & Invoice Summary'}
                    </h4>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem', border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '10px 12px', textAlign: isAr ? 'right' : 'left', color: '#64748b', fontWeight: '700', fontSize: '0.75rem', textTransform: 'uppercase' }}>Service</th>
                          <th style={{ padding: '10px 12px', textAlign: 'center', color: '#64748b', fontWeight: '700', fontSize: '0.75rem' }}>Qty</th>
                          <th style={{ padding: '10px 12px', textAlign: 'right', color: '#64748b', fontWeight: '700', fontSize: '0.75rem' }}>Rate</th>
                          <th style={{ padding: '10px 12px', textAlign: 'right', color: '#64748b', fontWeight: '700', fontSize: '0.75rem' }}>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '10px 12px', fontWeight: '600', color: '#0f172a' }}>{booking.service} (Adults)</td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', color: '#475569' }}>{numAdults}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>€{effectiveAdultPrice.toFixed(2)}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>€{(numAdults * effectiveAdultPrice).toFixed(2)}</td>
                        </tr>
                      {numChildren > 0 && (
                        <tr style={{ borderBottom: '1px solid #f1f5f9', background: '#f8f9fa' }}>
                          <td style={{ padding: '10px 12px', fontWeight: '600', color: '#0f172a' }}>Children (2-12 yrs)</td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', color: '#475569' }}>{numChildren}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>€{childPriceVal.toFixed(2)}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>€{(numChildren * childPriceVal).toFixed(2)}</td>
                        </tr>
                      )}
                      {numInfants > 0 && (
                        <tr style={{ borderBottom: '1px solid #f1f5f9', background: '#f8f9fa' }}>
                          <td style={{ padding: '10px 12px', fontWeight: '600', color: '#0f172a' }}>Infants (under 2)</td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', color: '#475569' }}>{numInfants}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>€{infantPriceVal.toFixed(2)}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>€{(numInfants * infantPriceVal).toFixed(2)}</td>
                        </tr>
                      )}
                      {booking.extrasDetails && Array.isArray(booking.extrasDetails) && booking.extrasDetails.length > 0 ? (
                        booking.extrasDetails.map((item, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', background: '#fafafb' }}>
                            <td style={{ padding: '10px 12px', fontWeight: '600', color: '#0f172a' }}>
                              🎁 {isAr ? (item.nameAr || item.name) : locale === 'de' ? (item.nameDe || item.nameEn || item.name) : (item.nameEn || item.name)}
                            </td>
                            <td style={{ padding: '10px 12px', textAlign: 'center', color: '#475569' }}>{item.qty || 1}</td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>€{Number(item.rate || item.total || 0).toFixed(2)}</td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>€{Number(item.total || item.rate || 0).toFixed(2)}</td>
                          </tr>
                        ))
                      ) : (booking.extras && (() => {
                        const adultsRowTotal = numAdults * effectiveAdultPrice;
                        const childrenRowTotal = numChildren * (childPriceVal || 0);
                        const infantsRowTotal = numInfants * (infantPriceVal || 0);
                        const baseAndPaxTotal = adultsRowTotal + childrenRowTotal + infantsRowTotal;
                        const extrasCost = Math.max(0, originalAmt - baseAndPaxTotal);

                        return (
                          <tr style={{ borderBottom: '1px solid #f1f5f9', background: '#fafafb' }}>
                            <td style={{ padding: '10px 12px', fontWeight: '600', color: '#0f172a' }}>🎁 Add-ons: {booking.extras}</td>
                            <td style={{ padding: '10px 12px', textAlign: 'center', color: '#475569' }}>1</td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>{extrasCost > 0 ? `€${extrasCost.toFixed(2)}` : '—'}</td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>{extrasCost > 0 ? `€${extrasCost.toFixed(2)}` : 'Included'}</td>
                          </tr>
                        );
                      })())}
                      {discountAmt > 0 && (
                        <tr style={{ borderBottom: '1px solid #f1f5f9', background: '#fef2f2' }}>
                          <td colSpan={3} style={{ padding: '10px 12px', color: '#dc2626', fontWeight: '600' }}>🏷 Promo Discount {booking.promoCode ? `(${booking.promoCode})` : ''}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', color: '#dc2626', fontWeight: '700' }}>-€{discountAmt.toFixed(2)}</td>
                        </tr>
                      )}
                      <tr style={{ background: '#0f172a' }}>
                        <td colSpan={3} style={{ padding: '12px', fontWeight: '800', color: '#c9a227', fontSize: '0.9rem' }}>Total</td>
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: '900', color: '#c9a227', fontSize: '1.1rem' }}>€{finalAmt.toFixed(2)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )})()}

              {/* Comprehensive Legal Contract & Digital Signature Agreement */}
              <div style={{ border: '1.5px solid #d97706', borderRadius: '10px', padding: '1.5rem', marginBottom: '1.5rem', background: '#fffbeb', color: '#0f172a' }}>
                <div style={{ textAlign: 'center', borderBottom: '1px solid #fde68a', paddingBottom: '10px', marginBottom: '12px' }}>
                  <h4 style={{ margin: '0 0 4px', fontSize: '1rem', color: '#92400e', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: '900' }}>
                    {isAr ? '⚖️ اتفاقية خدمات التسويق والوساطة السياحية وتوثيق التوقيع الإلكتروني' : '⚖️ Integrated Tourism Brokerage Agreement & Electronic Signature Record'}
                  </h4>
                  <div style={{ fontSize: '0.75rem', color: '#b45309', fontWeight: 'bold' }}>
                    {isAr ? 'ORLUXUS MARKETING & BRANDING' : 'OFFICIALLY EXECUTED DIGITAL CONTRACT — LAW NO. 15 OF 2004'}
                  </div>
                </div>

                {/* Parties Details */}
                <div style={{ fontSize: '0.8rem', background: '#ffffff', border: '1px solid #fde68a', borderRadius: '6px', padding: '10px', marginBottom: '12px', lineHeight: '1.6' }}>
                  {isAr ? (
                    <>
                      <div><strong>الطرف الأول:</strong> شركة أورلوكسوس للتسويق والوساطة السياحية (ORLUXUS MARKETING &amp; BRANDING) — المقر: Taksim El-Nasr, Hurghada 1, Red Sea Governorate 1966533.</div>
                      <div><strong>الطرف الثاني (العميل):</strong> {booking.customerName || booking.customer} {booking.email ? `(${booking.email})` : ''} {booking.phone ? `— الهاتف: ${booking.phone}` : ''}.</div>
                    </>
                  ) : (
                    <>
                      <div><strong>First Party (Company):</strong> ORLUXUS MARKETING &amp; BRANDING — Registered Address: Taksim El-Nasr, Hurghada 1, Red Sea Governorate 1966533, Egypt.</div>
                      <div><strong>Second Party (Client):</strong> {booking.customerName || booking.customer} {booking.email ? `(${booking.email})` : ''} {booking.phone ? `— Phone: ${booking.phone}` : ''}.</div>
                    </>
                  )}
                </div>

                {/* Electronic Signature Record */}
                <div style={{ background: '#ffffff', borderRadius: '8px', padding: '12px 14px', border: '1.5px solid #d97706', marginBottom: '12px', fontSize: '0.82rem' }}>
                  <div style={{ fontWeight: 'bold', color: '#92400e', marginBottom: '8px', fontSize: '0.85rem' }}>
                    {isAr ? '📝 تفاصيل التوقيع الإلكتروني المعتمد:' : '📝 Verified Digital Signature & Consent Record:'}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px' }}>
                    <div><span style={{ color: '#64748b' }}>{isAr ? 'اسم الموقع:' : 'Signatory Full Name:'}</span> <strong>{booking.customerName || booking.customer}</strong></div>
                    <div><span style={{ color: '#64748b' }}>{isAr ? 'البريد الإلكتروني:' : 'Verified Email:'}</span> <strong>{booking.email || '—'}</strong></div>
                    <div>
                      <span style={{ color: '#64748b' }}>{isAr ? 'تاريخ ووقت التوقيع:' : 'Signature Timestamp:'}</span>{' '}
                      <strong>
                        {(() => {
                          try {
                            const dateObj = booking.createdAt?.seconds ? new Date(booking.createdAt.seconds * 1000) : new Date(booking.createdAt || Date.now());
                            return isNaN(dateObj.getTime()) ? '—' : dateObj.toLocaleString(isAr ? 'ar-EG' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
                          } catch {
                            return '—';
                          }
                        })()}
                      </strong>
                    </div>
                    <div><span style={{ color: '#64748b' }}>{isAr ? 'رقم المرجع والمعاملة:' : 'Reference / TX:'}</span> <strong style={{ color: '#d97706' }}>#{booking.ref}</strong></div>
                  </div>
                  <div style={{ marginTop: '8px', paddingTop: '6px', borderTop: '1px dashed #e2e8f0', color: '#15803d', fontWeight: 'bold', fontSize: '0.78rem' }}>
                    {isAr
                      ? '✓ توقيع إلكتروني ملزم ونافذ قانوناً بموجب المادة (14) من قانون التوقيع الإلكتروني المصري رقم 15 لسنة 2004.'
                      : '✓ Legally binding electronic signature under Egyptian Electronic Signature Law No. 15 of 2004 (Article 14).'}
                  </div>
                </div>

                {/* Full Contract Articles */}
                <div style={{ fontSize: '0.76rem', color: '#475569', lineHeight: '1.7', textAlign: 'justify' }}>
                  {isAr ? (
                    <>
                      <p style={{ margin: '0 0 6px 0' }}>
                        <strong>المادة (1) - طبيعة عمل الشركة:</strong> تقر الشركة بأنها منصة تسويق إلكتروني وعلامة تجارية تعمل كوسيط تنظيمي ومسوق للخدمات السياحية والترفيهية بين العملاء ومقدمي الخدمات المرخصين، وتتولى تنظيم الحجوزات والمتابعة وخدمة العملاء.
                      </p>
                      <p style={{ margin: '0 0 6px 0' }}>
                        <strong>المادة (2) - الموافقة الإلكترونية ونفاذ العقد:</strong> بموجب النقر على زر الموافقة وإتمام الحجز والدفع، يُعد ذلك رضاءً وتوقيعاً إلكترونياً صحيحاً ونافذاً ومنتجاً لكافة آثاره القانونية طبقاً لأحكام قانون التوقيع الإلكتروني المصري رقم 15 لسنة 2004 ولا يجوز إنكار حجيته.
                      </p>
                      <p style={{ margin: '0 0 6px 0' }}>
                        <strong>المادة (3) - سياسة الإلغاء والاسترداد:</strong> يخضع الإلغاء والاسترداد للشروط المعلنة عند الحجز، ويتاح الإلغاء المجاني حتى 48 ساعة قبل موعد انطلاق الرحلة طبقاً لأحكام قانون حماية المستهلك رقم 181 لسنة 2018.
                      </p>
                      <p style={{ margin: '0 0 6px 0' }}>
                        <strong>المادة (4) - إقرار المخاطر والسلامة الشخصية:</strong> يقر العميل بعلمه بطبيعة الأنشطة والرحلات، والتزامه الكامل بتعليمات السلامة الصادرة عن المرشدين والمشرفين ومشاركته بمسؤوليته الشخصية.
                      </p>
                      <p style={{ margin: '0 0 6px 0' }}>
                        <strong>المادة (5) - حماية البيانات والخصوصية:</strong> تلتزم الشركة بجمع ومعالجة بيانات العميل في نطاق تنفيذ الحجز وتقديم الخدمة فقط وبأعلى معايير الأمان طبقاً لقانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020.
                      </p>
                      <p style={{ margin: '0 0 8px 0' }}>
                        <strong>المادة (6) - القانون الواجب التطبيق:</strong> تخضع هذه الاتفاقية وتفسر وفقاً لأحكام القوانين السارية في جمهورية مصر العربية، وتختص محاكم القاهرة بفض أي نزاع قد ينشأ عنها في حال تعذر الحل الودي.
                      </p>
                    </>
                  ) : (
                    <>
                      <p style={{ margin: '0 0 6px 0' }}>
                        <strong>Article (1) - Nature of the Company &amp; Scope:</strong> ORLUXUS operates as an electronic marketing platform and organizational broker connecting clients with authorized professional excursion and tour operators.
                      </p>
                      <p style={{ margin: '0 0 6px 0' }}>
                        <strong>Article (2) - Electronic Consent &amp; Binding Effect:</strong> Client consent via digital booking submission constitutes a valid and binding electronic signature under Egyptian Electronic Signature Law No. 15 of 2004 (Article 14).
                      </p>
                      <p style={{ margin: '0 0 6px 0' }}>
                        <strong>Article (3) - Cancellation &amp; Refund Policy:</strong> Free cancellation is granted up to 48 hours prior to the scheduled excursion date in full compliance with Egyptian Consumer Protection Law No. 181 of 2018.
                      </p>
                      <p style={{ margin: '0 0 6px 0' }}>
                        <strong>Article (4) - Safety &amp; Assumption of Risk:</strong> The traveler undertakes to follow all safety guidance from instructors and tour guides and participates under personal responsibility.
                      </p>
                      <p style={{ margin: '0 0 6px 0' }}>
                        <strong>Article (5) - Personal Data Protection:</strong> Personal data is securely processed strictly for reservation fulfillment under Egyptian Personal Data Protection Law No. 151 of 2020.
                      </p>
                      <p style={{ margin: '0 0 8px 0' }}>
                        <strong>Article (6) - Governing Law &amp; Jurisdiction:</strong> This Agreement is governed by the applicable laws of the Arab Republic of Egypt.
                      </p>
                      <p style={{ margin: '6px 0 0 0', paddingTop: '6px', borderTop: '1px dashed #fde68a', fontSize: '0.72rem', color: '#92400e', fontStyle: 'italic' }}>
                        * Note: This Agreement is prepared in the Arabic language. In the event of a translation into any other language, the Arabic version shall prevail in any conflict or dispute. (تكون النسخة العربية هي السائدة عند أي نزاع).
                      </p>
                    </>
                  )}
                </div>

                {/* Signatures Row */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #fde68a', fontSize: '0.8rem' }}>
                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>{isAr ? 'توقيع الطرف الأول:' : 'First Party Signature:'}</span>
                    <strong style={{ color: '#92400e' }}>ORLUXUS MARKETING &amp; BRANDING</strong>
                  </div>
                  <div style={{ textAlign: isAr ? 'left' : 'right' }}>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>{isAr ? 'توقيع الطرف الثاني (العميل):' : 'Second Party Digital Signature:'}</span>
                    <strong style={{ color: '#15803d' }}>✓ {booking.customerName || booking.customer} [{isAr ? 'توقيع رقمي موثق' : 'Digitally Verified'}]</strong>
                  </div>
                </div>

                {/* Emergency Contact Information */}
                <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed #fde68a', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '0.75rem', color: '#92400e', fontWeight: 'bold' }}>
                  <span>24/7 Emergency Hotline: {emergencyPhone}</span>
                  <span>WhatsApp: {whatsappPhone}</span>
                </div>
              </div>

              <div style={{ textAlign: 'center', paddingTop: '0.8rem', borderTop: '1px dashed #e2e8f0', fontSize: '0.78rem', color: '#64748b', fontWeight: 'bold' }}>
                {t('booking.thankYou') || 'Thank you for choosing ORLUXUS. We wish you an unforgettable journey!'}
              </div>
            </div>
          </>
        )}

        {booking && (
          <div className="hide-print" style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginTop: '2rem', flexWrap: 'wrap' }}>
            <button onClick={() => window.print()} className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.8rem 1.8rem', cursor: 'pointer' }}>
              {t('booking.printBtn')}
            </button>
            <Link href="/" className="btn btn-secondary" style={{ padding: '0.8rem 1.8rem' }}>{t('booking.homeBtn')}</Link>
          </div>
        )}

        {!booking && !error && (
          <div style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem', marginTop: '0.5rem' }}>
            💡 {t('booking.hint')}
          </div>
        )}
      </div>

      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          html, body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .hide-print, nav, header, footer, .water-bg-pattern {
            display: none !important;
          }
          #confirmation-sheet {
            box-shadow: none !important;
            border: 1px solid #cbd5e1 !important;
            max-width: 100% !important;
            margin: 0 auto !important;
            padding: 1.5rem !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>
    </main>
  );
}

export default function BookingConfirmationPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}>Loading booking details...</div>}>
      <BookingConfirmationContent />
    </Suspense>
  );
}
