// What a record can be booked at, and what a card may advertise.
//
// The admin's "Display Starting From Price" field is a showcase number that is
// not bookable, so a card must never carry it. What a card shows instead is the
// cheapest price the record actually sells at, across the options inside it: its
// tiers, or its package price, or its room rates. The number on the card is then
// always one the customer can book, and the checkout itemises the same list, so
// the cheapest of those items equals the card.
//
// One record holds different prices on purpose (a package at 300 next to add-ons
// at 20, 10, 10): the card says "from 10" and the customer finds those same
// prices inside.
//
// Every surface reads the price through this module: the card uses fromPriceOf(),
// the trip page lists bookableOptions(), and the checkout prices the chosen
// option with unitPriceFor(). One source means the card, the detail page and the
// amount asked for at checkout cannot drift apart.

import { roomRates } from './rooms.js';
import { lowestNightlyPrice } from './hotelPricing.js';

const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

const OCCUPANCY_FIELDS = {
  single: 'priceSingle',
  double: 'priceDouble',
  triple: 'priceTriple',
};

/**
 * Every option a record can be booked at, cheapest first.
 *
 * Each option carries what a checkout line needs: an id the booking form sends
 * back, the unit it is priced in ('person' or 'night'), its price, and a label.
 *
 * @param {Object} options
 * @param {Array} [options.tiers] tier objects from getTripTiers, when the record has them
 * @param {Object} [options.record] the stored document
 * @returns {Array<{id: string, kind: string, unit: string, price: number, label: string, names?: Object|null, occupancy?: string}>}
 */
export function bookableOptions({ tiers, record } = {}) {
  const options = [];

  if (Array.isArray(tiers) && tiers.length) {
    // A tiered record sells per person at each tier price.
    for (const tier of tiers) {
      const price = positive(tier?.price);
      if (!price) continue;
      options.push({
        id: String(tier?.id || 'standard'),
        kind: 'tier',
        unit: 'person',
        price,
        label: tier?.names?.en || String(tier?.id || 'Standard'),
        names: tier?.names || null,
      });
    }
  }

  if (!options.length && record) {
    // A record with its own price, with or without tiers switched on.
    const own = positive(record.price);
    const economy = positive(record.economyPrice);
    if (own) {
      options.push({ id: 'standard', kind: 'record', unit: 'person', price: own, label: 'Standard', names: null });
    }
    if (economy && economy !== own) {
      options.push({ id: 'economy', kind: 'record', unit: 'person', price: economy, label: 'Standard', names: null });
    }
  }

  if (!options.length && record) {
    // Priced by its room categories: each occupancy is its own nightly option.
    //
    // The number is the cheapest night that room can actually be sold at, priced
    // by lib/hotelPricing: its pricing periods and its offers included. A card
    // that advertised the stored single rate while the checkout charged a
    // period's rate would be a promise the booking would not keep.
    for (const room of Array.isArray(record.hotelRooms) ? record.hotelRooms : []) {
      const seen = new Set();
      for (const [occupancy, field] of Object.entries(OCCUPANCY_FIELDS)) {
        const stored = positive(room?.[field]);
        if (!stored) continue;
        const price = positive(lowestNightlyPrice({ record, roomId: room.id, occupancy })) || stored;
        if (!price || seen.has(price)) continue;
        seen.add(price);
        options.push({
          id: String(room?.id || 'room'),
          kind: 'room',
          unit: 'night',
          price,
          occupancy,
          label: room?.nameEn || room?.name || room?.nameAr || 'Room',
          names: null,
        });
      }
    }
  }

  return options.sort((a, b) => a.price - b.price);
}

/**
 * Every price a record can actually be booked at, cheapest first.
 * @param {Object} options
 * @param {Array} [options.tiers] tier objects from getTripTiers, when the record has them
 * @param {Object} [options.record] the stored document
 * @returns {number[]}
 */
export function bookablePrices(options = {}) {
  return [...new Set(bookableOptions(options).map((option) => option.price))];
}

/** The cheapest bookable price, or null when the record sells nothing priced. */
export function fromPriceOf(options) {
  const prices = bookablePrices(options);
  return prices.length ? prices[0] : null;
}

/**
 * The price of the option a booking form selected, in the unit that option is
 * priced in. This is the number the checkout multiplies by nights or people, and
 * it comes from the same list the card's from-price is the minimum of.
 *
 * A room with no rate for the chosen occupancy returns price 0 rather than a
 * rate from another occupancy: the caller rejects it instead of charging a
 * different room's price.
 *
 * @param {Object} input
 * @param {Array} [input.tiers]
 * @param {Object} [input.record]
 * @param {string} [input.optionId] the selected tier or room id
 * @param {string} [input.fallbackId] the package-level tier id, when the record uses one
 * @param {string} [input.occupancy] hotel: single|double|triple
 * @returns {{id: string, kind: string, unit: string, price: number, label: string, names: Object|null, occupancy?: string}|null}
 */
export function unitPriceFor({ tiers, record, optionId, fallbackId, occupancy } = {}) {
  const priced = (Array.isArray(tiers) ? tiers : []).filter((tier) => positive(tier?.price));

  if (priced.length) {
    const tier = priced.find((t) => String(t.id) === String(optionId))
      || (fallbackId ? priced.find((t) => String(t.id) === String(fallbackId)) : null)
      || priced[0];
    return {
      id: String(tier.id),
      kind: 'tier',
      unit: 'person',
      price: positive(tier.price),
      label: tier?.names?.en || String(tier.id),
      names: tier?.names || null,
    };
  }

  if (record) {
    const rooms = Array.isArray(record.hotelRooms) ? record.hotelRooms : [];
    const room = rooms.find((r) => String(r.id) === String(optionId))
      || (fallbackId ? rooms.find((r) => String(r.id) === String(fallbackId)) : null)
      || rooms[0];
    if (room) {
      const chosen = String(occupancy || 'double').toLowerCase();
      const field = OCCUPANCY_FIELDS[chosen] || OCCUPANCY_FIELDS.double;
      return {
        id: String(room.id),
        kind: 'room',
        unit: 'night',
        price: positive(room[field]),
        label: room.nameEn || room.name || room.nameAr || 'Room',
        names: null,
        occupancy: OCCUPANCY_FIELDS[chosen] ? chosen : 'double',
      };
    }

    const own = positive(record.price) || positive(record.economyPrice);
    if (own) {
      return { id: 'standard', kind: 'record', unit: 'person', price: own, label: 'Standard', names: null };
    }
  }

  return null;
}

/** True when at least one room category carries a usable nightly rate. */
export function hasRoomPrices(record) {
  const rooms = Array.isArray(record?.hotelRooms) ? record.hotelRooms : [];
  return rooms.some((room) => roomRates(room).length > 0);
}
