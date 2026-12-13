// The admin's "Display 'Starting From' Price" is a showcase number.
//
// It is never the amount the customer is charged: the tier price (or the base
// price) is what the server recomputes and charges at checkout. So the site
// shows the real price as the price, and this field next to it as the offer,
// in every pricing mode — with tiers on or off. Showing the offer alone, or
// instead of the real price, is what made the offer look like the real price.
//
// Returns null when there is no offer to show: no value, a zero/negative
// value, or a value that is not below the real price (an "offer" that is the
// same or higher is not an offer and must not be advertised).
export function offerPriceOf(item, chargedPrice) {
  const display = Number(item?.displayPrice);
  const charged = Number(chargedPrice);
  if (!Number.isFinite(display) || display <= 0) return null;
  if (!Number.isFinite(charged) || charged <= 0) return null;
  if (display >= charged) return null;
  return Math.round(display * 100) / 100;
}
