// Display helpers for text that comes out of Firestore. The data is never
// rewritten; only what we render is cleaned.
export function cleanTitle(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}
