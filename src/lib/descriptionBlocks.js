const FLATTENED_ITEM = /[.\u3002\uff0e]\s*[-\u2013\u2014]\s+/g;
// Japanese keeps the items apart with a spaced dash and no full stop at all
// ("... ホテルへの往復送迎 - ラグーン ツアー - ..."), and uses "・" for a list of
// things to bring. Both are only read this way inside CJK text.
const SPACED_DASH = /\s+[-\u2013\u2014]\s+/g;
// The same list, but the provider glued each dash to the word before it and left
// the space after it ("l'hôtel- Entrée au spectacle- Séance photo"). Read as a
// separator only when the word after it starts with a capital or a digit, so a
// German compound ("Hin- und Rücktransfer") is never torn in two.
const GLUED_DASH = /(?<=[\p{Ll}\d])[-\u2013\u2014]\s+(?=[\p{Lu}\d])/gu;
// Two items the provider joined with one dash ("Getränke - Fotografie"): read as
// a list only when the part before the dash is short and the part after it
// starts a new word, so a sentence carrying a dash is left alone.
const SHORT_SPLIT = /^[-\u2022*]\s+[^.\u3002!?\u2026]{1,60}\s+[-\u2013\u2014]\s+[\p{Lu}\d]/u;
const JP_MIDDLE_DOT = /\u30fb/g;
const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
const LATIN_WORD = /[A-Za-z]{4}/;
// A label the translator glued to the end of the line it followed, with no
// full stop of its own ("... hot drinks. What's not included", "... 热饮。 不包括什么").
const GLUED_LABEL = /[.\u3002]\s+([^.!\u2026\u3002]{3,60})$/;
// The Japanese form has no full stop between them, only a space.
const GLUED_LABEL_CJK = /\s([\u3040-\u30ff\u3400-\u9fff]{4,14})$/;

function splitItems(line, separator) {
  const parts = line.split(separator).map((part) => part.trim()).filter(Boolean);
  return parts.length >= 2 ? parts : null;
}

function repairFlattenedLists(text) {
  const lines = String(text).split('\n');
  const out = [];
  for (const line of lines) {
    const trimmed0 = line.trim();
    if (!trimmed0) { out.push(line); continue; }
    const glued = (trimmed0.match(GLUED_DASH) || []).length;
    const trimmed = glued && (BULLET.test(trimmed0) || glued >= 2) ? trimmed0.replace(GLUED_DASH, ' - ') : trimmed0;
    const isBullet = BULLET.test(trimmed);
    const dotDash = (trimmed.match(FLATTENED_ITEM) || []).length;
    const dashCount = (trimmed.match(SPACED_DASH) || []).length;
    let parts = null;
    let leadLabel = '';
    if (dotDash >= 1 && (isBullet || dotDash >= 2)) {
      parts = splitItems(trimmed, FLATTENED_ITEM);
    } else if (dashCount >= 2 || (isBullet && dashCount === 1 && SHORT_SPLIT.test(trimmed))) {
      // The same flattening in a Latin or Cyrillic language: the items are joined
      // with a spaced dash and no full stop ("... Hotel - Eintritt zur Show -
      // Steuern"). Inside a bullet the whole line is the list; outside one the
      // first part is the label the list belongs to ("Wichtige Informationen -
      // ... - ..."), so it is lifted out as its own line.
      const dashParts = splitItems(trimmed, SPACED_DASH);
      if (dashParts) {
        const head = dashParts[0];
        const headIsLabel = !isBullet && head.length <= 72 && !/[.!?\u2026\u3002]$/.test(head);
        if (headIsLabel) { leadLabel = head; parts = dashParts.slice(1); }
        else parts = dashParts;
      }
    } else if (CJK.test(trimmed) && !LATIN_WORD.test(trimmed)) {
      if ((trimmed.match(JP_MIDDLE_DOT) || []).length >= 2) parts = splitItems(trimmed, JP_MIDDLE_DOT);
    }
    if (!parts) {
      // A label the flattening left a full stop on (".Not Included", ".Не
      // включено") is a label, not a sentence: drop the stray mark so the page
      // reads it as the heading of the list under it.
      const dotLabel = trimmed.match(/^[.\u3002]\s*(\S.*)$/);
      if (!isBullet && dotLabel && dotLabel[1].length <= 72 && !/[.!?\u2026\u3002]$/.test(dotLabel[1])) {
        out.push(dotLabel[1].trim());
        continue;
      }
      out.push(line);
      continue;
    }
    // The label can also sit at the head of the first item ("Wichtige
    // Informationen - Ihre Abholzeit ... - Bier ist ..."), so it is lifted out
    // here too, whichever separator split the rest of the line.
    if (!isBullet && !leadLabel && parts.length) {
      const inner = splitItems(parts[0], SPACED_DASH);
      if (inner && inner[0].length <= 72 && !/[.!?\u2026\u3002]$/.test(inner[0])) {
        leadLabel = inner[0];
        parts = [...inner.slice(1), ...parts.slice(1)];
      }
    }
    if (leadLabel) { out.push(leadLabel); out.push(''); }
    // A part the translator already marked with its own dash keeps one marker.
    for (const part of parts) out.push(`- ${part.replace(/^[-\u2013\u2014\u2022*\u30fb]\s+/, '').replace(/[.\u2026\u3002]$/, '')}`);
  }

  const repaired = [];
  for (let i = 0; i < out.length; i += 1) {
    const line = out[i];
    const next = out[i + 1];
    const isItem = BULLET.test(line);
    const nextIsItem = Boolean(next) && BULLET.test(next);
    if (!isItem || nextIsItem) { repaired.push(line); continue; }
    const cjkLine = CJK.test(line) && !LATIN_WORD.test(line);
    const match = line.match(GLUED_LABEL) || (cjkLine ? line.match(GLUED_LABEL_CJK) : null);
    const label = match ? match[1].trim() : '';
    // The label has to have words before it on the line: a short CJK item on its
    // own ("- 换洗衣物") is an item, not a label that lost its section.
    const before = match ? line.slice(0, match.index).replace(/^[-\u2022*]\s*/, '').trim() : '';
    if (!label || !before || /[.!\u2026\u3002]$/.test(label)) { repaired.push(line); continue; }
    repaired.push(line.slice(0, match.index + 1).trim());
    // The label belongs to the section after the list, not to the list: a blank
    // line keeps it out of the items above it.
    repaired.push('');
    repaired.push(label);
  }
  return repaired.join('\n');
}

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

// A heading that is a day marker ("Tag 1", "День 2", "第 1 天") takes the short
// title line under it into the heading. Any other heading does not: a label line
// above a list would otherwise swallow that list's first item.
const DAY_HEADING = /^(?:(?:Day|Tag|Jour|Día|Dia|Giorno|Gün|День|اليوم)\s*\d+|第\s*\d+\s*天|\d+\s*日目)\s*$/i;

// A line the admin typed as a section label: short, no sentence punctuation of
// its own, closed with a colon ("Im Lieferumfang enthalten:", "Leistungen:").
const SECTION_LABEL = /^[^.!?…]{2,72}:$/;

// A short standalone line that introduces what comes next even without a colon
// ("Was ist im Lieferumfang enthalten?" over a list, "Was nicht enthalten ist").
// It must not be a sentence: no full stop, and short enough to read as a label.
const LEAD_IN = /^[^.!?…]{2,72}[?:]?$/;

// A label sitting at the end of a paragraph, where the admin typed it inline:
// "... Basar. Im Lieferumfang enthalten: - Alle Transfers ...".
const INLINE_LABEL = /(^|[.!?…]\s+)([^.!?…:\n]{2,72}:)\s*(?=\n|[-•*]\s|\d+[.)]\s|$)/;

// A line of only dashes or underscores is a divider the admin typed, not words.
const RULE_LINE = /^\s*[-_–—]{3,}\s*$/;

// The panel's own title line. The English record keeps it as a real heading in
// the editor ("Standard Class, Program Description"), and the stored
// translation of that value comes back as plain text whose first line is the
// same title. It is a name, not a sentence: short, and closed with no full stop.
const TITLE_LINE = /^[^.!?…]{2,90}$/;
const TITLE_MAX_WORDS = 10;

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
// The first block of a description is the panel's title when it is a single
// short line carrying no sentence punctuation of its own. The English records
// hold that line as a heading in the editor, so a translation that arrives as
// plain text has to give its first line the same treatment; otherwise the panel
// opens with a grey paragraph where the English opens with a heading.
function promoteTitle(blocks) {
  if (blocks.length < 2) return blocks;
  const first = blocks[0];
  if (!first || first.heading) return blocks;
  if ((first.list || []).length) return blocks;
  const paragraphs = first.paragraphs || [];
  if (paragraphs.length !== 1) return blocks;
  const line = paragraphs[0].trim();
  if (!TITLE_LINE.test(line)) return blocks;
  if (line.split(/\s+/).filter(Boolean).length > TITLE_MAX_WORDS) return blocks;
  return [{ heading: line, body: '', paragraphs: [], list: [] }, ...blocks.slice(1)];
}

export function descriptionBlocks(raw, options = {}) {
  const { prose = false, splitParagraphs = true } = options;
  const text = repairFlattenedLists(clean(raw).trim());
  if (!text) return [];
  let blocks;
  // On the prose page the day markers are the strongest structure in the text,
  // even when the record also carries line breaks: "Tag 1 - ..." belongs in a
  // heading, not inline in the paragraph above it.
  const dayBlocks = prose ? blocksFromDayMarkers(text) : null;
  if (dayBlocks) {
    // The last day's chunk runs to the end of the text, so the sections after
    // the itinerary (what is included, what is not) live inside it. Split every
    // day body on the blank lines the admin typed, so those sections come back
    // out as their own blocks instead of trailing the last day.
    blocks = dayBlocks.flatMap((block) => {
      if (!block.body) return [block];
      const chunks = block.body.split(/\n\s*\n/).map((c) => c.trim()).filter(Boolean);
      if (chunks.length <= 1) return [block];
      let heading = block.heading;
      let first = chunks[0];
      // "Tag 6 – Luxors antike Wunder …" on the marker's own line: the title
      // belongs in the heading, not in a paragraph of its own.
      if (heading && DAY_HEADING.test(heading) && chunks.length > 1
        && first.length <= 90 && !/[.!?…]$/.test(first)) {
        heading = `${heading} – ${first.replace(/^[–—\-:\s]+/, '')}`;
        first = '';
      }
      return [
        ...(first ? [{ heading, body: first }] : [{ heading, body: '' }]),
        ...chunks.slice(1).map((c) => ({ heading: '', body: c })),
      ];
    });
  } else if (/\n/.test(text)) {
    blocks = blocksFromLines(text);
  } else {
    blocks = blocksFromDayMarkers(text);
    if (!blocks) blocks = blocksFromSentences(text);
  }
  // A paragraph that carries an inline label is split there: the text before it
  // stays a paragraph, the label becomes a heading and the rest goes under it.
  if (prose) {
    blocks = blocks.flatMap((block) => {
      if (block.heading || !block.body) return [block];
      const match = block.body.match(INLINE_LABEL);
      if (!match) return [block];
      const before = block.body.slice(0, match.index + match[1].length).trim();
      const label = match[2].trim();
      const rest = block.body.slice(match.index + match[0].length).trim();
      const out = [];
      if (before) out.push({ heading: '', body: before });
      out.push({ heading: label, body: rest });
      return out;
    });
  }

  const prepared = blocks.map((block) => {
    let { heading } = block;
    let body = block.body;
    // In prose mode a leading label line is the block's heading, not body text.
    if (prose && !heading) {
      const label = body.match(/^([^\n]{2,72}:)\n/);
      if (label) {
        heading = label[1].trim();
        body = body.slice(label[0].length);
      }
    }
    // A day marker's own title line belongs in the heading with it:
    // "Tag 1" + "Die Pyramiden von Gizeh und Sakkara".
    if (prose && heading && DAY_HEADING.test(heading)) {
      const title = body.match(/^([^\n]{1,90})\n/);
      if (title && !/[.!?…]$/.test(title[1].trim())) {
        const text = title[1].trim().replace(/^[–—\-:\s]+/, '');
        if (text) heading = `${heading} – ${text}`;
        body = body.slice(title[0].length);
      }
    }
    const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);
    // A block that is just a short label line is that section's heading, whether
    // or not a list follows it.
    if (prose && !heading && lines.length === 1 && SECTION_LABEL.test(lines[0])) {
      return { heading: lines[0], body: '', paragraphs: [], list: [] };
    }
    if (prose && !heading && lines.length && lines.every((l) => RULE_LINE.test(l))) {
      return { heading: '', body: '', rule: true, paragraphs: [], list: [] };
    }
    // Only dash and bullet runs become a list. A numbered run ("1. …") stays
    // text on purpose: in a contract the clause number is part of the words, and
    // turning it into a list marker would lose it.
    const itemRe = BULLET;
    const items = lines.filter((l) => itemRe.test(l));
    if (items.length && items.length === lines.length) {
      return { heading, body: '', list: items.map((l) => l.replace(itemRe, '')) };
    }
    if (items.length) {
      const intro = lines.filter((l) => !itemRe.test(l)).join(' ');
      // On the prose page a short line that introduces a list ("Im Lieferumfang
      // enthalten") reads as that list's heading rather than a paragraph.
      if (prose && !heading && intro && intro.length <= 72 && LEAD_IN.test(intro) && !/[.…]$/.test(intro)) {
        return { heading: intro, body: '', list: items.map((l) => l.replace(itemRe, '')) };
      }
      return { heading, body: intro, list: items.map((l) => l.replace(itemRe, '')) };
    }
    const joined = lines.join(' ');
    if (!prose) return { heading, body: joined };
    // Blank lines the admin typed stay paragraph breaks; a single long paragraph
    // inside one of those chunks is split at its own sentence boundaries.
    const paragraphs = [];
    for (const chunk of body.split(/\n\s*\n/)) {
      const one = chunk.split('\n').map((l) => l.trim()).filter(Boolean).join(' ');
      // `splitParagraphs: false` keeps each chunk whole: the editor's own
      // conversion must not touch a character, and a sentence split can move
      // spaces inside abbreviations in a contract.
      if (one) paragraphs.push(...(splitParagraphs ? splitProseParagraphs(one) : [one]));
    }
    if (!paragraphs.length && joined) paragraphs.push(joined);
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
      && prev.paragraphs[0].length <= 72
      && LEAD_IN.test(prev.paragraphs[0])
      && !/[.…]$/.test(prev.paragraphs[0]);
    const blockIsBareList = (block.list || []).length > 0
      && !block.heading
      && !block.body
      && !(block.paragraphs || []).length;
    if (prevIsLabel && blockIsBareList) {
      merged[merged.length - 1] = {
        heading: prev.paragraphs[0],
        body: '',
        paragraphs: [],
        list: block.list,
      };
      continue;
    }
    merged.push(block);
  }
  return promoteTitle(merged);
}
