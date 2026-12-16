import { tripPath } from './trip-url.js';

// Grounding for the site's AI chat: the only facts the assistant is allowed to
// answer from. Built from the same public data the pages render (trips,
// packages, public settings) plus the About/policy summaries, and kept small on
// purpose so every message stays cheap and the model cannot wander.
//
// SERVER ONLY: it reads the catalogue cache and the public settings.

import { SHORT_TEXTS } from './policyTexts.js';

const SUFFIX = { de: 'De', fr: 'Fr', es: 'Es', it: 'It', ru: 'Ru', tr: 'Tr', zh: 'Zh', ja: 'Ja' };

const LOCALE_NAME = {
  ar: 'Arabic', en: 'English', fr: 'French', de: 'German', es: 'Spanish',
  it: 'Italian', ru: 'Russian', tr: 'Turkish', zh: 'Chinese', ja: 'Japanese',
};

// WHITELIST. Nothing else from a catalogue document ever reaches the model:
// no commission tiers, no internal display price, no bookkeeping, no booking or
// customer data. If a field is not named here it is not grounded.
const PUBLIC_FIELDS = [
  'title', 'category', 'duration', 'enableTiers',
  'price', 'childPrice', 'infantPrice', 'additionalPersonPrice',
  'economyPrice', 'businessPrice', 'vipPrice', 'economyChildPrice',
];

const publicView = (item) => {
  const out = {};
  for (const field of PUBLIC_FIELDS) {
    if (item?.[field] !== undefined) out[field] = item[field];
  }
  for (const suffix of ['En', 'Ar', 'De', 'Fr', 'Es', 'It', 'Ru', 'Tr', 'Zh', 'Ja']) {
    if (item?.[`title${suffix}`] !== undefined) out[`title${suffix}`] = item[`title${suffix}`];
  }
  return out;
};

const pick = (item, field, locale) => {
  if (!item) return '';
  const suffix = SUFFIX[locale];
  const localized = suffix ? item[`${field}${suffix}`] : null;
  return String(localized || item[`${field}En`] || item[field] || '').trim();
};

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

// One line per item: a title, what it is, and every price the site shows.
const priceParts = (item) => {
  const parts = [];
  const tiers = item.enableTiers
    ? [
        ['Economy', num(item.economyPrice)],
        ['Business', num(item.businessPrice)],
        ['VIP', num(item.vipPrice)],
      ].filter(([, v]) => v)
    : [];
  if (tiers.length) {
    parts.push(tiers.map(([name, v]) => `${name} ${v} EUR`).join(', '));
    const child = num(item.childPrice) || num(item.economyChildPrice);
    if (child) parts.push(`child ${child} EUR`);
  } else {
    const adult = num(item.price);
    if (adult) parts.push(`adult ${adult} EUR`);
    const child = num(item.childPrice);
    if (child) parts.push(`child ${child} EUR`);
    const infant = num(item.infantPrice);
    if (infant) parts.push(`infant ${infant} EUR`);
    const extra = num(item.additionalPersonPrice);
    if (extra) parts.push(`each additional person ${extra} EUR`);
  }
  return parts.join(', ');
};

const catalogueLine = (item, locale) => {
  const title = pick(item, 'title', locale);
  if (!title) return null;
  const bits = [];
  const category = pick(item, 'category', locale) || item.category;
  if (category) bits.push(String(category));
  const duration = pick(item, 'duration', locale);
  if (duration) bits.push(duration);
  const prices = priceParts(item);
  if (prices) bits.push(prices);
  return `- ${title}${bits.length ? ` (${bits.join(' | ')})` : ''}`;
};

export function buildGrounding({ locale, trips = [], packages = [], settings = {}, generatedAt }) {
  const lines = [];

  lines.push('SITE: ORLUXUS (orluxus.com), a travel booking site for trips, activities and hotel packages in Egypt.');
  if (generatedAt) lines.push(`CATALOGUE DATA AS OF: ${generatedAt}`);

  const contact = [];
  if (settings.siteName) contact.push(`site name: ${settings.siteName}`);
  if (settings.whatsapp) contact.push(`WhatsApp: ${settings.whatsapp}`);
  if (settings.companyEmail) contact.push(`email: ${settings.companyEmail}`);
  if (settings.emergencyPhone) contact.push(`emergency phone: ${settings.emergencyPhone}`);
  if (contact.length) lines.push(`CONTACT: ${contact.join(' | ')}`);

  lines.push('CURRENCY: every price below is the catalogue price in EUR (euro). The site converts prices to EGP or USD for the visitor, so quote the EUR figure and say it is the base price.');

  const tripLines = trips.map((t) => catalogueLine(publicView(t), locale)).filter(Boolean);
  if (tripLines.length) {
    lines.push('');
    lines.push(`TRIPS AND ACTIVITIES (${tripLines.length}):`);
    lines.push(...tripLines);
  }

  const packageLines = packages.map((p) => catalogueLine(publicView(p), locale)).filter(Boolean);
  if (packageLines.length) {
    lines.push('');
    lines.push(`HOTEL AND STAY PACKAGES (${packageLines.length}):`);
    lines.push(...packageLines);
  }

  const summary = SHORT_TEXTS[locale] || SHORT_TEXTS.en;
  if (summary) {
    lines.push('');
    lines.push('ABOUT ORLUXUS (short official summaries; the full documents are linked in the site footer):');
    const labels = {
      vision: 'Vision',
      goals: 'Goals',
      sustainability: 'Sustainability',
      staff: 'Staff',
      legalCompany: 'Company legal status',
      dataProtection: 'Data protection',
    };
    for (const key of Object.keys(labels)) {
      if (summary[key]) lines.push(`- ${labels[key]}: ${summary[key]}`);
    }
  }

  lines.push('');
  lines.push('WHAT IS NOT HERE: availability for a specific date, live discounts, promo codes, payment or refund cases, customer or booking data, and the full text of the cancellation and terms contracts. Those are handled by the team on WhatsApp, or by the trip page itself.');

  return { text: lines.join('\n'), localeName: LOCALE_NAME[locale] || 'English' };
}

// ── Anti-fabrication guard ────────────────────────────────────────────────
// The assistant must never state a price that is not in the catalogue. This
// pulls every money figure out of a reply and checks it against the grounding
// text it was given, so an invented number can be caught before it is shown.
const MONEY = /(?:€\s*(\d[\d.,]*))|(?:(\d[\d.,]*)\s*(?:€|EUR|euro|euros|يورو|جنيه|EGP|USD|\$))/gi;

function normaliseNumber(raw) {
  const cleaned = String(raw || '').replace(/[\s.,](?=\d{3}\b)/g, '').replace(/,/g, '.');
  const value = Number(cleaned);
  return Number.isFinite(value) ? String(value) : cleaned;
}

export function moneyFigures(text) {
  const found = new Set();
  const source = String(text || '');
  let match;
  MONEY.lastIndex = 0;
  while ((match = MONEY.exec(source)) !== null) {
    const raw = match[1] || match[2];
    if (raw) found.add(normaliseNumber(raw));
  }
  return [...found];
}

// Returns the figures the reply states that the grounding never contained.
export function inventedPrices(reply, grounding) {
  const allowed = new Set(moneyFigures(grounding));
  const allowedPlain = new Set((String(grounding || '').match(/\d[\d.,]*/g) || []).map(normaliseNumber));
  return moneyFigures(reply).filter((figure) => !allowed.has(figure) && !allowedPlain.has(figure));
}

// ── Where to send the visitor next ────────────────────────────────────────
// Built from the catalogue itself, not from the model: a link the assistant
// offers always exists on the site.
export function suggestLinks({ question = '', trips = [], packages = [] } = {}) {
  const words = String(question || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 3);

  const scored = [];
  for (const trip of trips || []) {
    if (!trip || trip.deleted) continue;
    const city = String(trip.slug || trip.citySlug || '');
    const category = String(trip.category || trip.catId || '');
    const title = String(trip.titleEn || trip.title || '');
    if (!city || !category || !title) continue;
    const haystack = `${title} ${city} ${category}`.toLowerCase();
    const score = words.reduce((total, word) => (haystack.includes(word) ? total + 1 : total), 0);
    if (score > 0) {
      scored.push({ label: title.trim(), href: tripPath(trip), score });
    }
  }

  for (const pkg of packages || []) {
    if (!pkg || pkg.deleted || pkg.seededFromTrip) continue;
    const id = String(pkg.pkgId || pkg.id || '');
    if (!id) continue;
    const label = String(pkg.titleEn || pkg.title || id).trim();
    const haystack = `${label} ${id}`.toLowerCase();
    const score = words.reduce((total, word) => (haystack.includes(word) ? total + 1 : total), 0);
    if (score > 0) scored.push({ label, href: `/packages/${id}`, score });
  }

  const seen = new Set();
  return scored
    .sort((a, b) => b.score - a.score)
    .filter((item) => {
      if (seen.has(item.href)) return false;
      seen.add(item.href);
      return true;
    })
    .slice(0, 2)
    .map(({ label, href }) => ({ label, href }));
}
