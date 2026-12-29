import { readFileSync } from 'node:fs';
import { descriptionBlocks } from './src/lib/descriptionBlocks.js';

const data = JSON.parse(readFileSync('/tmp/descs.json', 'utf8'));
const LANGS = [
  ['en', 'economyDesc'],
  ['de', 'tripDescriptionDe'],
  ['fr', 'tripDescriptionFr'],
  ['es', 'tripDescriptionEs'],
  ['it', 'tripDescriptionIt'],
  ['ru', 'tripDescriptionRu'],
  ['tr', 'tripDescriptionTr'],
  ['zh', 'tripDescriptionZh'],
  ['ja', 'tripDescriptionJa'],
];

for (const [lang, field] of LANGS) {
  const text = data[field] || '';
  const blocks = descriptionBlocks(text, { prose: true });
  const items = blocks.flatMap((b) => b.list || []);
  const merged = items.filter((i) => /\.\s*-|。\s*-| - /.test(i));
  const long = items.filter((i) => i.length > 220);
  console.log(`===== ${lang} (${field}) blocks=${blocks.length} items=${items.length} merged=${merged.length} longItems=${long.length}`);
  for (const b of blocks) {
    if (b.heading) console.log(`  H3: ${b.heading}`);
  }
  items.slice(0, 12).forEach((i, n) => console.log(`  LI${n + 1}: ${i.slice(0, 120)}`));
  const paragraphs = blocks.flatMap((b) => b.paragraphs || []);
  const glue = paragraphs.filter((p) => p.length > 150);
  glue.forEach((p) => console.log(`  P(long): ${p.slice(0, 160)}`));
}
