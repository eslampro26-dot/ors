// Who pays what, person by person, inside one category.
//
// A category (Economy / Business / VIP) sells to any number of people, and each
// person can carry its own price: 1st person 300, 2nd person 250, 3rd person
// 200. The first person is the category price itself, the second is the
// category's "extra person" price, and from the third on the category's own
// list applies. A list shorter than the party repeats its last price, so a
// group of six still gets a defined price per person.
//
// Records written before per-category lists existed carry one shared list
// (`extraPersonTiers`, persons 3, 4, 5...). That list is still honoured when the
// chosen category has no list of its own, which keeps every existing price
// exactly where it was.
//
// Pure module: no imports, so the pricing rules can be unit-tested on their own.

const toNum = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

// A stored price list may hold blanks and stray text from an old save. A blank
// is not a price of zero, so only real numbers are kept.
const strictNum = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
};

/** A stored price list as usable numbers: finite, non-negative, in order. */
export function cleanPriceList(list) {
  return (Array.isArray(list) ? list : [])
    .map(strictNum)
    .filter((n) => Number.isFinite(n) && n >= 0);
}

/**
 * The per-person prices a category applies from the 3rd person on.
 *
 * The category's own list wins. When it has none, the record's shared list is
 * used, which is what older records were priced by.
 *
 * @param {Object} input
 * @param {Object} [input.tier] one tier from getTripTiers, carrying extraPersonPrices
 * @param {Object} [input.record] the stored document
 * @returns {number[]}
 */
export function extraPersonPrices({ tier, record } = {}) {
  const own = cleanPriceList(tier?.extraPersonPrices);
  if (own.length) return own;
  return cleanPriceList(record?.extraPersonTiers);
}

/**
 * The price of one person in a category.
 *
 * @param {Object} input
 * @param {number} input.person 1 for the first person, 2 for the second, ...
 * @param {number} input.basePrice the category price, what the 1st person pays
 * @param {number} [input.secondPersonPrice] the category's extra-person price
 * @param {number[]} [input.extraPrices] prices from the 3rd person on
 * @returns {number}
 */
export function personPriceFor({ person, basePrice, secondPersonPrice, extraPrices } = {}) {
  const base = toNum(basePrice);
  const second = toNum(secondPersonPrice) > 0 ? toNum(secondPersonPrice) : base;
  const list = cleanPriceList(extraPrices);
  const index = Math.floor(toNum(person)) - 1;
  if (index <= 0) return base;
  if (index === 1) return second;
  if (!list.length) return second;
  return list[Math.min(index - 2, list.length - 1)];
}

/**
 * What every person in the party pays, first to last.
 *
 * @param {Object} input
 * @param {number} input.travelers
 * @param {number} input.basePrice
 * @param {number} [input.secondPersonPrice]
 * @param {number[]} [input.extraPrices]
 * @returns {Array<{person: number, rate: number}>}
 */
export function personPricesFor({ travelers, basePrice, secondPersonPrice, extraPrices } = {}) {
  const count = Math.max(1, Math.floor(toNum(travelers)) || 1);
  const prices = [];
  for (let person = 1; person <= count; person += 1) {
    prices.push({
      person,
      rate: personPriceFor({ person, basePrice, secondPersonPrice, extraPrices }),
    });
  }
  return prices;
}

/**
 * The prices a booking form shows for a category before anyone picks a party
 * size: the first person and the next few, so the operator can see the ladder.
 *
 * @param {Object} input
 * @param {Object} [input.tier]
 * @param {Object} [input.record]
 * @param {number} [input.people] how many rows to return
 * @returns {Array<{person: number, rate: number}>}
 */
export function priceLadder({ tier, record, people = 5 } = {}) {
  return personPricesFor({
    travelers: people,
    basePrice: toNum(tier?.price ?? record?.price),
    secondPersonPrice: toNum(tier?.additionalPersonPrice ?? record?.additionalPersonPrice),
    extraPrices: extraPersonPrices({ tier, record }),
  });
}

/**
 * Only the person prices the operator actually stored, for a public page.
 *
 * priceLadder() fills a fixed number of rows by repeating the last price, which
 * is right for a booking form but wrong on a page that must show the stored
 * ladder and nothing else. This returns one row per stored price: the category
 * price for the 1st person, the category's extra-person price for the 2nd when
 * it is set, and then each price of the category's own list. Each rate comes
 * from personPriceFor, so the page shows exactly what the checkout will charge.
 *
 * @param {Object} input
 * @param {Object} [input.tier]
 * @param {Object} [input.record]
 * @returns {Array<{person: number, rate: number}>} empty when the category has no price
 */
export function storedPriceLadder({ tier, record } = {}) {
  const basePrice = toNum(tier?.price ?? record?.price);
  if (!(basePrice > 0)) return [];
  const secondPersonPrice = toNum(tier?.additionalPersonPrice ?? record?.additionalPersonPrice);
  const extraPrices = extraPersonPrices({ tier, record });
  const count = 1 + (secondPersonPrice > 0 ? 1 : 0) + extraPrices.length;
  const rows = [];
  for (let person = 1; person <= count; person += 1) {
    rows.push({
      person,
      rate: personPriceFor({ person, basePrice, secondPersonPrice, extraPrices }),
    });
  }
  return rows;
}

/**
 * The lowest price one person actually pays, across every category the record
 * sells.
 *
 * This is the number a card or a page headline carries when it says "from":
 * the cheapest rung of the stored per-person ladder, so the customer finds that
 * same price inside. It is never the first person's price alone, which would
 * claim the whole service costs what one traveller pays, and never a number the
 * checkout would not charge.
 *
 * @param {Object} input
 * @param {Array} [input.tiers]
 * @param {Object} [input.record]
 * @returns {number|null} null when the record sells nothing priced
 */
export function lowestPersonPrice({ tiers, record } = {}) {
  const list = Array.isArray(tiers) && tiers.length ? tiers : [null];
  let lowest = null;
  for (const tier of list) {
    for (const row of storedPriceLadder({ tier, record })) {
      if (!(row.rate > 0)) continue;
      if (lowest === null || row.rate < lowest) lowest = row.rate;
    }
  }
  return lowest;
}
