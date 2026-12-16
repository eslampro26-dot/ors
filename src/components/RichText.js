'use client';

import { useMemo } from 'react';
import { contentToBlocks } from '@/lib/richText';
import styles from './RichText.module.css';

/**
 * A stored description rendered from its blocks: real headings, paragraphs and
 * lists, a text column that stays at a comfortable reading measure, and nothing
 * that was not in the stored text. Values saved as plain text are formatted the
 * same way they are on the trip page (day markers become headings, blank lines
 * become paragraphs, dashed runs become a list), so every existing record keeps
 * working and its stored text is never rewritten.
 *
 * The tree comes from richText.js, which parses the stored value itself; no
 * stored markup is ever handed to the browser as HTML.
 */

// "Tag 1", "День 2", "第 3 天", "1 日目" — the marker that opens a day heading.
const DAY_PREFIX = /^(?:Day|Tag|Jour|Día|Dia|Giorno|Gün|День|اليوم)\s*(\d+)|^第\s*(\d+)\s*天|^(\d+)\s*日目/i;

function dayParts(text) {
  const match = String(text || '').match(DAY_PREFIX);
  if (!match) return null;
  const number = match[1] || match[2] || match[3];
  const rest = String(text).slice(match[0].length).replace(/^\s*[–—\-:.]+\s*/, '').trim();
  return { number, title: rest || String(text).trim() };
}

function renderInline(nodes, keyPrefix) {
  return (nodes || []).map((node, i) => {
    const key = `${keyPrefix}-${i}`;
    if (node.text !== undefined) return node.text;
    if (node.tag === 'br') return <br key={key} />;
    if (node.tag === 'strong') return <strong key={key} className={styles.strong}>{renderInline(node.children, key)}</strong>;
    if (node.tag === 'em') return <em key={key}>{renderInline(node.children, key)}</em>;
    if (node.tag === 'a') {
      const href = node.attrs?.href;
      const external = Boolean(href && href.startsWith('http'));
      return (
        <a
          key={key}
          href={href}
          title={node.attrs?.title}
          target={external ? '_blank' : undefined}
          rel={external ? 'noopener noreferrer nofollow' : undefined}
          className={styles.link}
        >
          {renderInline(node.children, key)}
        </a>
      );
    }
    return renderInline(node.children, key);
  });
}

const textOf = (nodes) => (nodes || []).map((node) => (node.text !== undefined ? node.text : textOf(node.children))).join('');

export default function RichText({ content, style, prose = true }) {
  const blocks = useMemo(() => contentToBlocks(content), [content]);
  if (!blocks.length) return null;

  let dayCount = 0;

  return (
    <div className={styles.root} style={{ ...(prose ? null : { maxWidth: '68ch', lineHeight: 1.75 }), ...style }}>
      {blocks.map((block, i) => {
        const key = i;
        if (block.tag === 'hr') return <hr key={key} className={styles.rule} />;

        if (block.tag === 'h2' || block.tag === 'h3' || block.tag === 'h4') {
          const text = textOf(block.children);
          const day = dayParts(text);
          if (day) {
            dayCount += 1;
            const divided = dayCount > 1 ? ` ${styles.dayDivided}` : '';
            return (
              <h3 key={key} className={`${styles.day}${divided}`}>
                <span className={styles.badge} aria-hidden="true">{day.number}</span>
                <span className={styles.dayTitle}>{day.title}</span>
              </h3>
            );
          }
          return <h3 key={key} className={styles.heading}>{renderInline(block.children, `h${i}`)}</h3>;
        }

        if (block.tag === 'ul' || block.tag === 'ol') {
          const ListTag = block.tag === 'ol' ? 'ol' : 'ul';
          const listClass = block.tag === 'ol' ? `${styles.list} ${styles.numbered}` : styles.list;
          return (
            <ListTag key={key} className={listClass}>
              {(block.children || []).map((item, j) => (
                <li key={j}>{renderInline(item.children, `l${i}-${j}`)}</li>
              ))}
            </ListTag>
          );
        }

        if (block.tag === 'blockquote') {
          return (
            <blockquote
              key={key}
              style={{
                margin: 0,
                paddingLeft: '1rem',
                borderLeft: '3px solid var(--gold-500)',
                color: 'var(--text-secondary)',
              }}
            >
              {renderInline(block.children, `q${i}`)}
            </blockquote>
          );
        }

        return <p key={key} className={styles.paragraph}>{renderInline(block.children, `p${i}`)}</p>;
      })}
    </div>
  );
}
