'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

// Settings → Email (SMTP).
// One screen for the account the site sends mail from. The password is written
// once and never shown again; the server refuses to save anything it cannot
// connect with, so a typo cannot stop the booking emails.

const card = {
  background: 'var(--bg-card, rgba(255,255,255,0.03))',
  border: '1px solid var(--border-subtle)',
  borderRadius: '12px',
  padding: '1.5rem',
};

const label = {
  display: 'block',
  marginBottom: '0.4rem',
  color: 'var(--text-secondary)',
  fontWeight: 'bold',
  fontSize: '0.85rem',
};

const input = {
  width: '100%',
  padding: '10px 14px',
  background: 'rgba(255,255,255,0.04)',
  color: 'inherit',
  border: '1px solid var(--border-medium)',
  borderRadius: '6px',
  outline: 'none',
  textAlign: 'left',
  fontFamily: 'var(--font-en)',
};

const hint = {
  marginTop: '0.35rem',
  fontSize: '0.75rem',
  color: 'var(--text-secondary)',
  lineHeight: 1.5,
};

const SOURCE_TEXT = {
  admin: {
    en: 'Saved in this panel',
    ar: 'محفوظ من هذه اللوحة',
    tone: '#10b981',
  },
  env: {
    en: 'Server settings (environment variables)',
    ar: 'إعدادات السيرفر (متغيرات البيئة)',
    tone: '#60a5fa',
  },
  settings: {
    en: 'Legacy fields on the settings document',
    ar: 'حقول قديمة في مستند الإعدادات',
    tone: '#f59e0b',
  },
  none: {
    en: 'Not configured — no mail is being sent',
    ar: 'غير مهيأ — لا يتم إرسال بريد',
    tone: '#ef4444',
  },
};

export default function AdminEmailSettings() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState(null); // {type:'ok'|'err', text, hint}
  const [state, setState] = useState({ saved: null, effective: null, envConfigured: false });

  const [form, setForm] = useState({
    host: '',
    port: '465',
    user: '',
    pass: '',
    fromName: 'ORLUXUS',
    fromEmail: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/smtp-settings', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        setMessage({ type: 'err', text: data.error || 'Could not read the mail settings.' });
        return;
      }
      setState({ saved: data.saved || null, effective: data.effective || null, envConfigured: !!data.envConfigured });
      const s = data.saved;
      if (s) {
        setForm({
          host: s.host || '',
          port: String(s.port || 465),
          user: s.user || '',
          pass: '',
          fromName: s.fromName || 'ORLUXUS',
          fromEmail: s.fromEmail || s.user || '',
        });
      } else if (data.effective) {
        setForm((f) => ({
          ...f,
          host: data.effective.host || f.host,
          port: String(data.effective.port || f.port),
          fromName: data.effective.fromName || f.fromName,
        }));
      }
    } catch (e) {
      setMessage({ type: 'err', text: e?.message || 'Could not read the mail settings.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const post = async (action, extra = {}) => {
    setBusy(action);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/smtp-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        setMessage({
          type: 'err',
          text: data.error || 'The request failed.',
          hint: data.hint || '',
        });
        return null;
      }
      if (action === 'save' || action === 'deactivate' || action === 'forget') {
        setState({ saved: data.saved || null, effective: data.effective || null, envConfigured: state.envConfigured });
        if (action !== 'forget') {
          setForm((f) => ({ ...f, pass: '' }));
        }
      }
      return data;
    } catch (e) {
      setMessage({ type: 'err', text: e?.message || 'The request failed.' });
      return null;
    } finally {
      setBusy('');
    }
  };

  const handleTest = async () => {
    const data = await post('test', form);
    if (data) {
      setMessage({ type: 'ok', text: 'The server connected successfully with these values. Nothing was saved yet.' });
    }
  };

  const handleSave = async () => {
    const data = await post('save', form);
    if (data) {
      setMessage({
        type: 'ok',
        text: 'Saved. The site now sends mail with this account — no redeploy needed.',
      });
    }
  };

  const handleDeactivate = async () => {
    if (!window.confirm('Stop using the account saved here and go back to the server settings?')) return;
    const data = await post('deactivate');
    if (data) {
      setMessage({ type: 'ok', text: 'The saved account is switched off. The server settings are used again.' });
    }
  };

  const handleForget = async () => {
    if (!window.confirm('Delete the saved mail account and its password? Booking mail will fall back to the server settings.')) return;
    const data = await post('forget');
    if (data) {
      setMessage({ type: 'ok', text: 'The saved account and password were deleted.' });
    }
  };

  const eff = state.effective;
  const src = eff?.source || 'none';
  const srcMeta = SOURCE_TEXT[src] || SOURCE_TEXT.none;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xl, 2rem)', textAlign: 'left', maxWidth: '900px' }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <h2 style={{ color: 'var(--text-primary)', fontWeight: '800', margin: 0 }}>Email settings (SMTP)</h2>
          <Link href="/orluxus-management/settings" style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            ← Back to Settings
          </Link>
        </div>
        <p style={{ color: 'var(--text-secondary)', marginTop: '0.5rem', lineHeight: 1.7 }}>
          The account the site sends booking confirmations and partner mail from. Edit it here and it takes effect
          on the next email — no redeploy, no code change.
        </p>
        <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem', lineHeight: 1.7, direction: 'rtl', textAlign: 'right' }}>
          من هنا تعدّل حساب الإرسال الخاص بالموقع (تأكيدات الحجوزات وبريد الشركاء). أي تعديل يسري على الإيميل التالي
          بدون رفع نسخة جديدة.
        </p>
      </div>

      {message && (
        <div
          style={{
            background: message.type === 'ok' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
            border: `1px solid ${message.type === 'ok' ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`,
            color: message.type === 'ok' ? '#34d399' : '#f87171',
            padding: '0.9rem 1rem',
            borderRadius: '8px',
            fontSize: '0.85rem',
            lineHeight: 1.6,
            fontWeight: '600',
          }}
        >
          {message.text}
          {message.hint ? <div style={{ marginTop: '0.4rem', fontWeight: '400', opacity: 0.9 }}>{message.hint}</div> : null}
        </div>
      )}

      <div style={card}>
        <h3 style={{ margin: '0 0 1rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.5rem' }}>
          What the site uses right now
        </h3>
        {loading ? (
          <p style={{ color: 'var(--text-secondary)' }}>Loading…</p>
        ) : eff ? (
          <div style={{ display: 'grid', gap: '0.5rem', fontSize: '0.9rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Source:</span>
              <span style={{ color: srcMeta.tone, fontWeight: '700' }}>{srcMeta.en}</span>
              <span style={{ color: 'var(--text-secondary)', direction: 'rtl' }}>— {srcMeta.ar}</span>
            </div>
            <div><span style={{ color: 'var(--text-secondary)' }}>Server: </span><b>{eff.host}:{eff.port}</b> <span style={{ color: 'var(--text-secondary)' }}>({eff.secure ? 'SSL' : 'STARTTLS'})</span></div>
            <div><span style={{ color: 'var(--text-secondary)' }}>Username: </span><b>{eff.user}</b></div>
            <div><span style={{ color: 'var(--text-secondary)' }}>Sender: </span><b>{eff.fromName}</b> &lt;{eff.fromEmail}&gt;</div>
            {state.saved?.updatedAt ? (
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                Saved here: {new Date(state.saved.updatedAt).toLocaleString()} — password {state.saved.hasPassword ? 'stored' : 'missing'}
              </div>
            ) : null}
          </div>
        ) : (
          <p style={{ color: '#f87171', fontWeight: '700' }}>
            No mail account is configured. Booking emails are not being sent.
          </p>
        )}
      </div>

      <div style={card}>
        <h3 style={{ margin: '0 0 1rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.5rem' }}>
          The account
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.1rem' }}>
          <div>
            <label style={label}>SMTP host</label>
            <input style={input} value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} placeholder="smtp.gmail.com" autoComplete="off" />
          </div>
          <div>
            <label style={label}>Port</label>
            <input style={input} value={form.port} onChange={(e) => setForm({ ...form, port: e.target.value })} placeholder="465" autoComplete="off" inputMode="numeric" />
            <div style={hint}>465 = SSL · 587 = STARTTLS</div>
          </div>
          <div>
            <label style={label}>Username (the mailbox)</label>
            <input style={input} value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })} placeholder="orluxusservice@gmail.com" autoComplete="off" />
          </div>
          <div>
            <label style={label}>Password / App Password</label>
            <input
              style={input}
              type="password"
              value={form.pass}
              onChange={(e) => setForm({ ...form, pass: e.target.value })}
              placeholder={state.saved?.hasPassword ? '•••••••• (leave blank to keep the saved one)' : '••••••••••••••••'}
              autoComplete="new-password"
            />
            <div style={hint}>Stored encrypted. It is never shown again after saving.</div>
          </div>
          <div>
            <label style={label}>Sender name</label>
            <input style={input} value={form.fromName} onChange={(e) => setForm({ ...form, fromName: e.target.value })} placeholder="ORLUXUS" autoComplete="off" />
          </div>
          <div>
            <label style={label}>Reply-to / sender address</label>
            <input style={input} value={form.fromEmail} onChange={(e) => setForm({ ...form, fromEmail: e.target.value })} placeholder="info@orluxus.com" autoComplete="off" />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', marginTop: '1.4rem', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={handleSave} disabled={!!busy} style={{ padding: '0.8rem 1.2rem' }}>
            {busy === 'save' ? '⏳ Saving…' : '💾 Save and use these settings'}
          </button>
          <button className="btn btn-secondary" onClick={handleTest} disabled={!!busy} style={{ padding: '0.8rem 1.2rem' }}>
            {busy === 'test' ? '⏳ Testing…' : '⚡ Test connection'}
          </button>
        </div>
        <div style={hint}>
          Saving runs the connection test first. If the server cannot sign in with these values, nothing is saved and
          the current account keeps working.
        </div>
      </div>

      <div style={card}>
        <h3 style={{ margin: '0 0 1rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.5rem' }}>
          Going back
        </h3>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" onClick={handleDeactivate} disabled={!!busy || !state.saved} style={{ padding: '0.8rem 1.2rem' }}>
            ↩ Use the server settings instead
          </button>
          <button
            className="btn btn-secondary"
            onClick={handleForget}
            disabled={!!busy || !state.saved}
            style={{ padding: '0.8rem 1.2rem', borderColor: 'rgba(239,68,68,0.4)', color: '#f87171' }}
          >
            🗑 Delete the saved account
          </button>
        </div>
        <div style={hint}>
          Both options keep the booking mail working: they fall back to the server&apos;s own settings.
        </div>
      </div>
    </div>
  );
}
