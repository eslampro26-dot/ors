import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const LANGUAGES = {
  en: 'en',
  de: 'de',
  fr: 'fr',
  es: 'es',
  it: 'it',
  ru: 'ru',
  tr: 'tr',
  zh: 'zh-CN',
  ja: 'ja'
};

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// The brand name must never be translated/transliterated — swap it for a
// numeric token that survives translation, then restore it afterwards.
const BRAND_TOKEN = '8472915537';
const protectBrand = (t) => typeof t === 'string' ? t.replace(/ORLUXUS/gi, BRAND_TOKEN) : t;
const restoreBrand = (t) => typeof t === 'string' ? t.split(BRAND_TOKEN).join('ORLUXUS') : t;

async function fetchTranslation(text, fromCode, toCode, timeoutMs = 8000) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const safeText = protectBrand(text);

    // Use POST with application/x-www-form-urlencoded to support long texts without URL limits
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${fromCode}&tl=${toCode}&dt=t`;
    
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      body: `q=${encodeURIComponent(safeText)}`,
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      console.error(`Google Translate response not OK for ${toCode}:`, res.status);
      return text;
    }

    const data = await res.json();
    if (data && Array.isArray(data[0])) {
      const translatedText = data[0]
        .filter(item => item && typeof item[0] === 'string')
        .map(item => item[0])
        .join('');

      if (translatedText && translatedText.trim().length > 0) {
        return restoreBrand(translatedText);
      }
    }

    return text;
  } catch (err) {
    console.error(`Translation error for ${toCode}:`, err);
    return text;
  }
}

export async function POST(request) {
  try {
    const { checkRateLimit, getClientIp } = await import('@/lib/rate-limiter');
    const ip = getClientIp(request);
    const rateCheck = await checkRateLimit(ip, 'auto_translate', 30, 60 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many translation requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfter) } }
      );
    }

    const body = await request.json();
    const { text, sourceLang, targetLangs } = body;

    if (!text || typeof text !== 'string' || !text.trim() || !sourceLang) {
      return NextResponse.json({ error: 'Missing required fields: text, sourceLang' }, { status: 400 });
    }

    const targets = targetLangs || Object.keys(LANGUAGES).filter(lang => lang !== sourceLang);
    const sourceCode = LANGUAGES[sourceLang] || sourceLang;

    const translations = {};
    
    for (let i = 0; i < targets.length; i++) {
      const targetLang = targets[i];
      const targetCode = LANGUAGES[targetLang] || targetLang;

      if (sourceCode === targetCode) {
        translations[targetLang] = text;
        continue;
      }

      if (i > 0) {
        await delay(120);
      }

      const translatedText = await fetchTranslation(text, sourceCode, targetCode, 8000);
      translations[targetLang] = translatedText;
    }

    return NextResponse.json({
      success: true,
      translations,
      sourceText: text,
      sourceLang
    });

  } catch (error) {
    console.error('Auto-translate API error:', error);
    return NextResponse.json({ error: 'Translation failed', success: false, translations: {} }, { status: 200 });
  }
}
