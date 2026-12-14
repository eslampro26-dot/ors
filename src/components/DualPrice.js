'use client';

import { useCurrency } from '@/context/CurrencyContext';
import { useLanguage } from '@/context/LanguageContext';
import { EUR_TO_EGP_RATE, formatMoney } from '@/lib/currency';

/**
 * A catalogue price in the currency the guest picked, e.g. "€26", "$28" or
 * "1,573 EGP".
 *
 * One number, in one currency. The old version printed a second "approx. N EGP"
 * line under every price, which read like a second price and never matched the
 * amount actually charged. The charge is stated once, in words, at checkout,
 * from the same rate table this component uses.
 *
 * `amount` is in EUR unless `baseCurrency` says the record stores EGP.
 */
export default function DualPrice({
  amount,
  baseCurrency = '€',
  style = {},
  className = '',
  color = 'var(--gold-500)',
  fontSize = 'inherit'
}) {
  const { currency, rates } = useCurrency();
  useLanguage();

  const num = Number(amount) || 0;
  const isBaseEgp = baseCurrency === 'EGP' || baseCurrency === 'ج.م';
  const effectiveEur = isBaseEgp ? (num / (rates?.EGP || EUR_TO_EGP_RATE)) : num;
  const converted = effectiveEur * (rates?.[currency] || 1);

  return (
    <div className={className} style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 1.25, ...style }}>
      <span style={{ fontFamily: 'var(--font-en)', color, fontSize, fontWeight: '800' }}>
        {formatMoney(converted, currency)}
      </span>
    </div>
  );
}
