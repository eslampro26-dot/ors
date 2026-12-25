// Display helpers for text that comes out of Firestore. The data is never
// rewritten; only what we render is cleaned.
import { htmlToText, looksLikeHtml } from './richText';

export function cleanTitle(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

// The readable text of a stored rich-text field, for places that need a plain
// sentence rather than markup: the card excerpt and a FAQ answer. The stored
// HTML is never rewritten, only flattened for that one rendering.
export function plainText(value, maxLength = 0) {
  const text = String(value || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!maxLength || text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:.\u2013-]$/, '')}\u2026`;
}

// Only catalog wording; never imply amenities from a generic tier fallback.
export function tripTierExcerpt(trip, tierId, locale = 'en') {
  const cap = locale.charAt(0).toUpperCase() + locale.slice(1);
  const candidates = tierId === 'business' ? [trip[`businessDesc${cap}`], trip.businessDesc] : tierId === 'vip' ? [trip[`vipDesc${cap}`], trip.vipDesc] : [
    trip[`tripDescription${cap}`], trip.economyDesc, trip[`description${cap}`],
    trip.tripDescriptionEn, trip.descriptionEn, trip.tripDescription, trip.description,
  ];
  for (const value of candidates) {
    if (typeof value !== 'string') continue;
    // A description written in the admin's editor is markup. The card shows one
    // line of words, never the tags: reading economyDesc raw printed
    // "<p>Standard Transfer Service</p><p>Enjoy…" on every English card whose
    // text lives only in the category description box.
    const plain = looksLikeHtml(value) ? htmlToText(value) : value;
    const first = plain.trim().split(/\r?\n/)[0].trim();
    if (first) return first;
  }
  return '';
}
