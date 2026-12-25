// Display helpers for text that comes out of Firestore. The data is never
// rewritten; only what we render is cleaned.
import { htmlToText, looksLikeHtml } from './richText';

export function cleanTitle(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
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
