import { descriptionBlocks } from '@/lib/descriptionBlocks';

/**
 * A stored description rendered as readable blocks: a heading line for each day
 * marker the admin typed, its body under it, real line breaks kept, and a text
 * column that stays at a comfortable reading measure instead of the full page
 * width. The text itself is passed through unchanged.
 *
 * `prose` is for a page whose whole body is one description (the trip page): a
 * long stored paragraph is broken at its own sentence boundaries into several
 * paragraphs, a short line ending in a colon becomes a heading, and dashed or
 * numbered runs become a real list. No word is added, removed or reordered.
 */
export default function DescriptionBlocks({ text, style, prose = false }) {
  const blocks = descriptionBlocks(text, { prose });
  if (!blocks.length) return null;
  const measure = prose ? '66ch' : '68ch';
  return (
    <div style={{ maxWidth: measure, lineHeight: prose ? 1.85 : 1.75, color: 'var(--text-secondary)', ...style }}>
      {blocks.map((block, i) => (
        <div key={i} style={{ marginBottom: i === blocks.length - 1 ? 0 : '1.15rem' }}>
          {block.heading ? (
            <h3 style={{ fontFamily: 'var(--font-title)', fontSize: '1.02rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 0.3rem' }}>
              {block.heading}
            </h3>
          ) : null}
          {block.paragraphs && block.paragraphs.length
            ? block.paragraphs.map((paragraph, j) => (
                <p key={j} style={{ margin: j === block.paragraphs.length - 1 ? 0 : '0 0 0.9rem' }}>{paragraph}</p>
              ))
            : block.body ? <p style={{ margin: 0 }}>{block.body}</p> : null}
          {block.list && block.list.length ? (
            <ul style={{ margin: block.body || (block.paragraphs && block.paragraphs.length) ? '0.45rem 0 0' : 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              {block.list.map((item, j) => <li key={j}>{item}</li>)}
            </ul>
          ) : null}
        </div>
      ))}
    </div>
  );
}
