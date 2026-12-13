'use client';

import styles from './page.module.css';

// Every language a saved record is published in, with the value stored for it
// and where that value came from: generated automatically when the record was
// saved, or typed by a person in this panel.
//
// Editing any row here is enough to make that language the operator's own: the
// server keeps a value that differs from the stored one and never regenerates
// it afterwards, even when the English source changes.

const LANGUAGES = [
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'it', label: 'Italian', native: 'Italiano' },
  { code: 'ru', label: 'Russian', native: 'Русский' },
  { code: 'tr', label: 'Turkish', native: 'Türkçe' },
  { code: 'zh', label: 'Chinese', native: '中文' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
];

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const CHIP = {
  generated: { text: 'auto', color: '#38bdf8', border: 'rgba(56,189,248,0.45)', background: 'rgba(56,189,248,0.12)' },
  edited: { text: 'edited by you', color: '#34d399', border: 'rgba(52,211,153,0.45)', background: 'rgba(52,211,153,0.12)' },
  stored: { text: 'stored', color: '#94a3b8', border: 'rgba(148,163,184,0.4)', background: 'rgba(148,163,184,0.1)' },
  missing: { text: 'missing', color: '#f87171', border: 'rgba(248,113,113,0.45)', background: 'rgba(248,113,113,0.1)' },
  pendingReset: { text: 'regenerates on save', color: '#c9a227', border: 'rgba(201,162,39,0.55)', background: 'rgba(201,162,39,0.14)' },
};

function statusOf(values, meta, base, code) {
  const field = `${base}${cap(code)}`;
  const value = values?.[field];
  const entry = meta?.[field];
  if (entry?.origin === 'edited') return { status: 'edited', entry, field };
  if (entry?.origin === 'generated') return { status: 'generated', entry, field };
  if (typeof value === 'string' && value.trim()) return { status: 'stored', entry: null, field };
  return { status: 'missing', entry: null, field };
}

export default function TranslationPanel({
  title,
  fields,
  values,
  meta,
  onChange,
  note,
  defaultOpen = false,
  // Where this panel's fields live on the record: '' for the record itself,
  // 'rooms.<room id>.' for a room category. It is what "reset to auto" names.
  fieldPrefix = '',
  pendingResets = [],
  onReset,
}) {
  const rows = [];
  const counts = { generated: 0, edited: 0, stored: 0, missing: 0 };
  for (const language of LANGUAGES) {
    const cells = fields.map((field) => {
      const state = statusOf(values, meta, field.key, language.code);
      counts[state.status] += 1;
      return { ...field, ...state };
    });
    rows.push({ language, cells });
  }

  const parts = [];
  if (counts.generated) parts.push(`${counts.generated} auto`);
  if (counts.edited) parts.push(`${counts.edited} edited by you`);
  if (counts.stored) parts.push(`${counts.stored} stored`);
  if (counts.missing) parts.push(`${counts.missing} missing`);

  return (
    <details
      open={defaultOpen}
      style={{
        marginBottom: '1rem',
        border: '1px solid rgba(201,162,39,0.25)',
        borderRadius: '8px',
        background: 'rgba(255,255,255,0.02)',
        padding: '0.7rem 0.9rem',
      }}
    >
      <summary style={{ cursor: 'pointer', color: 'var(--gold-400)', fontSize: '0.85rem', fontWeight: 700 }}>
        🌐 {title}
        <span style={{ marginLeft: '0.6rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>
          {parts.length ? parts.join(' · ') : 'nothing stored yet'}
        </span>
      </summary>

      {note ? (
        <p style={{ margin: '0.5rem 0 0.7rem', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{note}</p>
      ) : null}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginTop: '0.7rem' }}>
        {rows.map(({ language, cells }) => (
          <div key={language.code} style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '0.7rem', alignItems: 'start' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', paddingTop: '0.35rem' }}>
              <div style={{ fontWeight: 700 }}>{language.native}</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{language.code.toUpperCase()}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {cells.map((cell) => {
                const fullField = `${fieldPrefix}${cell.field}`;
                const pendingReset = pendingResets.includes(fullField);
                const chip = pendingReset ? CHIP.pendingReset : CHIP[cell.status];
                return (
                  <div key={cell.field}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.2rem' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{cell.label}</span>
                      <span
                        style={{
                          fontSize: '0.66rem',
                          padding: '1px 6px',
                          borderRadius: '999px',
                          color: chip.color,
                          border: `1px solid ${chip.border}`,
                          background: chip.background,
                        }}
                      >
                        {chip.text}
                      </span>
                      {cell.entry?.staleSource ? (
                        <span style={{ fontSize: '0.66rem', color: '#fbbf24' }}>
                          English changed after this was written
                        </span>
                      ) : null}
                      {!pendingReset && cell.status !== 'missing' && onReset ? (
                        <button
                          type="button"
                          onClick={() => onReset(fullField)}
                          title="Throw this language away and let the next save translate it again from the English text"
                          style={{
                            fontSize: '0.64rem',
                            padding: '1px 6px',
                            borderRadius: '999px',
                            border: '1px solid rgba(148,163,184,0.45)',
                            background: 'transparent',
                            color: 'var(--text-tertiary)',
                            cursor: 'pointer',
                          }}
                        >
                          reset to auto
                        </button>
                      ) : null}
                    </div>
                    {cell.multiline ? (
                      <textarea
                        value={values?.[cell.field] || ''}
                        onChange={(e) => onChange(cell.field, e.target.value)}
                        rows={cell.rows || 3}
                        className={styles.input}
                        style={{ width: '100%', resize: 'vertical', fontSize: '0.8rem', background: '#0c0f17', color: '#f8fafc', colorScheme: 'dark' }}
                      />
                    ) : (
                      <input
                        type="text"
                        value={values?.[cell.field] || ''}
                        onChange={(e) => onChange(cell.field, e.target.value)}
                        className={styles.input}
                        style={{ width: '100%', fontSize: '0.8rem', background: '#0c0f17', color: '#f8fafc', colorScheme: 'dark' }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}
