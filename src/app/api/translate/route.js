import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';

export const dynamic = 'force-dynamic';

const MAX_TEXT_LENGTH = 5000;

const LANG_MAP = {
  en: 'en',
  de: 'de',
  fr: 'fr',
  es: 'es',
  it: 'it',
  ru: 'ru',
  tr: 'tr',
  zh: 'zh-CN',
  ja: 'ja',
  ar: 'ar'
};

// Split long text into chunks at sentence/line boundaries.
//
// Each chunk carries the whitespace that followed it, so joining the translated
// chunks gives back the line breaks of the original. The old join(' ') flattened
// every description into one paragraph, which is why a page that formats blocks
// in English showed plain run-together text in every other language.
function splitIntoChunks(text, maxChars = 350) {
  if (!text || text.length <= maxChars) return [{ text, sep: '' }];

  const chunks = [];
  let remaining = text;

  while (remaining.length > maxChars) {
    let splitAt = maxChars;
    const lastNewline = remaining.lastIndexOf('\n', maxChars);
    const lastPeriod = remaining.lastIndexOf('.', maxChars);
    const lastDash = remaining.lastIndexOf('-', maxChars);
    const lastSpace = remaining.lastIndexOf(' ', maxChars);

    if (lastNewline > maxChars * 0.3) splitAt = lastNewline;
    else if (lastPeriod > maxChars * 0.3) splitAt = lastPeriod + 1;
    else if (lastDash > maxChars * 0.3) splitAt = lastDash;
    else if (lastSpace > maxChars * 0.3) splitAt = lastSpace;

    const head = remaining.slice(0, splitAt);
    const tail = remaining.slice(splitAt);
    const space = (tail.match(/^\s*/) || [''])[0];
    const body = head.trim();
    if (body) chunks.push({ text: body, sep: space || ' ' });
    remaining = tail.slice(space.length);
  }

  if (remaining.trim()) chunks.push({ text: remaining.trim(), sep: '' });
  return chunks;
}

// The brand name must never be translated/transliterated (Google mangles it
// into "ORLUJO"/"ORLUXO"/Cyrillic). Swap it for a numeric token that survives
// translation untouched, then restore it in the result.
const BRAND_TOKEN = '8472915537';
const protectBrand = (t) => typeof t === 'string' ? t.replace(/ORLUXUS/gi, BRAND_TOKEN) : t;
const restoreBrand = (t) => typeof t === 'string' ? t.split(BRAND_TOKEN).join('ORLUXUS') : t;

async function translateChunk(text, targetCode) {
  if (!text || !text.trim()) return text;
  try {
    const safeText = protectBrand(text);
    // sl=auto detects source language (English, Arabic, etc.) automatically
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetCode}&dt=t&q=${encodeURIComponent(safeText)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });
    if (!res.ok) return text;
    const data = await res.json();
    if (data && Array.isArray(data[0])) {
      const translated = data[0]
        .filter(item => item && typeof item[0] === 'string')
        .map(item => item[0])
        .join('');
      if (translated && translated.trim().length > 0) return restoreBrand(translated);
    }
    return text;
  } catch (err) {
    return text;
  }
}

export async function POST(request) {
  let originalText = '';
  try {
    // Same-origin enforcement: this proxies a third-party translation API,
    // so it must never serve callers that don't prove they are our pages.
    // Every browser fetch sends Origin (or Referer); a request with neither
    // is a non-browser client and is rejected outright.
    const origin = request.headers.get('origin');
    const referer = request.headers.get('referer');
    const requestHost = request.headers.get('host') || '';
    const source = origin || referer;
    if (!source) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    try {
      if (new URL(source).host !== requestHost) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Rate limit: this proxies a free translation endpoint — cap abuse
    const ip = getClientIp(request);
    const rateCheck = await checkRateLimit(ip, 'translate', 30, 60 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many translation requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfter) } }
      );
    }

    const { text, to } = await request.json();
    originalText = text || '';

    if (!text || typeof text !== 'string' || !text.trim()) {
      return NextResponse.json({ translatedText: '' });
    }

    if (text.length > MAX_TEXT_LENGTH) {
      return NextResponse.json({ error: 'Text too long' }, { status: 400 });
    }
    
    const target = to || 'en';
    const targetCode = LANG_MAP[target] || target;

    if (target === 'en' && /^[a-zA-Z0-9\s.,!?'"()\-:;]+$/.test(text.slice(0, 100))) {
      return NextResponse.json({ translatedText: text });
    }

    const chunks = splitIntoChunks(text, 350);

    let translatedText = '';
    for (const chunk of chunks) {
      translatedText += (await translateChunk(chunk.text, targetCode)) + chunk.sep;
    }

    return NextResponse.json({ translatedText: translatedText.trim() });

  } catch (error) {
    console.error('[Translation API Error]:', error);
    return NextResponse.json({ translatedText: originalText });
  }
}
