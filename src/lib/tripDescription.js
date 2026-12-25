// Which stored description a page shows, in the visitor's language.
//
// The operator writes a service description in one of two places in the admin:
// the trip-level "description" box (stored as tripDescriptionEn plus a
// machine translation per language, tripDescriptionDe ...), or the description
// of a price category (economyDesc / businessDesc / vipDesc, the "Economy class
// description" box). Plenty of records carry their text only in the category
// box, and the save-time translator already reads it from there
// (contentTranslation.sourceOf adds economyDesc for tripDescription), so the
// eight other languages were generated and stored while the English source was
// never filled.
//
// Every page that shows the description reads it through this module, so the
// fallback is the same one the translator used: the visitor's language first,
// then the English source, then the category text the operator actually wrote.
// Nothing is invented and no stored value is rewritten.

import { htmlToText, looksLikeHtml } from './richText';

const capital = (locale) => {
  const value = String(locale || 'en').toLowerCase();
  return value.charAt(0).toUpperCase() + value.slice(1);
};

const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : '');

/**
 * The stored description of one price category, in the visitor's language,
 * falling back to the language the operator wrote it in.
 */
export function tierDescription(trip, tierId, locale = 'en') {
  if (!trip || !tierId) return '';
  const base = `${tierId}Desc`;
  return text(trip[`${base}${capital(locale)}`]) || text(trip[base]);
}

/**
 * The stored description for this trip as the page should show it: the value
 * itself, which may carry markup.
 *
 * `tierId` is the category on screen, so a record whose text lives only in the
 * category boxes shows the category the visitor is looking at.
 */
export function tripDescriptionSource(trip, locale = 'en', { tierId, preferTier = false } = {}) {
  if (!trip) return '';
  const cap = capital(locale);
  const tierBase = tierId ? `${tierId}Desc` : '';
  // Stored in the visitor's own language.
  const tierLocalized = tierBase ? text(trip[`${tierBase}${cap}`]) : '';
  const tripLocalized = text(trip[`tripDescription${cap}`]);
  const descriptionLocalized = text(trip[`description${cap}`]);
  // Stored in the language the operator wrote it in, then the older Arabic
  // fields. The category text is the last resort on the page and the first
  // source on the details panel, which describes the category on screen.
  const tierSource = tierBase ? text(trip[tierBase]) : '';
  const english = [
    text(trip.tripDescriptionEn),
    text(trip.descriptionEn),
    text(trip.tripDescription),
    text(trip.description),
    text(trip.tripDescriptionAr),
    text(trip.descriptionAr),
  ];
  const candidates = preferTier
    ? [tierLocalized, tripLocalized, descriptionLocalized, tierSource, ...english]
    : [tripLocalized, descriptionLocalized, tierLocalized, ...english, tierSource];
  for (const candidate of candidates) {
    const value = text(candidate);
    if (value) return value;
  }
  return '';
}

/**
 * The same description as plain words, for anything that cannot render markup:
 * the page's meta description, structured data, a one-line excerpt.
 */
export function tripDescriptionText(trip, locale = 'en', options) {
  const source = tripDescriptionSource(trip, locale, options);
  return looksLikeHtml(source) ? htmlToText(source) : source;
}

/**
 * True when the record already holds this trip's description in the visitor's
 * language, so nothing has to be translated while the page is open.
 */
export function hasStoredDescription(trip, locale = 'en', { tierId } = {}) {
  if (!trip) return false;
  const cap = capital(locale);
  return Boolean(
    text(trip[`tripDescription${cap}`])
    || text(trip[`description${cap}`])
    || text(trip[`${tierId}Desc${cap}`])
  );
}
