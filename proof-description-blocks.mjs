import fs from 'fs';
import { descriptionBlocks } from '/workspace/ors6/src/lib/descriptionBlocks.js';
const data = JSON.parse(fs.readFileSync('/tmp/descs-de.json','utf8'));
const fields = ['tripDescriptionDe','tripDescriptionFr','tripDescriptionRu','vipDescDe','businessDescRu','businessDescFr','tripDescriptionZh','tripDescriptionJa','tripDescriptionTr'];
for (const f of fields) {
  const text = data[f]; if (!text) continue;
  const blocks = descriptionBlocks(text, { prose: true });
  const shape = blocks.map(b => (b.heading ? `[H] ${b.heading}` : '') + (b.paragraphs?.length ? ` p${b.paragraphs.length}` : '') + (b.list?.length ? ` L${b.list.length}` : ''));
  console.log('\n=== ' + f + ' -> ' + blocks.length + ' blocks');
  console.log(shape.join(' | ').slice(0, 700));
  const firstList = blocks.find(b => b.list?.length);
  if (firstList) console.log('  first list:', firstList.list.slice(0,4).map(x=>x.slice(0,40)));
}
