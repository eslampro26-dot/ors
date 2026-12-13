// Room categories and the price a package really sells at.
//
// A package can be priced in two ways: a package-level price, or the rates on
// its room categories. The admin form leaves the package price empty when the
// price lives in the rooms, so every surface that shows a price has to resolve
// the two in the same order, and a room with no rate is not a room option.

const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** The positive per-night rates a room category carries. */
export function roomRates(room) {
  if (!room) return [];
  return [room.priceSingle, room.priceDouble, room.priceTriple].map(positive).filter((n) => n > 0);
}

/** True when at least one room category carries a real rate. */
export function hasRealRoomRates(rooms) {
  return lowestRoomRate(rooms) > 0;
}

/** The lowest per-night rate across the room categories, or 0. */
export function lowestRoomRate(rooms) {
  if (!Array.isArray(rooms)) return 0;
  const rates = rooms.flatMap(roomRates);
  return rates.length > 0 ? Math.min(...rates) : 0;
}

/**
 * The price a package actually sells at: its own price when it has one,
 * otherwise the cheapest rate on its room categories. 0 when it has neither.
 */
export function resolvedPackagePrice(item) {
  const own = positive(item?.price) || positive(item?.economyPrice);
  if (own > 0) return own;
  return lowestRoomRate(item?.hotelRooms);
}

/** Where the resolved price came from, for labels that have to be honest. */
export function packagePriceSource(item) {
  const own = positive(item?.price) || positive(item?.economyPrice);
  if (own > 0) return 'package';
  return lowestRoomRate(item?.hotelRooms) > 0 ? 'rooms' : 'none';
}
