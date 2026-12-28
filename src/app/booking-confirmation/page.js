'use client';

import { useState, useEffect, Suspense } from 'react';
import Navbar from '@/components/navigation/Navbar';
import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import { useCurrency } from '@/context/CurrencyContext';
import { useSettings } from '@/hooks/useSettings';
import { cities, getLocalizedCity } from '@/lib/data';
import { useSearchParams } from 'next/navigation';

const STATUS_COLORS = {
  confirmed: '#10b981', pending: '#f59e0b', cancelled: '#ef4444', completed: '#6366f1',
};
const STATUS_BG = {
  confirmed: '#ecfdf5', pending: '#fef3c7', cancelled: '#fef2f2', completed: '#eef2ff',
};

function BookingConfirmationContent() {
  // Prices print in the currency the guest picked, at the admin's rates.
  const { format } = useCurrency();
  const { locale, t, isReady } = useLanguage();
  const { settings } = useSettings();
  const searchParams = useSearchParams();
  const urlRef = searchParams.get('ref') || searchParams.get('orderId') || '';
  const sessionId = searchParams.get('session_id') || '';

  const emergencyPhone = settings?.emergencyPhone || '+201038820014';
  const whatsappPhone = settings?.whatsapp || '+201038820019';

  const [refInput, setRefInput] = useState('');
  const [contactInput, setContactInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [booking, setBooking] = useState(null);
  const [matches, setMatches] = useState(null);
  const [error, setError] = useState('');

  const isAr = locale === 'ar';

  // One lookup, three ways in: the reference, the reference plus its contact,
  // or the contact alone (which lists that guest's bookings).
  const search = async (targetRef, contact) => {
    const ref = String(targetRef || '').trim();
    const person = String(contact || '').trim();
    if (!ref && !person) {
      setError(t('booking.needOne') || 'Please enter a booking reference, or the email or phone number used for the booking.');
      return;
    }
    setLoading(true);
    setError('');
    setBooking(null);
    setMatches(null);
    try {
      const params = new URLSearchParams();
      if (ref) params.set('ref', ref);
      if (person) params.set('contact', person);
      const res = await fetch('/api/booking-lookup?' + params.toString());
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t('booking.notFound'));
      } else if (Array.isArray(data.matches)) {
        setMatches(data.matches);
      } else {
        setBooking(data);

        // Auto-guarantee email dispatch if booking is confirmed
        const statusClean = String(data.status || '').toLowerCase();
        if (statusClean === 'confirmed' || statusClean === 'مؤكد') {
          const dispatchedKey = `email_sent_${data.id || data.ref || ref}`;
          if (typeof window !== 'undefined' && !sessionStorage.getItem(dispatchedKey)) {
            sessionStorage.setItem(dispatchedKey, 'true');
            fetch('/api/send-booking-email', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data)
            }).catch(err => console.warn('Auto email dispatch ping error:', err));
          }
        }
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
      // The reference is only pre-filled when this visit is the guest's own
      // checkout return, proved by the view token the booking created. A plain
      // ?ref= link is somebody else's guess at a reference, so the field stays
      // empty and the guest types their own.
      const ownToken = (searchParams.get('token') || '').trim();
      if (urlRef && ownToken) {
        setRefInput(urlRef);
      }
    };
    handleInit();
  }, [urlRef, sessionId, searchParams]);

  // Paying a booking the admin accepted: the link pays this booking, once, at
  // the amount frozen when it was accepted.
  const [paying, setPaying] = useState(false);
  const handlePayNow = async () => {
    if (!booking) return;
    setPaying(true);
    try {
      const res = await fetch('/api/xpay/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: booking.id || booking.txId || booking.ref,
          customerEmail: booking.email || contactInput,
          customerName: booking.customerName || booking.customer || '',
          customerPhone: booking.phone || booking.whatsapp || '',
          successUrl: `${window.location.origin}/booking-confirmation?status=success&paymentType=xpay&orderId=${encodeURIComponent(booking.id || booking.txId || '')}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.paymentUrl) {
        alert(data.error || 'The payment could not be started.');
        return;
      }
      window.location.href = data.paymentUrl;
    } catch (e) {
      alert(e?.message || 'The payment could not be started.');
    } finally {
      setPaying(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    search(refInput.trim(), contactInput.trim());
  };

  if (!isReady) {
    return (
      <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div>Loading...</div>
      </main>
    );
  }

  // Stored statuses may be English keys or legacy Arabic strings — normalize
  // at render time so no raw Arabic ever reaches the customer-facing card.
  const normalizeStatus = (s) => {
    const k = String(s || 'pending').toLowerCase().trim();
    if (k === 'confirmed' || k === 'مؤكد') return 'confirmed';
    if (k === 'cancelled' || k === 'canceled' || k === 'ملغي' || k === 'ملغى') return 'cancelled';
    if (k === 'completed' || k === 'مكتمل') return 'completed';
    return 'pending';
  };

  const statusKey = normalizeStatus(booking?.status);
  
  const getStatusLabel = (status) => {
    const key = normalizeStatus(status);
    if (key === 'confirmed') return t('booking.statusConfirmed');
    if (key === 'pending') return t('booking.statusPending');
    if (key === 'cancelled') return t('booking.statusCancelled');
    return t('booking.statusCompleted');
  };

  const getPayMethodLabel = (type) => {
    if (type === 'bank_transfer') return t('booking.payBankTransfer');
    if (type === 'onsite') return t('booking.payOnsite');
    if (type === 'card') return 'Dafah Credit Card';
    return type?.toUpperCase() || '—';
  };

  // City may be stored as a slug ('hurghada'), a localized name, or free text —
  // always render a proper display value, never a raw lowercase slug.
  const formatCity = (raw) => {
    const v = String(raw || '').trim();
    if (!v) return '—';
    const slug = v.toLowerCase();
    const match = cities.find(c => c.slug === slug || c.id === slug);
    if (match) return getLocalizedCity(match, locale)?.name || match.nameEn || v;
    if (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)) {
      return v.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    }
    return v;
  };

  const statusLabel = getStatusLabel(booking?.status);
  const payLabel = getPayMethodLabel(booking?.paymentType);

  const bookingCurrency = (booking?.original_currency || booking?.currency || 'EUR').toUpperCase();
  const isEgp = bookingCurrency === 'EGP' || bookingCurrency === 'LE';
  const isUsd = bookingCurrency === 'USD';
  const isGbp = bookingCurrency === 'GBP';
  const isSar = bookingCurrency === 'SAR';
  const isAed = bookingCurrency === 'AED';

  const formatCurrency = (amt) => {
    const val = Number(amt || 0).toFixed(2);
    if (isEgp) return isAr ? `${val} ج.م` : `${val} EGP`;
    if (isUsd) return `$${val}`;
    if (isGbp) return `£${val}`;
    if (isSar) return isAr ? `${val} ر.س` : `${val} SAR`;
    if (isAed) return isAr ? `${val} د.إ` : `${val} AED`;
    // A euro booking is shown in the currency the guest picked, at the same
    // rates as the price they agreed to. Bookings stored in another currency
    // keep their own code above.
    return format(Number(amt) || 0);
  };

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
  const travelersDisplay = (() => {
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    if (totalTravelers <= numAdults) return plural(numAdults, 'Person', 'Persons');
    const parts = [plural(numAdults, 'Adult', 'Adults')];
    if (numChildren > 0) parts.push(plural(numChildren, 'Child', 'Children'));
    if (numInfants > 0) parts.push(plural(numInfants, 'Infant', 'Infants'));
    const joined = parts.join(locale === 'ar' ? '، ' : ', ');
    if (locale === 'ar') return `${totalTravelers} أشخاص (${joined})`;
    if (locale === 'de') return `${totalTravelers} Personen (${joined})`;
    return `${totalTravelers} Persons (${joined})`;
  })();

  const rows = booking ? [
    { label: t('booking.customer') || 'Customer Name', value: booking.customerName || booking.customer || '—' },
    { label: t('booking.service') || 'Service', value: booking.service || '—' },
    { label: isAr ? 'المدينة / الوجهة' : 'City / Destination', value: formatCity(booking.city) },
    { label: t('booking.date') || 'Scheduled Date', value: booking.date || '—' },
    { label: t('booking.travelers') || 'Travelers', value: travelersDisplay },
    { label: t('booking.amount') || 'Total Amount', value: formatCurrency(finalAmt) },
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
            <input
              type="text" value={contactInput}
              onChange={e => setContactInput(e.target.value)}
              placeholder={t('booking.contactPlaceholder')}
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
          <p style={{ marginTop: '0.6rem', fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: isAr ? 'right' : 'left' }}>
            {t('booking.contactHint')}
          </p>
        </form>

        {error && (
          <div className="glass-card animate-fade-in-up" style={{ padding: '1.2rem 1.5rem', border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.05)', borderRadius: '12px', textAlign: 'center', color: '#ef4444', marginBottom: '2rem' }}>
            {error}
          </div>
        )}

        {matches && matches.length > 0 && (
          <div className="glass-card animate-fade-in-up" style={{ padding: '1.4rem 1.5rem', marginBottom: '2rem', textAlign: isAr ? 'right' : 'left' }}>
            <h2 style={{ fontSize: '1.1rem', marginBottom: '0.9rem' }}>{t('booking.matchesTitle')}</h2>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {matches.map((match) => (
                <li key={match.ref}>
                  <button
                    type="button"
                    onClick={() => search(match.ref, contactInput.trim())}
                    className="btn btn-secondary"
                    style={{ width: '100%', display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center', textAlign: isAr ? 'right' : 'left' }}
                  >
                    <span style={{ fontFamily: 'var(--font-en)', fontWeight: 700 }}>{match.ref}</span>
                    <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                      {[match.service, match.date].filter(Boolean).join(' · ')}
                    </span>
                    <span style={{ fontSize: '0.85rem', color: 'var(--gold-500)', fontWeight: 700 }}>{t('booking.openBooking')}</span>
                  </button>
                </li>
              ))}
            </ul>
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
                    <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: '700', display: 'block' }}>ORLUXUS MARKETING AND BRANDING TOURISM LLC</span>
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

              {/* Awaiting payment: pay this booking */}
              {String(booking.statusCode || '') === 'pending_payment' && (
                <div style={{
                  marginBottom: '1.5rem', padding: '1rem 1.2rem', borderRadius: 'var(--radius-md)',
                  background: 'rgba(56,189,248,0.10)', border: '1px solid rgba(56,189,248,0.4)', lineHeight: 1.7,
                }}>
                  <strong style={{ display: 'block', marginBottom: '0.35rem' }}>Your request is accepted — one step left</strong>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                    Pay {booking.frozenEgp || booking.final_egp_amount || ''} EGP to hold it. The amount was fixed when we accepted your request and will not change.
                  </span>
                  <button
                    type="button"
                    onClick={handlePayNow}
                    disabled={paying}
                    className="btn btn-primary"
                    style={{ marginTop: '0.8rem', padding: '0.8rem 1.4rem' }}
                  >
                    {paying ? '⏳ Opening payment…' : '💳 Pay now'}
                  </button>
                </div>
              )}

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
                const effectiveAdultPrice = (numAdults > 0 && finalAmt > 0 && (adultPriceVal <= 0 || (adultPriceVal === 1 && finalAmt > 1)))
                  ? (finalAmt / numAdults)
                  : (adultPriceVal > 0 ? adultPriceVal : (numAdults > 0 ? Math.max(0, originalAmt - (numChildren * childPriceVal) - (numInfants * infantPriceVal)) / numAdults : 0));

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
                          <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>{formatCurrency(effectiveAdultPrice)}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>{formatCurrency(numAdults * effectiveAdultPrice)}</td>
                        </tr>
                      {numChildren > 0 && (
                        <tr style={{ borderBottom: '1px solid #f1f5f9', background: '#f8f9fa' }}>
                          <td style={{ padding: '10px 12px', fontWeight: '600', color: '#0f172a' }}>Children (2-12 yrs)</td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', color: '#475569' }}>{numChildren}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>{formatCurrency(childPriceVal)}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>{formatCurrency(numChildren * childPriceVal)}</td>
                        </tr>
                      )}
                      {numInfants > 0 && (
                        <tr style={{ borderBottom: '1px solid #f1f5f9', background: '#f8f9fa' }}>
                          <td style={{ padding: '10px 12px', fontWeight: '600', color: '#0f172a' }}>Infants (under 2)</td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', color: '#475569' }}>{numInfants}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>{formatCurrency(infantPriceVal)}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>{formatCurrency(numInfants * infantPriceVal)}</td>
                        </tr>
                      )}
                      {booking.extrasDetails && Array.isArray(booking.extrasDetails) && booking.extrasDetails.length > 0 ? (
                        booking.extrasDetails.map((item, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', background: '#fafafb' }}>
                            <td style={{ padding: '10px 12px', fontWeight: '600', color: '#0f172a' }}>
                              🎁 {isAr ? (item.nameAr || item.name) : locale === 'de' ? (item.nameDe || item.nameEn || item.name) : (item.nameEn || item.name)}
                            </td>
                            <td style={{ padding: '10px 12px', textAlign: 'center', color: '#475569' }}>{item.qty || 1}</td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>{formatCurrency(Number(item.rate || item.total || 0))}</td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>{formatCurrency(Number(item.total || item.rate || 0))}</td>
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
                            <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>{extrasCost > 0 ? formatCurrency(extrasCost) : '—'}</td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>{extrasCost > 0 ? formatCurrency(extrasCost) : 'Included'}</td>
                          </tr>
                        );
                      })())}
                      {discountAmt > 0 && (
                        <tr style={{ borderBottom: '1px solid #f1f5f9', background: '#fef2f2' }}>
                          <td colSpan={3} style={{ padding: '10px 12px', color: '#dc2626', fontWeight: '600' }}>🏷 Promo Discount {booking.promoCode ? `(${booking.promoCode})` : ''}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', color: '#dc2626', fontWeight: '700' }}>-{formatCurrency(discountAmt)}</td>
                        </tr>
                      )}
                      <tr style={{ background: '#0f172a' }}>
                        <td colSpan={3} style={{ padding: '12px', fontWeight: '800', color: '#c9a227', fontSize: '0.9rem' }}>Total</td>
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: '900', color: '#c9a227', fontSize: '1.1rem' }}>{formatCurrency(finalAmt)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )})()}

              {/* Support & Contact Quick Bar */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 14px', marginBottom: '1.2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '0.8rem', color: '#475569' }}>
                <span>📞 <strong>24/7 Hotline:</strong> {emergencyPhone}</span>
                <span>💬 <strong>WhatsApp:</strong> {whatsappPhone}</span>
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
