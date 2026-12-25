// Which stored description a page shows, and what a card excerpt may print.
//
// The record under test is the shape the live catalogue actually has: the
// operator's text sitting only in the category description box (economyDesc,
// rich text), with the eight other languages generated from it and the English
// trip-level field left empty. English used to show nothing at all, and cards
// printed the markup itself.
//
// src/lib is loaded by Next, which resolves extensionless sibling imports. To
// run the shipped source under node, the modules are copied as .mjs and only
// those specifiers are rewritten.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
const dir = path.join(tmpdir(), `orluxus-desc-test-${process.pid}`);
mkdirSync(dir, { recursive: true });

const copy = (from, to, rewrites = []) => {
  let source = readFileSync(path.join(repo, from), 'utf8');
  for (const [a, b] of rewrites) source = source.split(a).join(b);
  writeFileSync(path.join(dir, to), source, 'utf8');
};

copy('src/lib/descriptionBlocks.js', 'descriptionBlocks.mjs');
copy('src/lib/richText.js', 'richText.mjs', [["'./descriptionBlocks'", "'./descriptionBlocks.mjs'"]]);
copy('src/lib/tripDescription.js', 'tripDescription.mjs', [["'./richText'", "'./richText.mjs'"]]);
copy('src/lib/text.js', 'text.mjs', [["'./richText'", "'./richText.mjs'"]]);

const { tripDescriptionSource, tripDescriptionText, tierDescription, hasStoredDescription } =
  await import(`file://${path.join(dir, 'tripDescription.mjs')}`);
const { tripTierExcerpt } = await import(`file://${path.join(dir, 'text.mjs')}`);

const ECONOMY_HTML = '<p>Standard Transfer Service</p><p>The transfer price includes 1 person.</p>'
  + '<p>Each additional person costs €1 extra.</p><ul><li>Private and comfortable transfer</li></ul>';

// The live transfer record: his text only in the category box.
const transfer = {
  id: 'custom_1',
  titleEn: 'Private Transfer Hurghada',
  tripDescription: '',
  tripDescriptionEn: '',
  tripDescriptionAr: '',
  economyDesc: ECONOMY_HTML,
  tripDescriptionDe: 'Standard-Transferservice\n\nDer Transferpreis beinhaltet 1 Person.',
  tripDescriptionFr: 'Service de transfert standard',
  businessDesc: '<p>Business Transfer Service</p>',
  businessDescDe: 'Unternehmensübertragungsservice',
  vipDesc: '',
};

// A record whose English text is in the trip-level box, as the admin intends.
const written = {
  id: 'custom_2',
  tripDescriptionEn: '<h3>Mahmya Island</h3><p>Approximately 8 Hours</p>',
  economyDesc: '<p>Different category text</p>',
  tripDescriptionDe: 'Mahmya Insel',
};

test('English shows the category description when the trip-level field is empty', () => {
  assert.equal(tripDescriptionSource(transfer, 'en', { tierId: 'economy' }), ECONOMY_HTML);
});

test('the English meta description carries words, never markup', () => {
  const plain = tripDescriptionText(transfer, 'en', { tierId: 'economy' });
  assert.ok(plain.startsWith('Standard Transfer Service'), plain);
  assert.ok(!plain.includes('<'), plain);
  assert.ok(plain.includes('€1 extra'), plain);
});

test('a stored translation wins over the category text in that language', () => {
  assert.equal(tripDescriptionSource(transfer, 'de', { tierId: 'economy' }), transfer.tripDescriptionDe);
  assert.equal(tripDescriptionSource(transfer, 'fr', { tierId: 'economy' }), transfer.tripDescriptionFr);
});

test('a record with its own English text keeps that text, not the category box', () => {
  assert.equal(tripDescriptionSource(written, 'en', { tierId: 'economy' }), written.tripDescriptionEn);
});

test('the category on screen decides which category text is used', () => {
  assert.equal(tripDescriptionSource(transfer, 'en', { tierId: 'business' }), transfer.businessDesc);
  assert.equal(tierDescription(transfer, 'business', 'de'), 'Unternehmensübertragungsservice');
  assert.equal(tierDescription(transfer, 'business', 'it'), transfer.businessDesc);
});

test('a record with no description anywhere resolves to nothing', () => {
  assert.equal(tripDescriptionSource({ id: 'x' }, 'en'), '');
  assert.equal(tripDescriptionText({ id: 'x' }, 'de'), '');
});

test('a description already stored in the visitor language needs no translation', () => {
  assert.equal(hasStoredDescription(transfer, 'de', { tierId: 'economy' }), true);
  assert.equal(hasStoredDescription(transfer, 'en', { tierId: 'economy' }), false);
  assert.equal(hasStoredDescription(written, 'en', { tierId: 'economy' }), true);
});

test('a card excerpt prints words, not the stored markup', () => {
  const excerpt = tripTierExcerpt(transfer, 'economy', 'en');
  assert.equal(excerpt, 'Standard Transfer Service');
});

test('a card excerpt still follows the language of a stored translation', () => {
  assert.equal(tripTierExcerpt(transfer, 'economy', 'de'), 'Standard-Transferservice');
  assert.equal(tripTierExcerpt(transfer, 'economy', 'fr'), 'Service de transfert standard');
});

test('the details panel prefers the category text of the category on screen', () => {
  // Business has its own German text: that is what the panel shows.
  assert.equal(
    tripDescriptionSource(transfer, 'de', { tierId: 'business', preferTier: true }),
    'Unternehmensübertragungsservice'
  );
  // Standard has no German category text, so the trip-level German is used
  // instead of falling back to the English category box.
  assert.equal(
    tripDescriptionSource(transfer, 'de', { tierId: 'economy', preferTier: true }),
    transfer.tripDescriptionDe
  );
  assert.equal(
    tripDescriptionSource(transfer, 'en', { tierId: 'business', preferTier: true }),
    transfer.businessDesc
  );
});
