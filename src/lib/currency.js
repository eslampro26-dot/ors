// Multi-Currency and Exchange Rate Configuration for ORLUXUS
// Base catalog prices are defined in EUR (€)

export const SUPPORTED_CURRENCIES = {
  EUR: {
    code: 'EUR',
    symbol: '€',
    nameEn: 'Euro',
    nameAr: 'يورو',
    flag: '🇪🇺',
    decimals: 0
  },
  USD: {
    code: 'USD',
    symbol: '$',
    nameEn: 'US Dollar',
    nameAr: 'دولار أمريكي',
    flag: '🇺🇸',
    decimals: 0
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    nameEn: 'British Pound',
    nameAr: 'جنيه إسترليني',
    flag: '🇬🇧',
    decimals: 0
  },
  SAR: {
    code: 'SAR',
    symbol: 'SAR',
    nameEn: 'Saudi Riyal',
    nameAr: 'ريال سعودي',
    flag: '🇸🇦',
    decimals: 0
  },
  EGP: {
    code: 'EGP',
    symbol: 'EGP',
    nameEn: 'Egyptian Pound',
    nameAr: 'جنيه مصري',
    flag: '🇪🇬',
    decimals: 0
  }
};

// EGP checkout prices use the business's fixed EUR conversion rate.
export const EUR_TO_EGP_RATE = 60.5;

// Fallback exchange rates relative to 1 EUR; EGP uses the fixed business rate above.
export const DEFAULT_EXCHANGE_RATES = {
  EUR: 1.0,
  USD: 1.08,
  GBP: 0.85,
  SAR: 4.05,
  EGP: EUR_TO_EGP_RATE
};

// The currencies a guest can pick. EUR is the base the catalogue is priced in;
// EGP is the currency every gateway charges in; USD is the third display option.
// Anything else stays in SUPPORTED_CURRENCIES for older stored values but is not
// offered, so the switcher can never show a price the checkout cannot charge.
export const OFFERED_CURRENCIES = ['EUR', 'EGP', 'USD'];

export const DEFAULT_CURRENCY = 'EUR';

/**
 * Converts an amount from base EUR to the specified target currency
 */
export function convertFromEur(amountEur, targetCurrency = 'EUR', rates = DEFAULT_EXCHANGE_RATES) {
  const num = Number(amountEur) || 0;
  if (num <= 0) return 0;
  const rate = rates[targetCurrency] || DEFAULT_EXCHANGE_RATES[targetCurrency] || 1.0;
  return Math.round(num * rate);
}

/**
 * Calculates the exact EGP settlement amount for any currency and amount
 */
export function calculateEgpSettlement(amount, fromCurrency = 'EUR', rates = DEFAULT_EXCHANGE_RATES) {
  const num = Number(amount) || 0;
  if (num <= 0) return { egpAmount: 0, appliedRate: rates.EGP || EUR_TO_EGP_RATE };

  const currentRates = { ...DEFAULT_EXCHANGE_RATES, ...rates };
  const fromRate = currentRates[fromCurrency] || 1.0;
  const egpRate = currentRates.EGP || EUR_TO_EGP_RATE;

  // Convert to EUR base first, then to EGP
  const amountInEur = fromCurrency === 'EUR' ? num : num / fromRate;
  const egpAmount = Math.round(amountInEur * egpRate);
  const directEgpRate = fromCurrency === 'EGP' ? 1.0 : (egpAmount / num);

  return {
    egpAmount: roundMoney(egpAmount),
    appliedRate: Number(directEgpRate.toFixed(3)),
    amountInEur: Number(amountInEur.toFixed(2))
  };
}

/** Rounds a money value to two decimals for display and arithmetic. */
export const roundMoney = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/**
 * Money as a person reads it: a whole number in the currency's own notation.
 * Displayed prices are whole units (€26, $28, 1,573 EGP) because the catalogue
 * is priced in whole units and a decimal would suggest a precision the charge
 * does not have: the EGP charge is rounded to the pound by the gateway.
 * The amount is expected to already be in `currency`.
 */
export function formatMoney(amount, currency = DEFAULT_CURRENCY, { decimals = 0 } = {}) {
  const code = SUPPORTED_CURRENCIES[currency] ? currency : DEFAULT_CURRENCY;
  const value = decimals > 0
    ? Math.round((Number(amount) || 0) * 100) / 100
    : Math.round(Number(amount) || 0);
  const grouped = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals > 0 ? 2 : 0,
    maximumFractionDigits: decimals > 0 ? 2 : 0,
  });
  return code === 'EGP' ? `${grouped} EGP` : `${SUPPORTED_CURRENCIES[code].symbol}${grouped}`;
}

/** The same, from a base-EUR amount: converts, then formats. */
export function formatEurIn(amountEur, currency = DEFAULT_CURRENCY, rates = DEFAULT_EXCHANGE_RATES) {
  return formatMoney(convertFromEur(amountEur, currency, rates), currency);
}

/**
 * Formats a dual price display (e.g. €500 (approx. 26,750 EGP))
 */
export function formatDualPrice(amountEur, targetCurrency = 'EUR', rates = DEFAULT_EXCHANGE_RATES, isAr = false) {
  const numEur = Number(amountEur) || 0;
  const targetCurr = SUPPORTED_CURRENCIES[targetCurrency] || SUPPORTED_CURRENCIES.EUR;
  const converted = convertFromEur(numEur, targetCurrency, rates);
  const { egpAmount } = calculateEgpSettlement(numEur, 'EUR', rates);

  // Money is rounded to two decimals before display: floating-point arithmetic
  // was reaching customers as EUR52.650000000000006.
  const fmt = (n) => roundMoney(n).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const primaryFormatted = `${targetCurr.symbol}${fmt(converted)}`;
  const egpFormatted = `${fmt(egpAmount)} ${isAr ? 'ج.م' : 'EGP'}`;

  return {
    primaryFormatted,
    convertedAmount: roundMoney(converted),
    targetCurrency: targetCurr.code,
    symbol: targetCurr.symbol,
    egpAmount: roundMoney(egpAmount),
    egpFormatted,
    dualText: targetCurr.code === 'EGP' ? egpFormatted : `${primaryFormatted} (${isAr ? 'تقريباً' : 'approx.'} ${egpFormatted})`
  };
}
