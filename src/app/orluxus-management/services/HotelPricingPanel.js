'use client';

// Hotel pricing, in the panel: pricing periods, promotions, stop sale, and a
// price calendar that shows what a guest would actually pay.
//
// Every number here comes from lib/hotelPricing, the same engine the quote, the
// hotel page and the checkout run. The calendar does not re-do the arithmetic:
// it asks the engine for each night, so what the owner sees is what the guest
// is charged.
//
// The panel never writes to Firestore. It edits three arrays on the record the
// form already saves (pricingPeriods, promotions, stopSales), and the existing
// /api/packages route stores them with its read-back verification.

import { useMemo, useState } from 'react';
import {
  priceStay,
  blockedNights,
  validatePeriod,
  validatePromotion,
  validateStopSale,
} from '@/lib/hotelPricing';
import { firstArabicError } from './hotelPricingText';

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const DAYS_AR = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

const card = {
  border: '1px solid rgba(201,162,39,0.28)',
  borderRadius: '10px',
  padding: '0.9rem',
  marginBottom: '1rem',
  background: 'rgba(255,255,255,0.02)',
};
const field = {
  padding: '0.4rem 0.55rem',
  fontSize: '0.85rem',
  borderRadius: '6px',
  border: '1px solid rgba(255,255,255,0.14)',
  background: 'var(--bg-secondary)',
  color: 'var(--text-primary)',
  width: '100%',
  boxSizing: 'border-box',
};
const smallLabel = { fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '3px' };
const head = { color: 'var(--gold-400)', margin: '0 0 0.6rem', fontSize: '0.95rem', fontWeight: 800 };
// A saved row lays its controls out in equal columns that never fall below a
// readable width: when the window is narrow the columns wrap instead of squeezing
// a rate into a 20px box.
const rowStyle = {
  display: 'grid',
  gap: '6px',
  alignItems: 'center',
  padding: '6px 8px',
  borderRadius: '8px',
  background: 'rgba(255,255,255,0.03)',
  border: '1px solid rgba(255,255,255,0.08)',
  marginBottom: '6px',
  fontSize: '0.82rem',
};
const danger = { color: '#f87171', fontSize: '0.8rem', marginTop: '4px', whiteSpace: 'pre-line' };
const okNote = { color: '#10b981', fontSize: '0.8rem', marginTop: '4px' };
const btn = (tone) => ({
  padding: '5px 10px',
  borderRadius: '6px',
  fontSize: '0.78rem',
  fontWeight: 700,
  cursor: 'pointer',
  border: `1px solid ${tone === 'danger' ? 'rgba(239,68,68,0.45)' : 'rgba(16,185,129,0.45)'}`,
  background: tone === 'danger' ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.16)',
  color: tone === 'danger' ? '#f87171' : '#10b981',
});

const iso = (date) => date.toISOString().slice(0, 10);
const today = () => iso(new Date());
const plusDays = (day, count) => {
  const ts = Date.parse(`${day}T00:00:00Z`);
  return iso(new Date(ts + count * 86400000));
};
const money = (value) => {
  const n = Number(value) || 0;
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};
const roomName = (room) => room?.nameAr || room?.nameEn || 'غرفة';
const rangeText = (from, to) => `${from || '?'} ← ${to || '?'}`;

/**
 * A month of nights for one room, priced by the engine.
 *
 * Each cell is one night: the price a guest pays after periods and offers, the
 * base rate it came from when an offer reduced it, or the reason it cannot be
 * booked. A blocked night is red and named as such.
 */
function PriceCalendar({ record, rooms, roomId, onRoomChange }) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() };
  });

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(cursor.year, cursor.month, 1));
    const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
    const lead = first.getUTCDay();
    const out = [];
    for (let i = 0; i < lead; i += 1) out.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const day = iso(new Date(Date.UTC(cursor.year, cursor.month, d)));
      if (!roomId) {
        out.push({ day, price: 0, original: 0, blocked: false, noRate: true, empty: true });
        continue;
      }
      const quote = priceStay({ record, roomId, checkIn: day, checkOut: plusDays(day, 1), occupancy: 'double' });
      const night = quote.nights?.[0] || null;
      out.push({
        day,
        price: night ? night.price : 0,
        original: night ? night.baseRate : 0,
        periodId: night ? night.periodId : null,
        blocked: quote.reason === 'stop_sale',
        noRate: quote.reason === 'no_rate',
        promotions: night ? night.promotions : [],
      });
    }
    return out;
  }, [record, roomId, cursor]);

  const shift = (delta) => {
    const next = new Date(Date.UTC(cursor.year, cursor.month + delta, 1));
    setCursor({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  };

  return (
    <div style={card}>
      <h5 style={head}>📅 تقويم الأسعار: ما سيدفعه العميل فعلاً</h5>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '0.7rem' }}>
        <div style={{ minWidth: '170px', flex: '1 1 170px' }}>
          <label style={smallLabel}>تصنيف الغرفة</label>
          <select value={roomId || ''} onChange={(e) => onRoomChange(e.target.value)} style={field}>
            {rooms.length === 0 ? <option value="">لا توجد غرف بعد</option> : null}
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>{roomName(room)}</option>
            ))}
          </select>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button type="button" onClick={() => shift(-1)} style={btn('ok')}>‹ السابق</button>
          <strong style={{ minWidth: '120px', textAlign: 'center', fontSize: '0.9rem' }}>
            {MONTHS_AR[cursor.month]} {cursor.year}
          </strong>
          <button type="button" onClick={() => shift(1)} style={btn('ok')}>التالي ›</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '4px' }}>
        {DAYS_AR.map((day) => (
          <div key={day} style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textAlign: 'center', paddingBottom: '2px' }}>{day}</div>
        ))}
        {cells.map((cell, index) => {
          if (!cell) return <div key={`empty-${index}`} />;
          const isPast = cell.day < today();
          const color = cell.blocked ? '#f87171' : cell.noRate ? 'var(--text-tertiary)' : 'var(--text-primary)';
          return (
            <div
              key={cell.day}
              title={cell.blocked ? `ممنوع البيع: ${cell.day}` : cell.noRate ? 'لا يوجد سعر' : `${cell.day} — ${money(cell.price)} يورو`}
              style={{
                border: `1px solid ${cell.blocked ? 'rgba(239,68,68,0.55)' : 'rgba(255,255,255,0.08)'}`,
                background: cell.blocked ? 'rgba(239,68,68,0.14)' : isPast ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.04)',
                borderRadius: '6px',
                padding: '5px 4px',
                minHeight: '46px',
                textAlign: 'center',
                opacity: isPast ? 0.55 : 1,
              }}
            >
              <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{Number(cell.day.slice(8))}</div>
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color }}>
                {cell.blocked ? 'ممنوع' : cell.noRate ? '—' : `€${money(cell.price)}`}
              </div>
              {!cell.blocked && !cell.noRate && cell.original > cell.price ? (
                <div style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)', textDecoration: 'line-through' }}>€{money(cell.original)}</div>
              ) : null}
            </div>
          );
        })}
      </div>
      <p style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', margin: '0.6rem 0 0' }}>
        السعر لليلة واحدة بإشغال مزدوج، بعد الفترات والعروض. العروض التي تشترط عدد ليالي أكبر لا تظهر هنا لأنها لا تنطبق على ليلة واحدة.
      </p>
    </div>
  );
}

export default function HotelPricingPanel({ formData, setFormData }) {
  const rooms = Array.isArray(formData.hotelRooms) ? formData.hotelRooms : [];
  const periods = Array.isArray(formData.pricingPeriods) ? formData.pricingPeriods : [];
  const promotions = Array.isArray(formData.promotions) ? formData.promotions : [];
  const stopSales = Array.isArray(formData.stopSales) ? formData.stopSales : [];
  const patch = (next) => setFormData((prev) => ({ ...prev, ...next }));
  const record = { ...formData, hotelRooms: rooms, pricingPeriods: periods, promotions, stopSales };
  const roomIds = rooms.map((room) => String(room.id));

  const [calRoom, setCalRoom] = useState('');
  const activeCalRoom = calRoom || (rooms[0] ? String(rooms[0].id) : '');

  const [periodDraft, setPeriodDraft] = useState({ roomId: '', from: '', to: '', priceSingle: '', priceDouble: '', priceTriple: '' });
  const [periodError, setPeriodError] = useState('');
  const addPeriod = () => {
    const draft = { ...periodDraft, roomId: periodDraft.roomId || (rooms[0] ? String(rooms[0].id) : ''), id: `period_${Date.now()}` };
    const result = validatePeriod(draft, { periods, roomIds });
    if (!result.ok) { setPeriodError(firstArabicError(result)); return; }
    setPeriodError('');
    patch({ pricingPeriods: [...periods, draft] });
    setPeriodDraft({ roomId: draft.roomId, from: '', to: '', priceSingle: '', priceDouble: '', priceTriple: '' });
  };
  const setPeriod = (id, changes) => patch({ pricingPeriods: periods.map((p) => (String(p.id) === String(id) ? { ...p, ...changes } : p)) });
  const removePeriod = (id) => patch({ pricingPeriods: periods.filter((p) => String(p.id) !== String(id)) });

  const [saleDraft, setSaleDraft] = useState({ scope: 'hotel', roomId: '', from: '', to: '', reason: '' });
  const [saleError, setSaleError] = useState('');
  const addSale = () => {
    const draft = { ...saleDraft, roomId: saleDraft.roomId || (rooms[0] ? String(rooms[0].id) : ''), id: `stop_${Date.now()}`, enabled: true };
    const result = validateStopSale(draft, { roomIds });
    if (!result.ok) { setSaleError(firstArabicError(result)); return; }
    setSaleError('');
    patch({ stopSales: [...stopSales, draft] });
    setSaleDraft({ scope: draft.scope, roomId: draft.roomId, from: '', to: '', reason: '' });
  };
  const setSale = (id, changes) => patch({ stopSales: stopSales.map((s) => (String(s.id) === String(id) ? { ...s, ...changes } : s)) });
  const removeSale = (id) => patch({ stopSales: stopSales.filter((s) => String(s.id) !== String(id)) });

  // ---- promotions: one draft, used for both adding and editing ----
  const emptyPromotion = () => ({
    name: '', scope: 'hotel', roomId: '', type: 'percent', value: '',
    validFrom: '', validTo: '', stayFrom: '', stayTo: '', datesText: '',
    minNights: '', stackable: false, enabled: true,
  });
  const [promoDraft, setPromoDraft] = useState(emptyPromotion);
  const [promoError, setPromoError] = useState('');
  const [editingPromo, setEditingPromo] = useState(null);

  const promotionFromDraft = () => ({
    id: editingPromo || `promo_${Date.now()}`,
    name: (promoDraft.name || '').trim() || 'عرض',
    scope: promoDraft.scope,
    roomId: promoDraft.scope === 'room' ? (promoDraft.roomId || (rooms[0] ? String(rooms[0].id) : '')) : null,
    type: promoDraft.type,
    value: Number(promoDraft.value) || 0,
    validFrom: promoDraft.validFrom || null,
    validTo: promoDraft.validTo || null,
    stayFrom: promoDraft.stayFrom || null,
    stayTo: promoDraft.stayTo || null,
    dates: (promoDraft.datesText || '').split(',').map((part) => part.trim()).filter(Boolean),
    minNights: Number(promoDraft.minNights) || 0,
    stackable: Boolean(promoDraft.stackable),
    enabled: true,
  });

  const savePromotion = () => {
    const draft = promotionFromDraft();
    const result = validatePromotion(draft, { roomIds });
    if (!result.ok) { setPromoError(firstArabicError(result)); return; }
    setPromoError('');
    patch({
      promotions: editingPromo
        ? promotions.map((p) => (String(p.id) === String(editingPromo) ? { ...draft, enabled: p.enabled !== false } : p))
        : [...promotions, draft],
    });
    setEditingPromo(null);
    setPromoDraft(emptyPromotion());
  };

  const startEditPromotion = (promo) => {
    setEditingPromo(String(promo.id));
    setPromoError('');
    setPromoDraft({
      name: promo.name || '',
      scope: promo.scope || 'hotel',
      roomId: promo.roomId || '',
      type: promo.type || 'percent',
      value: String(promo.value ?? ''),
      validFrom: promo.validFrom || '',
      validTo: promo.validTo || '',
      stayFrom: promo.stayFrom || '',
      stayTo: promo.stayTo || '',
      datesText: Array.isArray(promo.dates) ? promo.dates.join(', ') : '',
      minNights: promo.minNights ? String(promo.minNights) : '',
      stackable: promo.stackable === true,
      enabled: promo.enabled !== false,
    });
  };
  const setPromo = (id, changes) => patch({ promotions: promotions.map((p) => (String(p.id) === String(id) ? { ...p, ...changes } : p)) });
  const removePromo = (id) => patch({ promotions: promotions.filter((p) => String(p.id) !== String(id)) });

  return (
    <div style={{ borderTop: '1px solid rgba(201,162,39,0.25)', paddingTop: '1rem', marginTop: '1rem' }}>
      <h4 style={{ color: 'var(--gold-400)', margin: '0 0 0.3rem', fontSize: '1rem', fontWeight: 800 }}>
        💶 أسعار التواريخ والعروض وإيقاف البيع
      </h4>
      <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '0 0 0.9rem' }}>
        كل ما هنا يُحفظ مع الفندق ويظهر للعميل فوراً. الحجوزات المؤكدة تحتفظ بسعرها القديم.
      </p>

      <div style={card}>
        <h5 style={head}>🗓️ فترات التسعير</h5>
        {rooms.length === 0 ? (
          <p style={{ ...danger, margin: 0 }}>أضف تصنيف غرفة أولاً من قسم الغرف بالأعلى، ثم حدد له فترات أسعار.</p>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '6px', marginBottom: '8px' }}>
              <div>
                <label style={smallLabel}>تصنيف الغرفة</label>
                <select value={periodDraft.roomId || (rooms[0] ? String(rooms[0].id) : '')} onChange={(e) => setPeriodDraft((d) => ({ ...d, roomId: e.target.value }))} style={field}>
                  {rooms.map((room) => <option key={room.id} value={room.id}>{roomName(room)}</option>)}
                </select>
              </div>
              <div>
                <label style={smallLabel}>من تاريخ</label>
                <input type="date" value={periodDraft.from} onChange={(e) => setPeriodDraft((d) => ({ ...d, from: e.target.value }))} style={field} />
              </div>
              <div>
                <label style={smallLabel}>إلى تاريخ</label>
                <input type="date" value={periodDraft.to} onChange={(e) => setPeriodDraft((d) => ({ ...d, to: e.target.value }))} style={field} />
              </div>
              <div>
                <label style={smallLabel}>سعر الفرد (€)</label>
                <input type="number" min="0" value={periodDraft.priceSingle} onChange={(e) => setPeriodDraft((d) => ({ ...d, priceSingle: e.target.value }))} style={field} />
              </div>
              <div>
                <label style={smallLabel}>سعر المزدوج (€)</label>
                <input type="number" min="0" value={periodDraft.priceDouble} onChange={(e) => setPeriodDraft((d) => ({ ...d, priceDouble: e.target.value }))} style={field} />
              </div>
              <div>
                <label style={smallLabel}>سعر الثلاثي (€)</label>
                <input type="number" min="0" value={periodDraft.priceTriple} onChange={(e) => setPeriodDraft((d) => ({ ...d, priceTriple: e.target.value }))} style={field} />
              </div>
            </div>
            <button type="button" onClick={addPeriod} style={btn('ok')}>➕ إضافة فترة سعر</button>
            {periodError ? <div style={danger}>{periodError}</div> : null}

            <div style={{ marginTop: '0.8rem' }}>
              {periods.length === 0 ? (
                <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', margin: 0 }}>
                  لا توجد فترات. كل ليلة تأخذ سعر الغرفة الافتراضي حتى تضيف فترة.
                </p>
              ) : periods.map((period) => (
                <div key={period.id} style={{ ...rowStyle, gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
                  <span style={{ fontWeight: 700 }}>{roomName(rooms.find((r) => String(r.id) === String(period.roomId)))}</span>
                  <input type="date" value={period.from || ''} onChange={(e) => setPeriod(period.id, { from: e.target.value })} style={field} />
                  <input type="date" value={period.to || ''} onChange={(e) => setPeriod(period.id, { to: e.target.value })} style={field} />
                  <input type="number" min="0" value={period.priceSingle ?? ''} onChange={(e) => setPeriod(period.id, { priceSingle: e.target.value })} style={field} title="سعر الفرد" />
                  <input type="number" min="0" value={period.priceDouble ?? ''} onChange={(e) => setPeriod(period.id, { priceDouble: e.target.value })} style={field} title="سعر المزدوج" />
                  <input type="number" min="0" value={period.priceTriple ?? ''} onChange={(e) => setPeriod(period.id, { priceTriple: e.target.value })} style={field} title="سعر الثلاثي" />
                  <button type="button" onClick={() => removePeriod(period.id)} style={btn('danger')}>حذف</button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <PriceCalendar record={record} rooms={rooms} roomId={activeCalRoom} onRoomChange={setCalRoom} />

      <div style={card}>
        <h5 style={head}>⛔ إيقاف البيع</h5>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '6px', marginBottom: '8px' }}>
          <div>
            <label style={smallLabel}>النطاق</label>
            <select value={saleDraft.scope} onChange={(e) => setSaleDraft((d) => ({ ...d, scope: e.target.value }))} style={field}>
              <option value="hotel">الفندق كله</option>
              <option value="room">تصنيف غرفة</option>
            </select>
          </div>
          {saleDraft.scope === 'room' ? (
            <div>
              <label style={smallLabel}>تصنيف الغرفة</label>
              <select value={saleDraft.roomId || (rooms[0] ? String(rooms[0].id) : '')} onChange={(e) => setSaleDraft((d) => ({ ...d, roomId: e.target.value }))} style={field}>
                {rooms.map((room) => <option key={room.id} value={room.id}>{roomName(room)}</option>)}
              </select>
            </div>
          ) : null}
          <div>
            <label style={smallLabel}>من تاريخ</label>
            <input type="date" value={saleDraft.from} onChange={(e) => setSaleDraft((d) => ({ ...d, from: e.target.value }))} style={field} />
          </div>
          <div>
            <label style={smallLabel}>إلى تاريخ</label>
            <input type="date" value={saleDraft.to} onChange={(e) => setSaleDraft((d) => ({ ...d, to: e.target.value }))} style={field} />
          </div>
          <div>
            <label style={smallLabel}>السبب (اختياري)</label>
            <input type="text" value={saleDraft.reason} onChange={(e) => setSaleDraft((d) => ({ ...d, reason: e.target.value }))} placeholder="مثال: محجوز بالكامل" style={field} />
          </div>
        </div>
        <button type="button" onClick={addSale} style={btn('ok')}>➕ إيقاف البيع في هذه التواريخ</button>
        {saleError ? <div style={danger}>{saleError}</div> : null}
        <div style={{ marginTop: '0.8rem' }}>
          {stopSales.length === 0 ? (
            <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', margin: 0 }}>لا يوجد إيقاف بيع. كل التواريخ معروضة للحجز.</p>
          ) : stopSales.map((sale) => (
            <div key={sale.id} style={{ ...rowStyle, gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
              <span style={{ fontWeight: 700 }}>{sale.scope === 'room' ? roomName(rooms.find((r) => String(r.id) === String(sale.roomId))) : 'الفندق كله'}</span>
              <input type="date" value={sale.from || ''} onChange={(e) => setSale(sale.id, { from: e.target.value })} style={field} />
              <input type="date" value={sale.to || ''} onChange={(e) => setSale(sale.id, { to: e.target.value })} style={field} />
              <input type="text" value={sale.reason || ''} onChange={(e) => setSale(sale.id, { reason: e.target.value })} placeholder="السبب" style={field} />
              <button type="button" onClick={() => setSale(sale.id, { enabled: sale.enabled === false })} style={btn(sale.enabled === false ? 'ok' : 'danger')}>
                {sale.enabled === false ? 'تشغيل' : 'إيقاف مؤقت'}
              </button>
              <button type="button" onClick={() => removeSale(sale.id)} style={btn('danger')}>حذف</button>
            </div>
          ))}
        </div>
        <p style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', margin: '0.6rem 0 0' }}>
          يفتح البيع تلقائياً بعد آخر تاريخ. الحجز الذي يحتوي على ليلة ممنوعة يُرفض، وتبقى باقي الغرف قابلة للحجز.
        </p>
      </div>

      <div style={card}>
        <h5 style={head}>🏷️ العروض والخصومات</h5>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '6px', marginBottom: '8px' }}>
          <div>
            <label style={smallLabel}>اسم العرض</label>
            <input type="text" value={promoDraft.name} onChange={(e) => setPromoDraft((d) => ({ ...d, name: e.target.value }))} placeholder="مثال: عرض أبريل" style={field} />
          </div>
          <div>
            <label style={smallLabel}>النطاق</label>
            <select value={promoDraft.scope} onChange={(e) => setPromoDraft((d) => ({ ...d, scope: e.target.value }))} style={field}>
              <option value="hotel">الفندق كله</option>
              <option value="room">تصنيف غرفة</option>
            </select>
          </div>
          {promoDraft.scope === 'room' ? (
            <div>
              <label style={smallLabel}>تصنيف الغرفة</label>
              <select value={promoDraft.roomId || (rooms[0] ? String(rooms[0].id) : '')} onChange={(e) => setPromoDraft((d) => ({ ...d, roomId: e.target.value }))} style={field}>
                {rooms.map((room) => <option key={room.id} value={room.id}>{roomName(room)}</option>)}
              </select>
            </div>
          ) : null}
          <div>
            <label style={smallLabel}>النوع</label>
            <select value={promoDraft.type} onChange={(e) => setPromoDraft((d) => ({ ...d, type: e.target.value }))} style={field}>
              <option value="percent">نسبة %</option>
              <option value="fixed">مبلغ ثابت €</option>
            </select>
          </div>
          <div>
            <label style={smallLabel}>{promoDraft.type === 'percent' ? 'نسبة الخصم %' : 'قيمة الخصم €'}</label>
            <input type="number" min="0" value={promoDraft.value} onChange={(e) => setPromoDraft((d) => ({ ...d, value: e.target.value }))} style={field} />
          </div>
          <div>
            <label style={smallLabel}>العرض سارٍ من (بيع)</label>
            <input type="date" value={promoDraft.validFrom} onChange={(e) => setPromoDraft((d) => ({ ...d, validFrom: e.target.value }))} style={field} />
          </div>
          <div>
            <label style={smallLabel}>العرض سارٍ حتى (بيع)</label>
            <input type="date" value={promoDraft.validTo} onChange={(e) => setPromoDraft((d) => ({ ...d, validTo: e.target.value }))} style={field} />
          </div>
          <div>
            <label style={smallLabel}>إقامة من</label>
            <input type="date" value={promoDraft.stayFrom} onChange={(e) => setPromoDraft((d) => ({ ...d, stayFrom: e.target.value }))} style={field} />
          </div>
          <div>
            <label style={smallLabel}>إقامة إلى</label>
            <input type="date" value={promoDraft.stayTo} onChange={(e) => setPromoDraft((d) => ({ ...d, stayTo: e.target.value }))} style={field} />
          </div>
          <div>
            <label style={smallLabel}>أقل عدد ليالي</label>
            <input type="number" min="0" value={promoDraft.minNights} onChange={(e) => setPromoDraft((d) => ({ ...d, minNights: e.target.value }))} style={field} />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={smallLabel}>تواريخ محددة فقط (اختياري، مفصولة بفاصلة)</label>
            <input type="text" value={promoDraft.datesText} onChange={(e) => setPromoDraft((d) => ({ ...d, datesText: e.target.value }))} placeholder="2027-04-10, 2027-04-11" style={field} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '8px' }}>
          <label style={{ fontSize: '0.8rem', display: 'flex', gap: '6px', alignItems: 'center' }}>
            <input type="checkbox" checked={promoDraft.stackable} onChange={(e) => setPromoDraft((d) => ({ ...d, stackable: e.target.checked }))} />
            يمكن جمعه مع عروض أخرى
          </label>
          <button type="button" onClick={savePromotion} style={btn('ok')}>
            {editingPromo ? '💾 حفظ التعديل' : '➕ إضافة العرض'}
          </button>
          {editingPromo ? (
            <button type="button" onClick={() => { setEditingPromo(null); setPromoDraft(emptyPromotion()); setPromoError(''); }} style={btn('danger')}>
              إلغاء التعديل
            </button>
          ) : null}
        </div>
        {promoError ? <div style={danger}>{promoError}</div> : null}

        <div style={{ marginTop: '0.6rem' }}>
          {promotions.length === 0 ? (
            <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', margin: 0 }}>لا توجد عروض. العميل يدفع سعر الفترة كما هو.</p>
          ) : promotions.map((promo) => (
            <div key={promo.id} style={{ ...rowStyle, gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
              <span style={{ fontWeight: 700 }}>
                {promo.name || 'عرض'}
                <span style={{ fontWeight: 400, color: 'var(--text-tertiary)' }}>
                  {' · '}{promo.scope === 'room' ? roomName(rooms.find((r) => String(r.id) === String(promo.roomId))) : 'الفندق كله'}
                </span>
              </span>
              <span>{promo.type === 'percent' ? `${promo.value}%` : `€${promo.value}`}</span>
              <span style={{ color: 'var(--text-tertiary)' }}>{promo.minNights ? `${promo.minNights} ليالٍ+` : '—'}</span>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                {promo.dates && promo.dates.length ? `${promo.dates.length} تواريخ` : `${promo.stayFrom || '…'} ← ${promo.stayTo || '…'}`}
              </span>
              <span style={{ fontSize: '0.74rem', color: promo.stackable ? '#10b981' : 'var(--text-tertiary)' }}>
                {promo.stackable ? 'قابل للجمع' : 'لا يُجمع'}
              </span>
              <button type="button" onClick={() => startEditPromotion(promo)} style={btn('ok')}>تعديل</button>
              <span style={{ display: 'flex', gap: '6px' }}>
                <button type="button" onClick={() => setPromo(promo.id, { enabled: promo.enabled === false })} style={btn(promo.enabled === false ? 'ok' : 'danger')}>
                  {promo.enabled === false ? 'تشغيل' : 'إيقاف'}
                </button>
                <button type="button" onClick={() => removePromo(promo.id)} style={btn('danger')}>حذف</button>
              </span>
            </div>
          ))}
        </div>
        <p style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', margin: '0.6rem 0 0' }}>
          العرض غير القابل للجمع يُطبَّق وحده (الأفضل للعميل)، والقابل للجمع يُضاف فوقه. الخصم يُحسب على سعر الغرفة فقط.
        </p>
      </div>
    </div>
  );
}
