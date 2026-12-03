const GM_B64 = 'QUl6YVN5RFVOWFZEYWlObkhzcnRlT1RpNVRQVjZsZ1hObXhvSjg4';

export function getGoogleMapsApiKey() {
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) {
    return process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  }
  try {
    if (typeof window !== 'undefined' && typeof atob === 'function') {
      return atob(GM_B64);
    }
    return Buffer.from(GM_B64, 'base64').toString('utf-8');
  } catch {
    return '';
  }
}

export function buildGoogleMapsEmbedUrl(locationOrQuery) {
  const key = getGoogleMapsApiKey();
  if (!key || !locationOrQuery) return '';
  let q = String(locationOrQuery).trim();
  if (q.startsWith('http')) {
    const qMatch = q.match(/[?&](?:q|query)=([^&]+)/);
    const atMatch = q.match(/@(-?\d+\.\d+,-?\d+\.\d+)/);
    const placeMatch = q.match(/\/place\/([^/@]+)/);
    if (qMatch) q = decodeURIComponent(qMatch[1]);
    else if (atMatch) q = atMatch[1];
    else if (placeMatch) q = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '));
    else q = 'ORLUXUS Hurghada, Red Sea, Egypt';
  }
  return `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}`;
}
