import { descriptionBlocks } from '@/lib/descriptionBlocks';

/**
 * A stored description rendered as readable blocks: a heading line for each day
 * marker the admin typed, its body under it, real line breaks kept, and a text
 * column that stays at a comfortable reading measure instead of the full page
 * width. The text itself is passed through unchanged.
 */
export default function DescriptionBlocks({ text, style }) {
  const blocks = descriptionBlocks(text);
  if (!blocks.length) return null;
  return (
    <div style={{ maxWidth: '68ch', lineHeight: 1.75, color: 'var(--text-secondary)', ...style }}>
      {blocks.map((block, i) => (
        <div key={i} style={{ marginBottom: i === blocks.length - 1 ? 0 : '1.15rem' }}>
          {block.heading ? (
            <h3 style={{ fontFamily: 'var(--font-title)', fontSize: '1.02rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 0.3rem' }}>
              {block.heading}
            </h3>
          ) : null}
          {block.body ? <p style={{ margin: 0 }}>{block.body}</p> : null}
          {block.list && block.list.length ? (
            <ul style={{ margin: block.body ? '0.45rem 0 0' : 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              {block.list.map((item, j) => <li key={j}>{item}</li>)}
            </ul>
          ) : null}
        </div>
      ))}
    </div>
  );
}
