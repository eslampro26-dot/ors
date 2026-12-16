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
