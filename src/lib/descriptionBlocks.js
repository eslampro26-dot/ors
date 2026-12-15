// Turns a stored description into readable blocks.
//
// The admin writes descriptions as prose, sometimes with day markers inside one
// string ("Tag 1 - ... Tag 2 - ..."), sometimes with real line breaks, sometimes
// as a single paragraph. Rendering that in one <p> gives a wall of text that runs
// the full page width, so this decides where the block boundaries are and the
// page gives each block its own heading and spacing. It never rewrites, shortens
// or reorders the stored text.

// "Day 1", "Tag 2", "Jour 3", "Día 1", "Giorno 4", "Gün 1", "День 2", "اليوم 1",
// "第 1 天", "1 日目" — the day markers the catalogue uses in each language.
const DAY_MARKER = /(?:Day|Tag|Jour|Día|Dia|Giorno|Gün|День|اليوم)\s*\d+|第\s*\d+\s*天|\d+\s*日目/gi;

const BULLET = /^\s*[-•*]\s+/;
const NUMBERED = /^\s*(?:\d+[.)]|\(\d+\))\s+/;
const ITEM = /^\s*(?:[-•*]|\d+[.)]|\(\d+\))\s+/;

// A stored line that is really a section label: short, and closed with a colon
// the admin typed ("Im Lieferumfang enthalten:", "Was Sie mitbringen sollten:").
const LABEL_LINE = /^[^.!?…]{2,72}:$/;

const clean = (value) => String(value == null ? '' : value).replace(/\r\n?/g, '\n');

function blocksFromLines(text) {
  const blocks = [];
  let current = [];
  const flush = () => {
    const kept = current.map((l) => l.trim()).filter(Boolean);
    if (kept.length) blocks.push({ heading: '', body: kept.join('\n') });
    current = [];
  };
  for (const line of text.split('\n')) {
    if (!line.trim()) { flush(); continue; }
    current.push(line);
  }
  flush();
  return blocks;
}

function blocksFromDayMarkers(text) {
  const marks = [...text.matchAll(DAY_MARKER)];
  if (marks.length < 2) return null;
  const blocks = [];
  const lead = text.slice(0, marks[0].index).trim();
  if (lead) blocks.push({ heading: '', body: lead });
  marks.forEach((mark, i) => {
    const start = mark.index;
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    const chunk = text.slice(start, end);
    const heading = mark[0].replace(/\s+/g, ' ').trim();
    // The marker is the heading; the rest of the chunk is the body, without the
    // separator the admin typed after it ("Tag 1 - ...").
    const body = chunk.slice(mark[0].length).replace(/^[\s\-–—:.,]+/, '').trim();
    if (body || heading) blocks.push({ heading, body });
  });
  return blocks;
}

function blocksFromSentences(text) {
  const sentences = text.match(/[^.!?]+[.!?]+[\s]*|[^.!?]+$/g) || [text];
  const blocks = [];
  for (let i = 0; i < sentences.length; i += 3) {
    const body = sentences.slice(i, i + 3).join('').trim();
    if (body) blocks.push({ heading: '', body });
  }
  return blocks;
}

// One stored paragraph that is simply too long to read in one gulp is broken at
// sentence boundaries into paragraphs of a comfortable length. The words and
// their order are untouched; only where the line breaks fall changes.
export function splitProseParagraphs(body, maxChars = 380) {
  const text = String(body || '').trim();
  if (!text) return [];
  if (text.length <= maxChars) return [text];
  const parts = (text.match(/[^.!?…]+[.!?…]+["'”’)\]]*\s*|[^.!?…]+$/g) || [text])
    .map((s) => s.trim())
    .filter(Boolean);
  // A "sentence" this short is an abbreviation ("Ungef.", "ca.", "z. B."), so it
  // belongs with the sentence before it rather than starting a paragraph.
  const sentences = [];
  for (const part of parts) {
    const prev = sentences[sentences.length - 1];
    if (prev && (part.length < 24 || prev.length < 24)) sentences[sentences.length - 1] = `${prev} ${part}`;
    else sentences.push(part);
  }
  const out = [];
  let current = '';
  for (const sentence of sentences) {
    if (!current) { current = sentence; continue; }
    if (`${current} ${sentence}`.length <= maxChars) current = `${current} ${sentence}`;
    else { out.push(current); current = sentence; }
  }
  if (current) out.push(current);
  return out;
}

/**
 * Split stored text into ordered blocks of {heading, body, list, paragraphs}.
 * `prose` is for a page that shows one long description as an article: long
 * bodies become several paragraphs and a short line ending in a colon becomes a
 * heading. Without it the blocks are exactly what they always were.
 */
export function descriptionBlocks(raw, options = {}) {
  const { prose = false } = options;
  const text = clean(raw).trim();
  if (!text) return [];
  let blocks;
  if (/\n/.test(text)) {
    blocks = blocksFromLines(text);
  } else {
    blocks = blocksFromDayMarkers(text);
    if (!blocks) blocks = blocksFromSentences(text);
  }
  const prepared = blocks.map((block) => {
    let { heading, body } = block;
    const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);
    // In prose mode a leading label line is the block's heading, not body text.
    if (prose && !heading && lines.length > 1 && LABEL_LINE.test(lines[0])) {
      heading = lines.shift().replace(/:\s*$/, '');
    }
    // Numbered runs only count as a list on the prose page; the package page
    // keeps exactly the rendering it had (dashes and dots).
    const itemRe = prose ? ITEM : BULLET;
    const items = lines.filter((l) => itemRe.test(l));
    if (items.length && items.length === lines.length) {
      return { heading, body: '', list: items.map((l) => l.replace(itemRe, '')) };
    }
    if (items.length) {
      const intro = lines.filter((l) => !itemRe.test(l)).join(' ');
      // On the prose page a short line that introduces a list ("Im Lieferumfang
      // enthalten") reads as that list's heading rather than a paragraph.
      if (prose && !heading && intro && intro.length <= 64 && !/[.!?…]$/.test(intro)) {
        return { heading: intro.replace(/:\s*$/, ''), body: '', list: items.map((l) => l.replace(itemRe, '')) };
      }
      return { heading, body: intro, list: items.map((l) => l.replace(itemRe, '')) };
    }
    const joined = lines.join(' ');
    if (!prose) return { heading, body: joined };
    const paragraphs = splitProseParagraphs(joined);
    return { heading, body: '', paragraphs, list: [] };
  });
  if (!prose) return prepared;
  const withParagraphs = prepared.map((block) => (block.paragraphs ? block : { ...block, paragraphs: [] }));
  // A short label line that stands on its own just above a list is that list's
  // heading ("Im Lieferumfang enthalten" over the bullet list under it).
  const merged = [];
  for (const block of withParagraphs) {
    const prev = merged[merged.length - 1];
    const prevIsLabel = prev
      && !prev.heading
      && !(prev.list || []).length
      && (prev.paragraphs || []).length === 1
      && prev.paragraphs[0].length <= 64
      && !/[.!?…]$/.test(prev.paragraphs[0]);
    const blockIsBareList = (block.list || []).length > 0
      && !block.heading
      && !block.body
      && !(block.paragraphs || []).length;
    if (prevIsLabel && blockIsBareList) {
      merged[merged.length - 1] = {
        heading: prev.paragraphs[0].replace(/:\s*$/, ''),
        body: '',
        paragraphs: [],
        list: block.list,
      };
      continue;
    }
    merged.push(block);
  }
  return merged;
}
