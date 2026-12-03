'use client';

import { useCurrency } from '@/context/CurrencyContext';
import { useLanguage } from '@/context/LanguageContext';
import { EUR_TO_EGP_RATE } from '@/lib/currency';

/**
 * Renders an amount in the active currency (EUR/USD/etc.) with its live EGP equivalent underneath.
 * e.g., €50.00
 *       approx. 2,675 EGP
 */
export default function DualPrice({
  amount,
  baseCurrency = '€',
  style = {},
  className = '',
  color = 'var(--gold-500)',
  fontSize = 'inherit'
}) {
  const { currency, formatDual, rates } = useCurrency();
  useLanguage();

  const num = Number(amount) || 0;
  const isBaseEgp = baseCurrency === 'EGP' || baseCurrency === 'ج.م';
  const effectiveEur = isBaseEgp ? (num / (rates?.EGP || EUR_TO_EGP_RATE)) : num;

  const dual = formatDual(effectiveEur, false);

  return (
    <div className={className} style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 1.25, ...style }}>
      <span style={{ fontFamily: 'var(--font-en)', color, fontSize, fontWeight: '800' }}>
        {currency === 'EGP' ? `€${effectiveEur.toFixed(2)}` : dual.primaryFormatted}
      </span>
      <span style={{ fontSize: '0.72em', color: 'var(--text-tertiary)', fontWeight: '500' }}>
        approx. {dual.egpFormatted}
      </span>
    </div>
  );
}
