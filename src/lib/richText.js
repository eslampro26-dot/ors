// Structured text for descriptions: stored rich text (HTML) and plain text the
// admin pasted, turned into the same block model the pages render.
//
// The admin can paste anything into a description. This module never trusts what
// it is given: it parses it, keeps only the tags it renders, and rebuilds the
// markup from that tree. Rendering goes through the same tree, so a stored value
// can never inject markup into a page. Plain text (every record saved before the
// editor existed) goes through the day-marker formatter, so old records read the
// same way they do today without their stored text being rewritten.

import { descriptionBlocks } from './descriptionBlocks';

const BLOCK_TAGS = new Set(['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'blockquote', 'hr']);
const INLINE_TAGS = new Set(['strong', 'em', 'a', 'br']);
// Tags whose content is never kept, not even as text.
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript']);
// Old or sloppy markup is mapped onto what the renderer knows.
const TAG_ALIASES = { h1: 'h2', h5: 'h3', h6: 'h3', b: 'strong', i: 'em', div: 'p', section: 'p', article: 'p', header: 'p', main: 'p' };
// Anything shaped like a tag: a stored value carrying markup is read as markup,
// so its tags are never printed as text.
const HTML_HINT = /<\/?[a-z][a-z0-9-]*(?:\s[^>]*)?\/?>/i;

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»',
  bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
  copy: '©', reg: '®', trade: '™', euro: '€', pound: '£', deg: '°',
};

function decodeEntities(value) {
  return String(value).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code < 1 || code > 0x10ffff) return whole;
      try { return String.fromCodePoint(code); } catch { return whole; }
    }
    const named = NAMED_ENTITIES[body.toLowerCase()];
    return named === undefined ? whole : named;
  });
}

function escapeText(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(value) {
  return escapeText(value).replace(/"/g, '&quot;');
}

// Only links a reader can safely follow: no javascript:, no data:.
function safeHref(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^(https?:|mailto:|tel:)/i.test(raw)) return raw;
  if (/^\/[^/]/.test(raw)) return raw;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return '';
  return `https://${raw}`;
}

function parseAttributes(source) {
  const attrs = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match;
  while ((match = re.exec(source))) {
    attrs[match[1].toLowerCase()] = decodeEntities(match[3] ?? match[4] ?? match[5] ?? '');
  }
  return attrs;
}

// A tag scanner: enough HTML to read what an editor or a paste produces, with no
// dependency and no DOM. Anything it does not understand becomes text or is
// dropped, never markup.
function parseHtml(html) {
  const root = { tag: '#root', children: [] };
  const stack = [root];
  const source = String(html || '');
  let i = 0;
  const push = (node) => stack[stack.length - 1].children.push(node);

  while (i < source.length) {
    const lt = source.indexOf('<', i);
    if (lt === -1) {
      push({ text: decodeEntities(source.slice(i)) });
      break;
    }
    if (lt > i) push({ text: decodeEntities(source.slice(i, lt)) });

    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4);
      i = end === -1 ? source.length : end + 3;
      continue;
    }
    const gt = source.indexOf('>', lt + 1);
    if (gt === -1) {
      push({ text: decodeEntities(source.slice(lt)) });
      break;
    }
    const inner = source.slice(lt + 1, gt).trim();
    i = gt + 1;

    if (!inner) continue;
    const closing = inner[0] === '/';
    const selfClosing = inner.endsWith('/');
    const body = inner.replace(/^\/+/, '').replace(/\/+$/, '');
    const name = (body.match(/^[a-zA-Z][a-zA-Z0-9-]*/) || [''])[0].toLowerCase();
    if (!name) continue;
    const attrSource = body.slice(name.length);

    if (DROP_WITH_CONTENT.has(name)) {
      if (!closing) {
        const closeRe = new RegExp(`</\\s*${name}\\s*>`, 'i');
        const rest = source.slice(i);
        const closeMatch = rest.match(closeRe);
        if (closeMatch) i += closeMatch.index + closeMatch[0].length;
        else i = source.length;
      }
      continue;
    }

    const tag = TAG_ALIASES[name] || name;

    if (closing) {
      for (let depth = stack.length - 1; depth > 0; depth -= 1) {
        if (stack[depth].tag === tag) {
          stack.length = depth;
          break;
        }
      }
      continue;
    }

    if (tag === 'br') { push({ tag: 'br', children: [] }); continue; }
    if (tag === 'hr') { push({ tag: 'hr', children: [] }); continue; }
    if (!BLOCK_TAGS.has(tag) && !INLINE_TAGS.has(tag)) continue; // unknown: keep the text inside it

    const attrs = parseAttributes(attrSource);
    const node = { tag, attrs: {}, children: [] };
    if (tag === 'a') {
      const href = safeHref(attrs.href);
      if (href) node.attrs.href = href;
      if (attrs.title) node.attrs.title = String(attrs.title).slice(0, 200);
    }
    push(node);
    if (!selfClosing) stack.push(node);
  }
  return root.children;
}

// Rebuilds a flat list of blocks: no block inside a block, no stray inline text.
// The renderer maps this straight onto elements, so the shape it accepts is the
// only shape that can exist.
function normalizeBlocks(nodes) {
  const out = [];
  let inline = [];

  const flushInline = () => {
    const kept = inline.filter((node) => node.text === undefined || node.text.trim() !== '');
    const hasContent = kept.some((node) => node.text === undefined || node.text.trim() !== '');
    if (kept.length && hasContent) out.push({ tag: 'p', attrs: {}, children: trimInline(kept) });
    inline = [];
  };

  for (const node of nodes || []) {
    if (node.text !== undefined) { inline.push({ text: node.text }); continue; }
    if (INLINE_TAGS.has(node.tag)) {
      if (node.tag === 'br') { inline.push({ tag: 'br', attrs: {}, children: [] }); continue; }
      inline.push({ tag: node.tag, attrs: node.attrs || {}, children: normalizeInline(node.children) });
      continue;
    }
    flushInline();
    if (node.tag === 'hr') { out.push({ tag: 'hr', attrs: {}, children: [] }); continue; }
    if (node.tag === 'ul' || node.tag === 'ol') {
      const items = [];
      for (const child of node.children || []) {
        if (child.tag === 'li') {
          const content = normalizeInline(child.children);
          if (content.length) items.push({ tag: 'li', attrs: {}, children: content });
        } else if (child.tag === 'ul' || child.tag === 'ol') {
          for (const nested of child.children || []) {
            if (nested.tag !== 'li') continue;
            const content = normalizeInline(nested.children);
            if (content.length) items.push({ tag: 'li', attrs: {}, children: content });
          }
        } else {
          const content = normalizeInline([child]);
          if (content.length) items.push({ tag: 'li', attrs: {}, children: content });
        }
      }
      if (items.length) out.push({ tag: node.tag, attrs: {}, children: items });
      continue;
    }
    // A paragraph or a heading: everything inside it is inline.
    const content = normalizeInline(node.children);
    if (content.length) out.push({ tag: node.tag, attrs: {}, children: content });
  }
  flushInline();
  return out;
}

function normalizeInline(nodes) {
  const out = [];
  for (const node of nodes || []) {
    if (node.text !== undefined) { out.push({ text: node.text }); continue; }
    if (node.tag === 'br') { out.push({ tag: 'br', attrs: {}, children: [] }); continue; }
    if (!INLINE_TAGS.has(node.tag)) {
      // A block inside inline content (a paragraph pasted inside bold text) keeps
      // its words as inline content instead of disappearing.
      out.push(...normalizeInline(node.children));
      continue;
    }
    out.push({ tag: node.tag, attrs: node.attrs || {}, children: normalizeInline(node.children) });
  }
  return trimInline(out);
}

function trimInline(nodes) {
  const out = nodes.map((node) => ({ ...node }));
  while (out.length && out[0].text !== undefined && out[0].text.trim() === '') out.shift();
  while (out.length && out[out.length - 1].text !== undefined && out[out.length - 1].text.trim() === '') out.pop();
  if (out.length && out[0].text !== undefined) out[0] = { text: out[0].text.replace(/^\s+/, '') };
  if (out.length && out[out.length - 1].text !== undefined) {
    const last = out.length - 1;
    out[last] = { text: out[last].text.replace(/\s+$/, '') };
  }
  return out;
}

function treeToHtml(nodes) {
  return (nodes || []).map((node) => {
    if (node.text !== undefined) return escapeText(node.text);
    if (node.tag === 'br') return '<br>';
    if (node.tag === 'hr') return '<hr>';
    const attrs = node.attrs || {};
    let open = `<${node.tag}`;
    if (node.tag === 'a') {
      if (attrs.href) open += ` href="${escapeAttr(attrs.href)}"`;
      if (attrs.title) open += ` title="${escapeAttr(attrs.title)}"`;
    }
    open += '>';
    const close = node.tag === 'br' ? '' : `</${node.tag}>`;
    return open + treeToHtml(node.children) + close;
  }).join('');
}

// Plain text the admin pasted or saved before the editor existed: the same day
// markers, paragraphs and lists the pages already render, as real blocks.
function blocksFromPlainText(text, { splitParagraphs = true } = {}) {
  const blocks = descriptionBlocks(text, { prose: true, splitParagraphs });
  const tree = [];
  for (const block of blocks) {
    if (block.rule) { tree.push({ tag: 'hr', attrs: {}, children: [] }); continue; }
    if (block.heading) tree.push({ tag: 'h3', attrs: {}, children: [{ text: block.heading }] });
    for (const paragraph of block.paragraphs || []) {
      if (paragraph.trim()) tree.push({ tag: 'p', attrs: {}, children: [{ text: paragraph }] });
    }
    if (block.body && block.body.trim()) tree.push({ tag: 'p', attrs: {}, children: [{ text: block.body }] });
    if (block.list && block.list.length) {
      tree.push({
        tag: 'ul',
        attrs: {},
        children: block.list.map((item) => ({ tag: 'li', attrs: {}, children: [{ text: item }] })),
      });
    }
  }
  return tree;
}

const blockText = (node) => (node.children || []).map((c) => (c.text !== undefined ? c.text : blockText(c))).join('');

// Markup written in the editor can carry a label as a plain paragraph
// ("Was Sie mitbringen sollten:" over a list). It becomes the same heading the
// plain-text path produces, so both formats read alike.
function promoteLabels(blocks) {
  const out = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const next = blocks[i + 1];
    if (block.tag !== 'p') { out.push(block); continue; }
    const text = blockText(block).trim();
    const short = text.length > 0 && text.length <= 80 && !/[.…]$/.test(text);
    const endsWithColon = /:$/.test(text);
    const introducesList = Boolean(next) && (next.tag === 'ul' || next.tag === 'ol');
    if (!short || !(endsWithColon || introducesList)) { out.push(block); continue; }
    out.push({ tag: 'h3', attrs: {}, children: block.children });
  }
  return out;
}

export function looksLikeHtml(value) {
  return HTML_HINT.test(String(value || ''));
}

/** Stored description (HTML or plain text) as renderable blocks. */
export function contentToBlocks(content) {
  const raw = String(content == null ? '' : content);
  if (!raw.trim()) return [];
  // A value that carries markup is read as markup, even when that leaves no
  // blocks: falling back to plain text would print the tags themselves.
  if (looksLikeHtml(raw)) return promoteLabels(normalizeBlocks(parseHtml(raw)));
  return blocksFromPlainText(raw);
}

/** A value from an editor or an API: parsed, filtered, rebuilt as clean markup. */
export function sanitizeHtml(html) {
  return treeToHtml(normalizeBlocks(parseHtml(html)));
}

/** Plain text turned into the markup the editor starts from. */
export function plainTextToHtml(text) {
  const raw = String(text == null ? '' : text);
  if (!raw.trim()) return '';
  if (looksLikeHtml(raw)) return sanitizeHtml(raw);
  return treeToHtml(blocksFromPlainText(raw));
}

/** What the editor should show for a stored value, whichever format it is in. */
export function contentToHtml(content) {
  const raw = String(content == null ? '' : content);
  if (!raw.trim()) return '';
  if (looksLikeHtml(raw)) return sanitizeHtml(raw);
  // The editor opens a plain-text value without splitting it any further: what
  // it shows and saves has to be the same characters it was given.
  return treeToHtml(blocksFromPlainText(raw, { splitParagraphs: false }));
}

/** The plain words of a value, for a translation service or a search index. */
export function htmlToText(html) {
  const blocks = contentToBlocks(html);
  const lines = [];
  const walk = (nodes) => nodes.map((node) => {
    if (node.text !== undefined) return node.text;
    if (node.tag === 'br') return '\n';
    const inner = walk(node.children || []);
    if (node.tag === 'li') return `- ${inner}`;
    if (BLOCK_TAGS.has(node.tag)) return `${inner}\n\n`;
    return inner;
  }).join('');
  for (const block of blocks) {
    lines.push(walk([block]).replace(/\n{3,}/g, '\n\n').trim());
  }
  return lines.filter(Boolean).join('\n\n');
}
