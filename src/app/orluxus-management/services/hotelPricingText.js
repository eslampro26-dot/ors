// Arabic wording for the hotel pricing validators.
//
// The validators in lib/hotelPricing.js return codes, not sentences: they are
// pure and language-free so the server and the panel can share them. This is
// where a code becomes something the owner reads.

const MESSAGES = {
  missing_period: 'لم تُدخل أي بيانات للفترة.',
  missing_room: 'اختر تصنيف الغرفة.',
  unknown_room: 'تصنيف الغرفة هذا ليس من غرف الفندق.',
  invalid_range: 'التواريخ غير صحيحة: تاريخ النهاية يجب أن يكون بعد البداية.',
  invalid_rate: 'أدخل سعراً صحيحاً: لا يقل عن صفر، وسعر واحد على الأقل أكبر من صفر.',
  overlap: 'هذه الفترة تتعارض مع فترة أخرى لنفس الغرفة. لا يمكن أن تتقاطع فترتان.',
  missing_promotion: 'لم تُدخل أي بيانات للعرض.',
  missing_scope: 'حدد: العرض للفندق كله أم لتصنيف غرفة واحد.',
  invalid_type: 'حدد نوع الخصم: نسبة مئوية أم مبلغ ثابت.',
  invalid_value: 'قيمة الخصم يجب أن تكون أكبر من صفر، والنسبة لا تتجاوز 100.',
  invalid_date: 'أحد التواريخ غير صحيح.',
  invalid_window: 'نهاية الفترة لا يمكن أن تسبق بدايتها.',
  no_end: 'العرض يحتاج نهاية: آخر تاريخ للبيع، أو آخر تاريخ للإقامة، أو تواريخ محددة.',
  min_nights_invalid: 'أقل عدد ليالي يجب أن يكون رقماً صحيحاً.',
  min_nights_exceeds_window: 'أقل عدد ليالي أكبر من مدة العرض نفسها، فلن يتحقق أبداً.',
  missing_stop_sale: 'لم تُدخل أي بيانات لإيقاف البيع.',
};

/**
 * One validator error, in Arabic.
 * @param {{code: string, message?: string}} error
 * @returns {string}
 */
export function arabicPricingError(error) {
  if (!error) return 'قيمة غير صالحة.';
  const base = MESSAGES[error.code];
  if (base) return base;
  return error.message || 'قيمة غير صالحة.';
}

/** The Arabic sentence for the first error a validator returned, or ''. */
export function firstArabicError(result) {
  if (!result || result.ok) return '';
  return arabicPricingError((result.errors || [])[0]);
}
