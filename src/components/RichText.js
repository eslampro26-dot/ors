'use client';

import { useMemo } from 'react';
import { contentToBlocks } from '@/lib/richText';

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

function renderInline(nodes, keyPrefix) {
  return (nodes || []).map((node, i) => {
    const key = `${keyPrefix}-${i}`;
    if (node.text !== undefined) return node.text;
    if (node.tag === 'br') return <br key={key} />;
    if (node.tag === 'strong') return <strong key={key} style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{renderInline(node.children, key)}</strong>;
    if (node.tag === 'em') return <em key={key}>{renderInline(node.children, key)}</em>;
    if (node.tag === 'a') {
      return (
        <a
          key={key}
          href={node.attrs?.href}
          title={node.attrs?.title}
          target={node.attrs?.href && node.attrs.href.startsWith('http') ? '_blank' : undefined}
          rel={node.attrs?.href && node.attrs.href.startsWith('http') ? 'noopener noreferrer nofollow' : undefined}
          style={{ color: 'var(--gold-600)', textDecoration: 'underline' }}
        >
          {renderInline(node.children, key)}
        </a>
      );
    }
    return renderInline(node.children, key);
  });
}

export default function RichText({ content, style, prose = true }) {
  const blocks = useMemo(() => contentToBlocks(content), [content]);
  if (!blocks.length) return null;

  const headingStyle = {
    fontFamily: 'var(--font-title)',
    fontSize: '1.02rem',
    fontWeight: 700,
    color: 'var(--text-primary)',
    margin: '0 0 0.35rem',
  };

  return (
    <div
      style={{
        maxWidth: prose ? '66ch' : '68ch',
        lineHeight: prose ? 1.85 : 1.75,
        color: 'var(--text-secondary)',
        ...style,
      }}
    >
      {blocks.map((block, i) => {
        const isLast = i === blocks.length - 1;
        const wrapStyle = { marginBottom: isLast ? 0 : '1.15rem' };
        if (block.tag === 'h2' || block.tag === 'h3' || block.tag === 'h4') {
          return (
            <div key={i} style={wrapStyle}>
              <h3 style={headingStyle}>{renderInline(block.children, `h${i}`)}</h3>
            </div>
          );
        }
        if (block.tag === 'ul' || block.tag === 'ol') {
          const ListTag = block.tag === 'ol' ? 'ol' : 'ul';
          return (
            <div key={i} style={wrapStyle}>
              <ListTag
                style={{
                  margin: 0,
                  paddingLeft: '1.15rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.3rem',
                  listStyleType: block.tag === 'ol' ? 'decimal' : 'disc',
                }}
              >
                {(block.children || []).map((item, j) => (
                  <li key={j}>{renderInline(item.children, `l${i}-${j}`)}</li>
                ))}
              </ListTag>
            </div>
          );
        }
        if (block.tag === 'blockquote') {
          return (
            <div key={i} style={wrapStyle}>
              <blockquote
                style={{
                  margin: 0,
                  paddingLeft: '1rem',
                  borderLeft: '3px solid var(--gold-500)',
                  color: 'var(--text-secondary)',
                }}
              >
                {renderInline(block.children, `q${i}`)}
              </blockquote>
            </div>
          );
        }
        return (
          <div key={i} style={wrapStyle}>
            <p style={{ margin: 0 }}>{renderInline(block.children, `p${i}`)}</p>
          </div>
        );
      })}
    </div>
  );
}
