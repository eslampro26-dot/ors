'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { useSettings } from '@/hooks/useSettings';
import { chatTexts } from '@/lib/chatTexts';

const DEFAULT_WHATSAPP = '201038820019';

// The model sometimes wraps words in ** or starts lines with "* ". The panel
// shows plain text, so strip that rather than printing asterisks at a visitor.
const plain = (text) => String(text)
  .replace(/\*\*(.+?)\*\*/g, '$1')
  .replace(/^\s*[*\-]\s+/gm, '• ');
const MAX_USER_MESSAGES = 12;

export default function AiChatWidget({ enabled = false }) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [handoff, setHandoff] = useState(false);
  const [notice, setNotice] = useState('');
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const { locale } = useLanguage();
  const { settings } = useSettings();
  const pathname = usePathname();

  const texts = chatTexts(locale);
  const isRtl = locale === 'ar';
  const whatsappNum = String(settings?.whatsapp || DEFAULT_WHATSAPP).replace(/[^0-9]/g, '');
  const whatsappUrl = `https://wa.me/${whatsappNum}`;
  const userTurns = messages.filter((m) => m.role === 'user').length;
  const limitReached = userTurns >= MAX_USER_MESSAGES;

  useEffect(() => {
    setMounted(true);
  }, []);

  // The app-install card is fixed at the bottom of the screen (zIndex 45). While
  // it is shown, lift both floating buttons above it so they never cover its
  // close button, and drop back when it is dismissed.
  useEffect(() => {
    if (!mounted) return undefined;
    const measure = () => {
      const banner = document.querySelector('aside[aria-label]');
      const rect = banner ? banner.getBoundingClientRect() : null;
      const shown = rect && rect.height > 40 && rect.bottom > window.innerHeight - 320;
      document.documentElement.style.setProperty(
        '--orluxus-float-lift',
        shown ? `${Math.round(rect.height + 16)}px` : '0px'
      );
    };
    measure();
    const interval = setInterval(measure, 1200);
    window.addEventListener('resize', measure);
    return () => {
      clearInterval(interval);
      window.removeEventListener('resize', measure);
      document.documentElement.style.setProperty('--orluxus-float-lift', '0px');
    };
  }, [mounted]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  // Keep the newest bubble in view: the reply arrives after the first paint, so
  // scroll on the next frame and once more after the text has reflowed.
  useEffect(() => {
    const toEnd = () => {
      const el = listRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    };
    toEnd();
    const frame = requestAnimationFrame(toEnd);
    const timer = setTimeout(toEnd, 250);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [messages, sending, notice]);

  // The admin panel and the agent dashboard never show visitor widgets.
  if (pathname && (pathname.startsWith('/orluxus-management') || pathname.startsWith('/agent'))) {
    return null;
  }

  if (!mounted) return null;

  // No key, no widget: with GEMINI_API_KEY absent the site renders exactly as it
  // did before this feature, with no chat button in the DOM at all. The layout
  // reads the variable on the server and passes it down, so the button appears
  // by itself the moment the variable exists, with no code change.
  if (!enabled) return null;

  const send = async (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending || limitReached) return;

    const next = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setDraft('');
    setNotice('');
    setSending(true);

    const ask = async () => {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale, messages: next }),
      });
      const data = await response.json().catch(() => ({}));
      return { response, data };
    };

    try {
      let { response, data } = await ask();
      // One quiet retry when the assistant is busy or the model hiccups, so a
      // momentary 503 does not become an error bubble in the conversation.
      if (!response.ok && (response.status >= 500 || response.status === 429)) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        ({ response, data } = await ask());
      }
      const reply = typeof data.reply === 'string' && data.reply.trim() ? data.reply : texts.error;
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
      setHandoff(Boolean(data.handoff));
      if (data.code === 'session_limit') setNotice(texts.limitSession);
    } catch {
      setNotice(texts.error);
      setHandoff(true);
    } finally {
      setSending(false);
    }
  };

  const bubble = (role) => ({
    alignSelf: role === 'user' ? 'flex-end' : 'flex-start',
    maxWidth: '86%',
    padding: '10px 13px',
    borderRadius: role === 'user' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
    // The panel is dark, so the assistant text is a fixed light tone rather than
    // the page's --text-primary (which is dark on this light theme and made the
    // replies unreadable). #F5F1E6 on #1D1A12 is about 13:1.
    background: role === 'user' ? 'var(--gold-500, #C59B27)' : 'rgba(255,255,255,0.10)',
    color: role === 'user' ? '#12100A' : '#F5F1E6',
    fontSize: '14px',
    lineHeight: 1.55,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    border: role === 'user' ? 'none' : '1px solid rgba(212,175,55,0.25)',
  });

  return (
    <>
      {open && (
        <div
          className="hide-print"
          role="dialog"
          aria-label={texts.title}
          dir={isRtl ? 'rtl' : 'ltr'}
          style={{
            position: 'fixed',
            // Sits above the two floating buttons so neither is covered while
            // the panel is open.
            bottom: 'calc(178px + var(--orluxus-float-lift, 0px))',
            right: isRtl ? 'auto' : '30px',
            left: isRtl ? '30px' : 'auto',
            width: '380px',
            maxWidth: 'calc(100vw - 32px)',
            // Never taller than the space above the floating buttons, so the
            // header and the newest reply both stay on screen.
            maxHeight: 'min(70vh, 560px, calc(100vh - 194px - var(--orluxus-float-lift, 0px)))',
            display: 'flex',
            flexDirection: 'column',
            background: 'linear-gradient(180deg, #14110B 0%, #0D0B07 100%)',
            border: '1px solid rgba(212,175,55,0.35)',
            borderRadius: '18px',
            boxShadow: '0 18px 50px rgba(0,0,0,0.55), 0 0 25px rgba(201,162,39,0.12)',
            overflow: 'hidden',
            zIndex: 100000,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '14px 16px',
              borderBottom: '1px solid rgba(212,175,55,0.25)',
              background: 'rgba(212,175,55,0.08)',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: 'var(--gold-300, #DFC26E)', fontSize: '15px', fontWeight: 700 }}>{texts.title}</div>
              <div style={{ color: 'rgba(245,241,230,0.62)', fontSize: '12px', marginTop: '2px' }}>{texts.subtitle}</div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={texts.close}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'rgba(245,241,230,0.75)',
                cursor: 'pointer',
                fontSize: '20px',
                lineHeight: 1,
                padding: '4px 6px',
              }}
            >
              ×
            </button>
          </div>

          <div
            ref={listRef}
            style={{
              flex: 1,
              minHeight: '180px',
              overflowY: 'auto',
              overflowAnchor: 'none',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={bubble('assistant')}>{texts.greeting}</div>
            {messages.map((message, index) => (
              <div key={index} style={bubble(message.role)}>{message.role === 'assistant' ? plain(message.content) : message.content}</div>
            ))}
            {sending && (
              <div style={{ ...bubble('assistant'), opacity: 0.7 }}>…</div>
            )}
            {notice && (
              <div style={{ ...bubble('assistant'), borderColor: 'rgba(212,175,55,0.5)' }}>{notice}</div>
            )}
          </div>

          {(handoff || limitReached) && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                margin: '0 14px 10px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: '#25D366',
                color: '#0B1F12',
                fontWeight: 700,
                fontSize: '13px',
                textAlign: 'center',
                textDecoration: 'none',
              }}
            >
              {texts.handoff}
            </a>
          )}

          <form
            onSubmit={send}
            style={{
              display: 'flex',
              gap: '8px',
              padding: '12px 14px 14px',
              borderTop: '1px solid rgba(212,175,55,0.2)',
            }}
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={limitReached ? texts.limitSession : texts.placeholder}
              aria-label={texts.placeholder}
              disabled={sending || limitReached}
              maxLength={600}
              style={{
                flex: 1,
                minWidth: 0,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(212,175,55,0.3)',
                borderRadius: '10px',
                color: '#F5F1E6',
                padding: '10px 12px',
                fontSize: '14px',
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={sending || limitReached || !draft.trim()}
              style={{
                background: 'var(--gold-500, #C59B27)',
                color: '#12100A',
                border: 'none',
                borderRadius: '10px',
                padding: '0 14px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: sending || limitReached || !draft.trim() ? 'not-allowed' : 'pointer',
                opacity: sending || limitReached || !draft.trim() ? 0.55 : 1,
              }}
            >
              {texts.send}
            </button>
          </form>
          <div style={{ padding: '0 14px 12px', color: 'rgba(245,241,230,0.45)', fontSize: '11px' }}>
            {texts.disclaimer}
          </div>
        </div>
      )}

      <div
        className="hide-print"
        style={{
          position: 'fixed',
          bottom: 'calc(104px + var(--orluxus-float-lift, 0px))',
          right: '30px',
          zIndex: 99999,
        }}
      >
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label={texts.title}
          aria-expanded={open}
          title={texts.title}
          style={{
            width: '62px',
            height: '62px',
            borderRadius: '50%',
            border: '1px solid rgba(212,175,55,0.5)',
            background: 'linear-gradient(145deg, #D4AF37 0%, #9E7B14 100%)',
            color: '#12100A',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 10px rgba(0,0,0,0.3), 0 0 20px rgba(212,175,55,0.35)',
            cursor: 'pointer',
            transition: 'transform 0.25s ease',
          }}
          onMouseEnter={(event) => { event.currentTarget.style.transform = 'scale(1.1)'; }}
          onMouseLeave={(event) => { event.currentTarget.style.transform = 'scale(1)'; }}
        >
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.6 9.6 0 0 1-3.6-.7L3 21l1.8-4.6A8.4 8.4 0 1 1 21 11.5z" />
            <path d="M12 7.5v1.2M12 11.2v.3" />
          </svg>
        </button>
      </div>
    </>
  );
}
