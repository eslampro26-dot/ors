import test from 'node:test';
import assert from 'node:assert/strict';
import { LONG_TEXTS, SERVED_LOCALES } from '../src/lib/policyTexts.js';

const FIELDS = ['vision', 'goals', 'sustainability', 'staff', 'legalCompany', 'dataProtection'];
const TRANSLATED = SERVED_LOCALES.filter((l) => l !== 'en');

test('every served locale has a long document for all six About fields', () => {
  for (const locale of TRANSLATED) {
    assert.ok(LONG_TEXTS[locale], `missing locale ${locale}`);
    for (const field of FIELDS) {
      const text = LONG_TEXTS[locale][field];
      assert.equal(typeof text, 'string', `${locale}.${field} missing`);
      assert.ok(text.trim().length > 200, `${locale}.${field} looks empty`);
    }
  }
});

test('the long documents keep the structure of the English source', () => {
  // Counted from the English documents the admin wrote: headings, separators,
  // paragraph breaks and bullets must survive translation, or the reader loses
  // sections that the English version has.
  const expected = {
    vision: { seps: 6, blocks: 29 },
    goals: { seps: 8, blocks: 32 },
    sustainability: { seps: 9, blocks: 35 },
    staff: { seps: 10, blocks: 39 },
    legalCompany: { seps: 0, blocks: 6 },
    dataProtection: { seps: 0, blocks: 7 },
  };
  for (const locale of TRANSLATED) {
    for (const field of FIELDS) {
      const text = LONG_TEXTS[locale][field];
      const blocks = text.split('\n\n').filter((b) => b.trim());
      assert.equal((text.match(/───/g) || []).length, expected[field].seps, `${locale}.${field} separators`);
      assert.equal(blocks.length, expected[field].blocks, `${locale}.${field} blocks`);
    }
  }
});

test('no locale was left holding another language', () => {
  const markers = {
    de: /[äöüß]|\b(und|der|die|das)\b/,
    fr: /[àâçéèêëîïôùû]|\b(et|les|des|nous)\b/,
    es: /[ñáíóú]|\b(y|los|las|nuestro)\b/,
    it: /\b(che|della|degli|gli|per|con)\b/,
    ru: /[\u0400-\u04FF]/,
    tr: /[ğışİĞŞ]|\b(ve|bir|için)\b/,
    zh: /[\u4e00-\u9fff]/,
    ja: /[\u3040-\u30ff]/,
  };
  for (const locale of TRANSLATED) {
    for (const field of FIELDS) {
      assert.match(LONG_TEXTS[locale][field], markers[locale], `${locale}.${field} does not look ${locale}`);
    }
  }
});
