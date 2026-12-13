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

/** Split stored text into ordered blocks of {heading, body, list}. */
export function descriptionBlocks(raw) {
  const text = clean(raw).trim();
  if (!text) return [];
  let blocks;
  if (/\n/.test(text)) {
    blocks = blocksFromLines(text);
  } else {
    blocks = blocksFromDayMarkers(text);
    if (!blocks) blocks = blocksFromSentences(text);
  }
  return blocks.map((block) => {
    const lines = block.body.split('\n').map((l) => l.trim()).filter(Boolean);
    const bullets = lines.filter((l) => BULLET.test(l));
    if (bullets.length && bullets.length === lines.length) {
      return { heading: block.heading, body: '', list: bullets.map((l) => l.replace(BULLET, '')) };
    }
    if (bullets.length) {
      const intro = lines.filter((l) => !BULLET.test(l)).join(' ');
      return { heading: block.heading, body: intro, list: bullets.map((l) => l.replace(BULLET, '')) };
    }
    return { heading: block.heading, body: lines.join(' ') };
  });
}
