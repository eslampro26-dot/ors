'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

// Where the one-time link in the welcome mail lands: the partner sets their own
// password, then signs in at the normal agent login with it.

function SetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { type: 'ok'|'err', text }
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) setMessage({ type: 'err', text: 'This link has no token. Ask for a new welcome mail.' });
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (password.length < 8) {
      setMessage({ type: 'err', text: 'Choose a password of at least 8 characters.' });
      return;
    }
    if (password !== confirm) {
      setMessage({ type: 'err', text: 'The two passwords do not match.' });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/agent-set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setDone(true);
        setMessage({ type: 'ok', text: 'Your password is set. You can sign in now.' });
      } else {
        setMessage({ type: 'err', text: data.error || 'Could not set the password.' });
      }
    } catch {
      setMessage({ type: 'err', text: 'Connection failed. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '0.75rem 0.9rem',
    borderRadius: '0.6rem',
    border: '1px solid var(--border-subtle)',
    background: 'var(--surface-2, #fff)',
    color: 'inherit',
    fontSize: '0.95rem',
  };

  return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem' }}>
      <div style={{ width: '100%', maxWidth: '430px', background: 'var(--surface-1, #fff)', border: '1px solid var(--border-subtle)', borderRadius: '1rem', padding: '1.6rem' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 800, margin: '0 0 0.3rem' }}>Set your password</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: 0, fontSize: '0.9rem' }}>تعيين كلمة المرور الخاصة بحساب الشريك</p>

        {message ? (
          <div
            role="status"
            style={{
              margin: '0.8rem 0',
              padding: '0.7rem 0.9rem',
              borderRadius: '0.6rem',
              fontSize: '0.88rem',
              background: message.type === 'ok' ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
              color: message.type === 'ok' ? '#15803d' : '#b91c1c',
            }}
          >
            {message.text}
          </div>
        ) : null}

        {done ? (
          <Link
            href="/agent/login"
            style={{ display: 'inline-block', marginTop: '0.6rem', background: '#0f766e', color: '#fff', padding: '0.75rem 1.2rem', borderRadius: '0.6rem', fontWeight: 700, textDecoration: 'none' }}
          >
            Go to sign in
          </Link>
        ) : (
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', marginTop: '0.8rem' }}>
            <label style={{ fontSize: '0.85rem' }}>
              New password
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ ...inputStyle, marginTop: '0.3rem' }}
                disabled={!token || busy}
              />
            </label>
            <label style={{ fontSize: '0.85rem' }}>
              Repeat the password
              <input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                style={{ ...inputStyle, marginTop: '0.3rem' }}
                disabled={!token || busy}
              />
            </label>
            <button
              type="submit"
              disabled={!token || busy}
              style={{ marginTop: '0.3rem', background: '#0f766e', color: '#fff', padding: '0.8rem 1.2rem', borderRadius: '0.6rem', fontWeight: 800, border: 'none', cursor: busy ? 'wait' : 'pointer', opacity: !token || busy ? 0.6 : 1 }}
            >
              {busy ? 'Saving...' : 'Set the password'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function AgentSetPasswordPage() {
  return <SetPasswordForm />;
}
