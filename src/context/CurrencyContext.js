'use client';

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  SUPPORTED_CURRENCIES,
  OFFERED_CURRENCIES,
  DEFAULT_EXCHANGE_RATES,
  DEFAULT_CURRENCY,
  convertFromEur,
  calculateEgpSettlement,
  formatMoney,
  formatDualPrice,
} from '@/lib/currency';

const CurrencyContext = createContext(null);

// The same choice is kept in a cookie as well as localStorage: server-rendered
// pages (trip and package pages) never see localStorage, and they need to print
// prices in the currency the guest picked.
export const CURRENCY_COOKIE = 'orluxus_currency';

const offered = OFFERED_CURRENCIES
  .filter((code) => SUPPORTED_CURRENCIES[code])
  .map((code) => SUPPORTED_CURRENCIES[code]);

function writeCurrencyCookie(code) {
  try {
    document.cookie = `${CURRENCY_COOKIE}=${code}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  } catch (e) {
    // A blocked cookie must not break the currency switch.
  }
}

function cookieCurrency() {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${CURRENCY_COOKIE}=([^;]*)`));
  const value = match ? decodeURIComponent(match[1]).toUpperCase() : '';
  return OFFERED_CURRENCIES.includes(value) ? value : null;
}

/**
 * The currency this browser should open in: the saved choice, else the cookie
 * the server-rendered pages already used, so the first paint and the pages
 * around it agree.
 */
function savedCurrency() {
  if (typeof window === 'undefined') return null;
  try {
    const saved = String(localStorage.getItem(CURRENCY_COOKIE) || '').toUpperCase();
    if (OFFERED_CURRENCIES.includes(saved)) return saved;
  } catch (e) {
    // localStorage can be blocked; the cookie below still carries the choice.
  }
  return cookieCurrency();
}

export function CurrencyProvider({ children, initialCurrency = DEFAULT_CURRENCY }) {
  const router = useRouter();
  // The server read the cookie and rendered its markup in this currency, so the
  // first client render must start there too: otherwise a slow connection
  // flashes the base currency and swaps it after hydration.
  const startingCurrency = OFFERED_CURRENCIES.includes(initialCurrency) ? initialCurrency : DEFAULT_CURRENCY;
  const [currency, setCurrencyState] = useState(startingCurrency);
  const [rates, setRates] = useState(DEFAULT_EXCHANGE_RATES);
  const [ratesMeta, setRatesMeta] = useState({ updatedAt: {}, source: {}, stale: {}, ageDays: {} });
  const [isLoading, setIsLoading] = useState(true);

  // 1. The guest's saved choice, defaulting to the base currency.
  useEffect(() => {
    const saved = savedCurrency();
    const initial = saved || startingCurrency;
    setCurrencyState(initial);
    writeCurrencyCookie(initial);
    try {
      localStorage.setItem(CURRENCY_COOKIE, initial);
    } catch (e) {
      // localStorage can be blocked; the cookie above still carries the choice.
    }
  }, []);

  // 2. The admin-managed table. It is read once per page load and re-read on
  // focus, not polled: these rates change when the admin edits them, not by the
  // minute, and the EGP row is the amount a booking is charged at.
  useEffect(() => {
    let isMounted = true;
    async function fetchRates() {
      try {
        const res = await fetch('/api/exchange-rates', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data?.rates && isMounted) {
            setRates({ ...DEFAULT_EXCHANGE_RATES, ...data.rates });
            setRatesMeta({
              updatedAt: data.updatedAt || {},
              source: data.source || {},
              stale: data.stale || {},
              ageDays: data.ageDays || {},
            });
          }
        }
      } catch (err) {
        console.warn('Could not fetch the currency rates:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    fetchRates();
    const onFocus = () => fetchRates();
    window.addEventListener('focus', onFocus);
    return () => {
      isMounted = false;
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  // 3. Change the currency. Stored exactly like the language choice.
  const setCurrency = useCallback((newCurrency) => {
    if (!OFFERED_CURRENCIES.includes(newCurrency)) return;
    setCurrencyState(newCurrency);
    writeCurrencyCookie(newCurrency);
    try {
      localStorage.setItem(CURRENCY_COOKIE, newCurrency);
    } catch (e) {
      console.warn('Could not save the currency preference:', e);
    }
    // Server-rendered pages print their prices in the currency cookie they were
    // rendered with, so they follow the new choice only when the server renders
    // again. Same rule as the language switch: no manual reload.
    try {
      router.refresh();
    } catch (e) {
      // A refresh that cannot run must not break the switch itself.
    }
  }, [router]);

  // Base-EUR amount in the active currency (a number).
  const convert = useCallback((amountEur) => convertFromEur(amountEur, currency, rates), [currency, rates]);

  // Base-EUR amount as the guest should read it, e.g. "€26", "1,573 EGP", "$28".
  const format = useCallback((amountEur) => formatMoney(convertFromEur(amountEur, currency, rates), currency), [currency, rates]);

  // Base-EUR amount in the active currency with cents. Used where a column of
  // figures has to add up exactly (the checkout summary in a non-base currency);
  // cards and detail pages keep whole numbers.
  const convertPrecise = useCallback((amountEur) => {
    const rate = rates?.[currency] || 1;
    return Math.round(((Number(amountEur) || 0) * rate + Number.EPSILON) * 100) / 100;
  }, [currency, rates]);

  const formatPrecise = useCallback((amountEur) => formatMoney(convertPrecise(amountEur), currency, { decimals: 2 }), [convertPrecise, currency]);

  // An amount already in a given currency, formatted.
  const formatIn = useCallback((amount, code = currency) => formatMoney(amount, code), [currency]);

  // What the gateway will charge for a base-EUR total: always EGP, at the rate
  // in the table. This is the figure the checkout states as the charge.
  const charge = useCallback((amountEur) => {
    const settlement = calculateEgpSettlement(Number(amountEur) || 0, 'EUR', rates);
    return {
      currency: 'EGP',
      amount: settlement.egpAmount,
      // The table's own rate: the number the admin set, not a rate back-derived
      // from the rounded charge.
      rate: rates?.EGP || DEFAULT_EXCHANGE_RATES.EGP,
      rateUpdatedAt: ratesMeta.updatedAt?.EGP || null,
      rateSource: ratesMeta.source?.EGP || 'default',
    };
  }, [rates, ratesMeta]);

  const getEgpSettlement = useCallback((amount, fromCurrency = currency) => {
    return calculateEgpSettlement(amount, fromCurrency, rates);
  }, [currency, rates]);

  const formatDual = useCallback((amountEur, isAr = false) => {
    return formatDualPrice(amountEur, currency, rates, isAr);
  }, [currency, rates]);

  return (
    <CurrencyContext.Provider
      value={{
        currency,
        setCurrency,
        currencyDetails: SUPPORTED_CURRENCIES[currency] || SUPPORTED_CURRENCIES.EUR,
        supportedCurrencies: SUPPORTED_CURRENCIES,
        offeredCurrencies: offered,
        rates,
        ratesMeta,
        convert,
        convertPrecise,
        format,
        formatPrecise,
        formatIn,
        charge,
        getEgpSettlement,
        formatDual,
        isLoading,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const context = useContext(CurrencyContext);
  if (!context) {
    // Safe fallback when a component renders outside the provider.
    return {
      currency: DEFAULT_CURRENCY,
      setCurrency: () => {},
      currencyDetails: SUPPORTED_CURRENCIES.EUR,
      supportedCurrencies: SUPPORTED_CURRENCIES,
      offeredCurrencies: offered,
      rates: DEFAULT_EXCHANGE_RATES,
      ratesMeta: { updatedAt: {}, source: {}, stale: {}, ageDays: {} },
      convert: (amt) => convertFromEur(amt, DEFAULT_CURRENCY, DEFAULT_EXCHANGE_RATES),
      convertPrecise: (amt) => Math.round((Number(amt) || 0) * 100) / 100,
      formatPrecise: (amt) => formatMoney(Number(amt) || 0, DEFAULT_CURRENCY, { decimals: 2 }),
      format: (amt) => formatMoney(convertFromEur(amt, DEFAULT_CURRENCY, DEFAULT_EXCHANGE_RATES), DEFAULT_CURRENCY),
      formatIn: (amt, code = DEFAULT_CURRENCY) => formatMoney(amt, code),
      charge: (amt) => {
        const settlement = calculateEgpSettlement(Number(amt) || 0, 'EUR', DEFAULT_EXCHANGE_RATES);
        return { currency: 'EGP', amount: settlement.egpAmount, rate: settlement.appliedRate, rateUpdatedAt: null, rateSource: 'default' };
      },
      getEgpSettlement: (amt) => calculateEgpSettlement(amt, DEFAULT_CURRENCY, DEFAULT_EXCHANGE_RATES),
      formatDual: (amt, isAr) => formatDualPrice(amt, DEFAULT_CURRENCY, DEFAULT_EXCHANGE_RATES, isAr),
      isLoading: false,
    };
  }
  return context;
}
