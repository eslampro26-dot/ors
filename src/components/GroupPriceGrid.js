'use client';

// The group-size price grid (point 1 of the approved change).
//
// The competitor's pattern, reproduced on our own data: a bordered chip per
// party size with the per-person price under it, the chip for the current
// party size highlighted, and the Adults / Children / Infants steppers under
// the grid driving it. Changing a count lights the matching chip and re-prices
// the per-person figure and the total together, from the operator's stored
// table — nothing is recomputed or rewritten here.
//
// Three placements, one component:
//   rail    — the trip page price rail (uncontrolled, with its own book link;
//             gridFirst puts the group tiles above the price in that card)
//   modal   — the category page booking modal (same, inside the dialog)
//   summary — the checkout, controlled by the checkout's own traveller state
//             (showSteppers=false: the checkout already owns the steppers)
//
// A record with no usable adult table never renders this: the caller decides
// that with normalizeGroupPricing, so a service without group pricing keeps
// exactly the price it shows today.

import { useMemo, useState } from 'react';
import { groupRateFor } from '@/lib/groupPricing';
import { useCurrency } from '@/context/CurrencyContext';

const LABELS = {
  en: {
    perPerson: 'per person',
    selectSize: 'Select your group size',
    caption: 'Price per person by group size',
    adults: 'Adults',
    children: 'Children',
    infants: 'Infants',
    free: 'Free',
    maxPeople: 'Up to {count} people per booking',
    book: 'Book this trip',
    totalFor: 'Total for {count} guests',
    totalForOne: 'Total for 1 guest',
  },
  ar: {
    perPerson: 'للفرد',
    selectSize: 'اختر حجم المجموعة',
    caption: 'السعر للفرد حسب حجم المجموعة',
    adults: 'بالغون',
    children: 'أطفال',
    infants: 'رضّع',
    free: 'مجاناً',
    maxPeople: 'حتى {count} أشخاص لكل حجز',
    book: 'احجز هذه الرحلة',
    totalFor: 'الإجمالي لـ {count} أشخاص',
    totalForOne: 'الإجمالي لشخص واحد',
  },
  de: {
    perPerson: 'pro Person',
    selectSize: 'Gruppengröße wählen',
    caption: 'Preis pro Person nach Gruppengröße',
    adults: 'Erwachsene',
    children: 'Kinder',
    infants: 'Kleinkinder',
    free: 'Kostenlos',
    maxPeople: 'Bis zu {count} Personen pro Buchung',
    book: 'Diese Reise buchen',
    totalFor: 'Gesamt für {count} Personen',
    totalForOne: 'Gesamt für 1 Person',
  },
  fr: {
    perPerson: 'par personne',
    selectSize: 'Choisissez la taille du groupe',
    caption: 'Prix par personne selon la taille du groupe',
    adults: 'Adultes',
    children: 'Enfants',
    infants: 'Bébés',
    free: 'Gratuit',
    maxPeople: 'Jusqu\'à {count} personnes par réservation',
    book: 'Réserver cette excursion',
    totalFor: 'Total pour {count} personnes',
    totalForOne: 'Total pour 1 personne',
  },
  es: {
    perPerson: 'por persona',
    selectSize: 'Elige el tamaño del grupo',
    caption: 'Precio por persona según el tamaño del grupo',
    adults: 'Adultos',
    children: 'Niños',
    infants: 'Bebés',
    free: 'Gratis',
    maxPeople: 'Hasta {count} personas por reserva',
    book: 'Reservar esta excursión',
    totalFor: 'Total para {count} personas',
    totalForOne: 'Total para 1 persona',
  },
  it: {
    perPerson: 'a persona',
    selectSize: 'Scegli la dimensione del gruppo',
    caption: 'Prezzo a persona in base alla dimensione del gruppo',
    adults: 'Adulti',
    children: 'Bambini',
    infants: 'Neonati',
    free: 'Gratuito',
    maxPeople: 'Fino a {count} persone per prenotazione',
    book: 'Prenota questa escursione',
    totalFor: 'Totale per {count} persone',
    totalForOne: 'Totale per 1 persona',
  },
  ru: {
    perPerson: 'за человека',
    selectSize: 'Выберите размер группы',
    caption: 'Цена за человека в зависимости от размера группы',
    adults: 'Взрослые',
    children: 'Дети',
    infants: 'Младенцы',
    free: 'Бесплатно',
    maxPeople: 'До {count} человек в одном бронировании',
    book: 'Забронировать эту поездку',
    totalFor: 'Итого за {count} чел.',
    totalForOne: 'Итого за 1 чел.',
  },
  tr: {
    perPerson: 'kişi başı',
    selectSize: 'Grup büyüklüğünü seçin',
    caption: 'Grup büyüklüğüne göre kişi başı fiyat',
    adults: 'Yetişkinler',
    children: 'Çocuklar',
    infants: 'Bebekler',
    free: 'Ücretsiz',
    maxPeople: 'Rezervasyon başına en fazla {count} kişi',
    book: 'Bu turu rezerve et',
    totalFor: '{count} kişi için toplam',
    totalForOne: '1 kişi için toplam',
  },
  zh: {
    perPerson: '每人',
    selectSize: '选择团体人数',
    caption: '按团体人数计算的每人价格',
    adults: '成人',
    children: '儿童',
    infants: '婴儿',
    free: '免费',
    maxPeople: '每次预订最多 {count} 人',
    book: '预订此行程',
    totalFor: '{count} 人总计',
    totalForOne: '1 人总计',
  },
  ja: {
    perPerson: '1人あたり',
    selectSize: 'グループ人数を選択',
    caption: 'グループ人数別の1人あたり料金',
    adults: '大人',
    children: '子供',
    infants: '幼児',
    free: '無料',
    maxPeople: '1回の予約につき最大{count}名',
    book: 'このツアーを予約',
    totalFor: '{count}名の合計',
    totalForOne: '1名の合計',
  },
};

function labelFor(locale) {
  return LABELS[locale] || LABELS.en;
}

const BAND_KEYS = ['adults', 'children', 'infants'];
const BAND_TO_KEY = { adults: 'adult', children: 'child', infants: 'infant' };

export default function GroupPriceGrid({
  locale = 'en',
  bands = {},
  maxPerBooking = 0,
  checkoutHref = '',
  initial = null,
  counts: controlledCounts = null,
  onCountsChange = null,
  showSteppers = true,
  showBook = true,
  bookLabel = '',
  compact = false,
  facts = null,
  note = null,
  wrapCard = false,
  cardClassName = '',
  gridFirst = false,
}) {
  const { format } = useCurrency();
  const t = labelFor(locale);
  const controlled = Boolean(controlledCounts && onCountsChange);
  const [localCounts, setLocalCounts] = useState(() => ({
    adults: Math.max(1, Number(initial?.adults) || 1),
    children: Math.max(0, Number(initial?.children) || 0),
    infants: Math.max(0, Number(initial?.infants) || 0),
  }));
  const counts = controlled ? controlledCounts : localCounts;
  const setCounts = (next) => {
    if (controlled) onCountsChange(next);
    else setLocalCounts(next);
  };

  const adultTable = Array.isArray(bands?.adult?.table) ? bands.adult.table : [];
  const guests = BAND_KEYS.reduce((sum, key) => sum + (Number(counts[key]) || 0), 0);
  const atCapacity = maxPerBooking > 0 && guests >= maxPerBooking;

  const quote = useMemo(() => {
    const rows = BAND_KEYS.map((key) => {
      const band = bands?.[BAND_TO_KEY[key]];
      const count = Number(counts[key]) || 0;
      const rate = band ? groupRateFor(band, count) : 0;
      return { key, count, rate, total: Math.round(rate * count * 100) / 100 };
    });
    const total = rows.reduce((sum, row) => sum + row.total, 0);
    return { rows, total: Math.round(total * 100) / 100 };
  }, [bands, counts]);

  const adultRate = quote.rows[0]?.rate || 0;
  const perPerson = adultRate > 0 ? format(adultRate) : '';

  const step = (key, delta) => {
    const current = Number(counts[key]) || 0;
    if (delta > 0) {
      if (atCapacity) return;
      if (key === 'adults' && maxPerBooking > 0 && current >= maxPerBooking) return;
    }
    const floor = key === 'adults' ? 1 : 0;
    const next = Math.max(floor, current + delta);
    if (next === current) return;
    setCounts({ ...counts, [key]: next });
  };

  const bookHref = (() => {
    if (!checkoutHref) return '';
    const join = checkoutHref.includes('?') ? '&' : '?';
    return `${checkoutHref}${join}adults=${counts.adults}&children=${counts.children}&infants=${counts.infants}`;
  })();

  const chip = (size, price) => {
    const selected = Number(counts.adults) === Number(size);
    return (
      <button
        key={size}
        type="button"
        onClick={() => setCounts({ ...counts, adults: Number(size) })}
        aria-pressed={selected}
        style={{
          border: selected ? '1px solid var(--gold-500, #C59B27)' : '1px solid var(--border-medium, rgba(15,41,66,.14))',
          borderRadius: '12px',
          background: selected ? 'linear-gradient(135deg, var(--gold-400, #D4AF37) 0%, var(--gold-500, #C59B27) 100%)' : 'var(--bg-secondary, #fff)',
          boxShadow: selected ? '0 6px 16px rgba(197,155,39,0.28)' : 'none',
          padding: compact ? '6px 2px 5px' : '8px 2px 7px',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '2px',
          lineHeight: 1.15,
          fontFamily: 'inherit',
        }}
      >
        <span style={{ fontSize: '10.5px', fontWeight: 500, color: selected ? '#4A3504' : 'var(--text-tertiary, #64748B)', opacity: selected ? 0.8 : 1 }}>{size}</span>
        <span style={{ fontSize: compact ? '12.5px' : '13.5px', fontWeight: 600, color: selected ? '#2B1F02' : 'var(--text-primary, #0F172A)', fontFamily: 'var(--font-en, inherit)' }}>{format(price)}</span>
      </button>
    );
  };

  const stepper = (key, label, sub) => {
    const value = Number(counts[key]) || 0;
    const canMinus = value > (key === 'adults' ? 1 : 0);
    const canPlus = !atCapacity && !(key === 'adults' && maxPerBooking > 0 && value >= maxPerBooking);
    const round = (enabled) => ({
      width: '30px',
      height: '30px',
      borderRadius: '50%',
      border: '1px solid var(--border-medium, rgba(15,41,66,.14))',
      background: 'var(--bg-secondary, #fff)',
      color: enabled ? 'var(--text-primary, #0F172A)' : '#c3ccd6',
      fontSize: '16px',
      lineHeight: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: enabled ? 'pointer' : 'default',
      padding: 0,
      fontFamily: 'inherit',
    });
    return (
      <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 0', borderTop: key === 'adults' ? 'none' : '1px solid var(--border-subtle, rgba(15,41,66,.08))' }}>
        <div>
          <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary, #0F172A)' }}>{label}</div>
          {sub ? <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary, #64748B)', marginTop: '2px' }}>{sub}</div> : null}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button type="button" aria-label={`- ${label}`} onClick={() => step(key, -1)} disabled={!canMinus} style={round(canMinus)}>−</button>
          <span style={{ minWidth: '18px', textAlign: 'center', fontSize: '14.5px', fontWeight: 600, color: value > 0 ? 'var(--text-primary, #0F172A)' : '#9aa6b5', fontFamily: 'var(--font-en, inherit)' }}>{value}</span>
          <button type="button" aria-label={`+ ${label}`} onClick={() => step(key, 1)} disabled={!canPlus} style={{ ...round(canPlus), background: canPlus ? 'linear-gradient(135deg, var(--gold-400, #D4AF37) 0%, var(--gold-500, #C59B27) 100%)' : 'var(--bg-secondary, #fff)', borderColor: canPlus ? 'var(--gold-500, #C59B27)' : 'var(--border-subtle, rgba(15,41,66,.08))', color: canPlus ? '#2B1F02' : '#c3ccd6', fontWeight: 600 }}>+</button>
        </div>
      </div>
    );
  };


  function childSub() {
    const band = bands?.child;
    if (!band) return '';
    if (band.mode === 'group') {
      const rate = groupRateFor(band, Number(counts.children) || 0);
      return rate > 0 ? `${format(rate)} ${t.perPerson}` : t.free;
    }
    return band.fixedPrice > 0 ? `${format(band.fixedPrice)} ${t.perPerson}` : t.free;
  }

  function infantSub() {
    const band = bands?.infant;
    if (!band) return '';
    if (band.mode === 'group') {
      const rate = groupRateFor(band, Number(counts.infants) || 0);
      return rate > 0 ? `${format(rate)} ${t.perPerson}` : t.free;
    }
    return band.fixedPrice > 0 ? `${format(band.fixedPrice)} ${t.perPerson}` : t.free;
  }

  const gap = compact ? '10px' : '12px';
  const bookLink = showBook && bookHref ? (
    <a href={bookHref} className="btn btn-primary" style={{ display: 'block', textAlign: 'center', width: '100%', padding: '0.9rem 1rem' }}>
      {bookLabel || t.book}
    </a>
  ) : null;

  const priceBlock = perPerson ? (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flexWrap: 'wrap' }}>
        <span style={{ fontFamily: 'var(--font-title, Georgia, serif)', fontSize: compact ? '1.5rem' : '1.8rem', fontWeight: 700, color: 'var(--text-primary, #0F172A)', lineHeight: 1.1 }}>{perPerson}</span>
        <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary, #64748B)' }}>{t.perPerson}</span>
      </div>
      {guests > 0 ? (
        <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary, #64748B)', marginTop: '4px' }}>
          {guests === 1 && t.totalForOne ? t.totalForOne : t.totalFor.replace('{count}', String(guests))} · <strong style={{ color: 'var(--text-primary, #0F172A)' }}>{format(quote.total)}</strong>
        </div>
      ) : null}
    </div>
  ) : null;

  const gridBlock = adultTable.length > 0 ? (
    <div>
      <div style={{ fontSize: '10.5px', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-tertiary, #64748B)', fontWeight: 600, marginBottom: '8px' }}>{t.selectSize}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(58px, 1fr))', gap: '7px' }}>
        {adultTable.map((row) => chip(row.size, row.price))}
      </div>
      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary, #64748B)', marginTop: '8px', textAlign: 'center' }}>{t.caption}</div>
    </div>
  ) : null;

  const cardBlocks = (
    <>
      {gridFirst ? gridBlock : priceBlock}
      {gridFirst ? priceBlock : gridBlock}

      {showSteppers ? (
        <div style={{ borderTop: '1px solid var(--border-subtle, rgba(15,41,66,.08))', paddingTop: '2px' }}>
          {stepper('adults', t.adults, perPerson ? `${perPerson} ${t.perPerson}` : '')}
          {bands?.child && bands.child.mode !== 'free' ? stepper('children', t.children, childSub()) : stepper('children', t.children, t.free)}
          {bands?.infant && bands.infant.mode !== 'free' ? stepper('infants', t.infants, infantSub()) : stepper('infants', t.infants, t.free)}
        </div>
      ) : null}

      {maxPerBooking > 0 ? (
        <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary, #64748B)' }}>👥 {t.maxPeople.replace('{count}', String(maxPerBooking))}</div>
      ) : null}
    </>
  );

  // The trip rail closes the card after the group limit, so the facts row, the
  // book button and its note sit on the page under the card. The checkout and
  // the category modal pass no wrapCard and keep every block inside their card.
  if (wrapCard) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap }}>
        <div className={cardClassName} style={{ display: 'flex', flexDirection: 'column', gap }}>{cardBlocks}</div>
        {facts}
        {bookLink}
        {note}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap }}>
      {cardBlocks}
      {facts}
      {bookLink}
      {note}
    </div>
  );
}
