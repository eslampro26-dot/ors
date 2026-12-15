export function getGoogleMapsApiKey() {
  // The key comes from the environment only. A baked copy used to live here,
  // base64-encoded; it was a credential in the repository, so it is gone. With
  // the variable unset, map embeds render without a key and the console says so.
  const key = typeof process !== 'undefined' ? process.env?.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '' : '';
  if (!key && typeof console !== 'undefined') {
    console.warn('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is not set: map embeds will render without a key.');
  }
  return key;
}

export function buildGoogleMapsEmbedUrl(locationOrQuery, fallbackQuery = '') {
  if (!locationOrQuery && !fallbackQuery) return '';
  let q = String(locationOrQuery || '').trim();
  if (!q || q.startsWith('http')) {
    const qMatch = q.match(/[?&](?:q|query)=([^&]+)/);
    const dataCoordMatch = q.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
    const atMatch = q.match(/@(-?\d+\.\d+,-?\d+\.\d+)/);
    const placeMatch = q.match(/\/place\/([^/@?]+)/);
    if (qMatch) {
      q = decodeURIComponent(qMatch[1].replace(/\+/g, ' '));
    } else if (dataCoordMatch) {
      q = `${dataCoordMatch[1]},${dataCoordMatch[2]}`;
    } else if (atMatch) {
      q = atMatch[1];
    } else if (placeMatch) {
      q = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '));
    } else if (fallbackQuery && String(fallbackQuery).trim()) {
      q = String(fallbackQuery).trim();
    } else {
      q = 'Hurghada, Red Sea, Egypt';
    }
  }
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&t=&z=14&ie=UTF8&iwloc=&output=embed`;
}
