// The money a booking totals to.
//
// Pure: no imports, no database, no clock. The checkout quote and the bookings
// route both call it, so the total on screen is the total stored and charged.
//
// Order of the deductions, which is the order the guest reads on the checkout:
//   1. the hotel's own offers (promotionDiscount, priced by lib/hotelPricing),
//   2. a promo code on what is left,
//   3. 14% hotel tax on the result.
// With no offers this is the arithmetic the checkout has always used, to the
// cent, which is what the parity test against the live catalogue checks.
//
// @param {Object} input
// @param {number} input.originalAmount   pre-discount EUR total from computeBookingQuote
// @param {boolean} input.isHotel
// @param {number} [input.promotionDiscount] the hotel's own offers, in EUR
// @param {number} [input.discountValue]  validated promo value (percent or fixed)
// @param {string} [input.discountType]   'percentage' | anything else for a fixed amount
// @param {number} [input.travelers]
// @returns {{originalAmount: number, promotionDiscount: number, afterPromotions: number,
//   discountAmount: number, afterDiscount: number, taxAmount: number, finalAmount: number,
//   taxRate: number}}

const round2 = (n) => Math.round(n * 100) / 100;
const toNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function computeBookingTotals({
  originalAmount,
  isHotel,
  discountValue = 0,
  discountType = 'fixed',
  travelers = 1,
  promotionDiscount = 0,
} = {}) {
  const original = round2(Math.max(0, toNum(originalAmount)));

  // The hotel's own offers come off first: they are a reduction of the price,
  // not a code. A promo code then applies to what is left, and the hotel tax is
  // charged on the final subtotal. With no offers this is the arithmetic the
  // checkout has always used, to the cent.
  const promotion = round2(Math.min(original, Math.max(0, toNum(promotionDiscount))));
  const afterPromotions = round2(original - promotion);

  const value = toNum(discountValue);
  let discountAmount = 0;
  if (value > 0) {
    discountAmount = discountType === 'percentage'
      ? afterPromotions * (value / 100)
      : value * (isHotel ? 1 : Math.max(1, toNum(travelers)));
    discountAmount = round2(Math.min(afterPromotions, Math.max(0, discountAmount)));
  }

  const afterDiscount = round2(afterPromotions - discountAmount);
  const taxRate = isHotel ? 0.14 : 0;
  const finalAmount = round2(afterDiscount * (1 + taxRate));
  const taxAmount = round2(finalAmount - afterDiscount);

  return {
    originalAmount: original,
    promotionDiscount: promotion,
    afterPromotions,
    discountAmount,
    afterDiscount,
    taxAmount,
    finalAmount,
    taxRate,
  };
}
