'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { contentToHtml, sanitizeHtml, plainTextToHtml } from '@/lib/richText';
import styles from './RichTextEditor.module.css';

/**
 * The description editor: headings, paragraphs, bulleted and numbered lists,
 * bold, italic and links, saved as clean HTML.
 *
 * Two things make it usable for text that is copy-pasted rather than written:
 * a plain-text value opens already formatted (day markers become headings, blank
 * lines become paragraphs, dashed runs become a list), and pasting raw text
 * formats what is pasted instead of dropping a wall of text into one block.
 *
 * Everything that leaves the editor goes through sanitizeHtml, so only the tags
 * this editor offers can be stored.
 */

const BUTTON = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: '34px',
  height: '32px',
  padding: '0 8px',
  borderRadius: '6px',
  border: '1px solid rgba(201, 162, 39, 0.35)',
  background: 'rgba(255,255,255,0.04)',
  color: 'var(--text-primary)',
  fontSize: '0.82rem',
  fontWeight: 700,
  cursor: 'pointer',
  lineHeight: 1,
};

export default function RichTextEditor({
  name,
  value,
  onChange,
  placeholder = 'Write the description, or paste the text you already have…',
  minHeight = 190,
  dir = 'ltr',
}) {
  const ref = useRef(null);
  const lastEmitted = useRef(null);
  const initial = useMemo(() => contentToHtml(value), []);
  const [empty, setEmpty] = useState(!initial);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (lastEmitted.current !== null && value === lastEmitted.current) return;
    const html = contentToHtml(value);
    if (el.innerHTML !== html) el.innerHTML = html;
    lastEmitted.current = value;
    setEmpty(!el.textContent.trim());
  }, [value]);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    const html = sanitizeHtml(el.innerHTML);
    setEmpty(!el.textContent.trim());
    lastEmitted.current = html;
    onChange(html);
  };

  const command = (cmd, arg) => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    document.execCommand(cmd, false, arg);
    emit();
  };

  const addLink = () => {
    const el = ref.current;
    if (!el) return;
    const url = window.prompt('Link address (https://…)', 'https://');
    if (!url) return;
    el.focus();
    document.execCommand('createLink', false, url.trim());
    emit();
  };

  const onPaste = (event) => {
    const el = ref.current;
    if (!el) return;
    const text = event.clipboardData?.getData('text/plain');
    if (!text) return; // an image or a file: leave the browser's own handling alone
    event.preventDefault();
    const html = plainTextToHtml(text);
    if (!html) return;
    document.execCommand('insertHTML', false, html);
    emit();
  };

  return (
    <div>
      <div
        role="toolbar"
        aria-label="Description formatting"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.4rem' }}
      >
        <button type="button" title="Heading" style={BUTTON} onClick={() => command('formatBlock', 'h2')}>H2</button>
        <button type="button" title="Small heading" style={BUTTON} onClick={() => command('formatBlock', 'h3')}>H3</button>
        <button type="button" title="Normal paragraph" style={BUTTON} onClick={() => command('formatBlock', 'p')}>¶</button>
        <button type="button" title="Bold" style={{ ...BUTTON, fontWeight: 900 }} onClick={() => command('bold')}>B</button>
        <button type="button" title="Italic" style={{ ...BUTTON, fontStyle: 'italic' }} onClick={() => command('italic')}>I</button>
        <button type="button" title="Bulleted list" style={BUTTON} onClick={() => command('insertUnorderedList')}>• List</button>
        <button type="button" title="Numbered list" style={BUTTON} onClick={() => command('insertOrderedList')}>1. List</button>
        <button type="button" title="Link" style={BUTTON} onClick={addLink}>🔗</button>
        <button type="button" title="Clear formatting" style={BUTTON} onClick={() => command('removeFormat')}>✕</button>
      </div>
      <div style={{ position: 'relative' }}>
        {empty ? (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: '12px',
              left: '14px',
              right: '14px',
              color: 'var(--text-tertiary)',
              fontSize: '0.9rem',
              pointerEvents: 'none',
            }}
          >
            {placeholder}
          </span>
        ) : null}
        <div
          ref={ref}
          id={name}
          className={styles.editor}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Description"
          dir={dir}
          onInput={emit}
          onBlur={emit}
          onPaste={onPaste}
          style={{
            minHeight: `${minHeight}px`,
            padding: '12px 14px',
            background: '#1e293b',
            color: '#ffffff',
            border: '1px solid rgba(201,162,39,0.3)',
            borderRadius: '6px',
            outline: 'none',
            fontSize: '0.92rem',
            lineHeight: 1.7,
            overflowY: 'auto',
            textAlign: dir === 'rtl' ? 'right' : 'left',
          }}
        />
      </div>
      <p style={{ margin: '0.35rem 0 0', color: 'var(--text-tertiary)', fontSize: '0.76rem' }}>
        Paste raw text and it is formatted for you: a day marker becomes a heading, blank lines become
        paragraphs, lines starting with - become a list. Saved as clean HTML.
      </p>
    </div>
  );
}
