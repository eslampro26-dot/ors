// What a card may advertise.
//
// The admin's "Display Starting From Price" field is a showcase number that is
// not bookable, so a card must never carry it. What a card shows instead is the
// cheapest price the record actually sells at, across the options inside it: its
// tiers, or its package price, or its room rates. The number on the card is then
// always one the customer can book, and the detail page and the booking flow
// itemise the same list, so the cheapest of those items equals the card.
//
// One record holds different prices on purpose (a package at 300 next to add-ons
// at 20, 10, 10): the card says "from 10" and the customer finds those same
// prices inside.

import { roomRates } from './rooms.js';

const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

/**
 * Every price a record can actually be booked at, cheapest first.
 * @param {Object} options
 * @param {Array} [options.tiers] tier objects from getTripTiers, when the record has them
 * @param {Object} [options.record] the stored document
 * @returns {number[]}
 */
export function bookablePrices({ tiers, record } = {}) {
  const prices = [];

  if (Array.isArray(tiers) && tiers.length) {
    // A tiered record sells per person at each tier price.
    for (const tier of tiers) {
      const price = positive(tier?.price);
      if (price) prices.push(price);
    }
  }

  if (!prices.length && record) {
    // A record with its own price, with or without tiers switched on.
    for (const value of [record.price, record.economyPrice]) {
      const price = positive(value);
      if (price) prices.push(price);
    }
  }

  if (!prices.length && record) {
    // Priced by its room categories: the cheapest real rate is the from-price.
    for (const room of Array.isArray(record.hotelRooms) ? record.hotelRooms : []) {
      for (const rate of roomRates(room)) prices.push(Math.round(rate * 100) / 100);
    }
  }

  return [...new Set(prices)].sort((a, b) => a - b);
}

/** The cheapest bookable price, or null when the record sells nothing priced. */
export function fromPriceOf(options) {
  const prices = bookablePrices(options);
  return prices.length ? prices[0] : null;
}
