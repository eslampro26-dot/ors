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

// Preview only: a canned answer so the panel can be judged without the model.
const DEMO_REPLY = {
  content: 'The Dolphin Experience & Snorkeling trip in Hurghada is 46 EUR per adult in the Economy tier, from our catalogue. It runs about 7 hours and includes hotel pickup.\n\nThe trip page has the full details and current availability.',
  links: [{ label: 'Dolphin Experience & Snorkeling', href: '/city/hurghada/sea-trips/dolphin-experience-snorkeling-00t0xi' }],
};

export default function AiChatWidget({ enabled = false, demo = false }) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(demo);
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
  const chips = Array.isArray(texts.chips) ? texts.chips : [];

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
  // did before this feature, with no chat button in the DOM at all.
  if (!enabled && !demo) return null;

  const ask = async (text) => {
    if (!text || sending || limitReached) return;
    const next = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setDraft('');
    setNotice('');
    setSending(true);

    if (demo) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      setMessages((prev) => [...prev, { role: 'assistant', ...DEMO_REPLY }]);
      setHandoff(true);
      setSending(false);
      return;
    }

    const call = async () => {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale, messages: next }),
      });
      const data = await response.json().catch(() => ({}));
      return { response, data };
    };

    try {
      let { response, data } = await call();
      // One quiet retry when the assistant is busy or the model hiccups, so a
      // momentary 503 does not become an error bubble in the conversation.
      if (!response.ok && (response.status >= 500 || response.status === 429)) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        ({ response, data } = await call());
      }
      const reply = typeof data.reply === 'string' && data.reply.trim() ? data.reply : texts.error;
      const links = Array.isArray(data.links) ? data.links.slice(0, 2) : [];
      setMessages((prev) => [...prev, { role: 'assistant', content: reply, links }]);
      setHandoff(Boolean(data.handoff));
      if (data.code === 'session_limit') setNotice(texts.limitSession);
    } catch {
      setNotice(texts.error);
      setHandoff(true);
    } finally {
      setSending(false);
    }
  };

  const send = (event) => {
    event.preventDefault();
    ask(draft.trim());
  };

  const bubble = (role) => ({
    alignSelf: role === 'user' ? 'flex-end' : 'flex-start',
    maxWidth: '88%',
    padding: '10px 13px',
    borderRadius: role === 'user' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
    // The panel is dark, so the assistant text is a fixed light tone rather than
    // the page's --text-primary (which is dark on this light theme and made the
    // replies unreadable). #F5F1E6 on #1D1A12 is about 13:1.
    background: role === 'user' ? 'rgba(201,162,39,0.92)' : 'rgba(255,255,255,0.055)',
    color: role === 'user' ? '#12100A' : '#F3EEE2',
    fontSize: '13.5px',
    lineHeight: 1.6,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    border: role === 'user' ? 'none' : '1px solid rgba(212,175,55,0.18)',
  });

  const linkButton = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    marginTop: '8px',
    padding: '7px 11px',
    borderRadius: '999px',
    border: '1px solid rgba(212,175,55,0.45)',
    background: 'rgba(212,175,55,0.10)',
    color: '#E7CE84',
    fontSize: '12px',
    fontWeight: 600,
    textDecoration: 'none',
  };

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
            // the panel is open, and stays small: it never takes half the page.
            bottom: 'calc(178px + var(--orluxus-float-lift, 0px))',
            right: isRtl ? 'auto' : '24px',
            left: isRtl ? '24px' : 'auto',
            width: '352px',
            maxWidth: 'calc(100vw - 28px)',
            maxHeight: 'min(64vh, 520px, calc(100vh - 194px - var(--orluxus-float-lift, 0px)))',
            display: 'flex',
            flexDirection: 'column',
            background: 'linear-gradient(180deg, #14110B 0%, #0C0A06 100%)',
            border: '1px solid rgba(212,175,55,0.28)',
            borderRadius: '16px',
            boxShadow: '0 14px 40px rgba(0,0,0,0.5)',
            overflow: 'hidden',
            zIndex: 100000,
            animation: 'orluxusChatIn 180ms ease-out',
          }}
        >
          <div
            style={{
              padding: '13px 15px 11px',
              borderBottom: '1px solid rgba(212,175,55,0.16)',
              background: 'linear-gradient(180deg, rgba(212,175,55,0.10), rgba(212,175,55,0.02))',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <div
                aria-hidden="true"
                style={{
                  width: '30px', height: '30px', borderRadius: '50%',
                  border: '1px solid rgba(212,175,55,0.45)',
                  background: 'radial-gradient(circle at 30% 30%, rgba(212,175,55,0.35), rgba(212,175,55,0.05))',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: '#E7CE84', fontSize: '12px', fontWeight: 700, flex: '0 0 auto',
                }}
              >
                OR
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: '#F0DFA8', fontSize: '14.5px', fontWeight: 700, letterSpacing: '0.2px' }}>
                  {texts.title}
                </div>
                <div style={{ color: 'rgba(243,238,226,0.62)', fontSize: '11.5px', marginTop: '2px', lineHeight: 1.4 }}>
                  {texts.subtitle}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={texts.close}
                style={{
                  background: 'transparent', border: 'none', color: 'rgba(243,238,226,0.7)',
                  cursor: 'pointer', fontSize: '18px', lineHeight: 1, padding: '2px 4px', flex: '0 0 auto',
                }}
              >
                ×
              </button>
            </div>
            {/* The two lines that answer "can I trust this": who answers, and
                where the answers come from. */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: '6px', marginTop: '9px' }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: '5px',
                fontSize: '10.5px', color: 'rgba(243,238,226,0.72)',
                border: '1px solid rgba(212,175,55,0.22)', borderRadius: '999px', padding: '3px 8px',
              }}>
                <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 3l7 3v5c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-3z" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
                {texts.licensed}
              </span>
              <span style={{
                fontSize: '10.5px', color: 'rgba(243,238,226,0.72)',
                border: '1px solid rgba(212,175,55,0.22)', borderRadius: '999px', padding: '3px 8px',
              }}>
                {texts.catalogue}
              </span>
            </div>
          </div>

          <div
            ref={listRef}
            style={{
              flex: 1,
              minHeight: '150px',
              overflowY: 'auto',
              overflowAnchor: 'none',
              padding: '13px',
              display: 'flex',
              flexDirection: 'column',
              gap: '9px',
            }}
          >
            <div style={bubble('assistant')}>{texts.greeting}</div>

            {/* Shortcuts: they keep the visitor from facing an empty box, and
                each one asks something the catalogue can answer. */}
            {userTurns === 0 && chips.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '2px' }}>
                {chips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => ask(chip)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '999px',
                      border: '1px solid rgba(212,175,55,0.35)',
                      background: 'rgba(212,175,55,0.08)',
                      color: '#E7CE84',
                      fontSize: '11.5px',
                      cursor: 'pointer',
                    }}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            {messages.map((message, index) => (
              <div key={index} style={{ display: 'flex', flexDirection: 'column', alignSelf: message.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%' }}>
                <div style={{ ...bubble(message.role), maxWidth: '100%' }}>
                  {message.role === 'assistant' ? plain(message.content) : message.content}
                </div>
                {Array.isArray(message.links) && message.links.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {message.links.map((link) => (
                      <a key={link.href} href={link.href} style={linkButton}>
                        {link.label}
                        <span aria-hidden="true">→</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div style={{ ...bubble('assistant'), display: 'inline-flex', gap: '4px', padding: '12px 14px' }} aria-label="…">
                {[0, 1, 2].map((dot) => (
                  <span
                    key={dot}
                    style={{
                      width: '5px', height: '5px', borderRadius: '50%',
                      background: 'rgba(231,206,132,0.75)',
                      animation: 'orluxusChatDot 1.1s infinite ease-in-out',
                      animationDelay: `${dot * 0.15}s`,
                    }}
                  />
                ))}
              </div>
            )}
            {notice && (
              <div style={{ ...bubble('assistant'), borderColor: 'rgba(212,175,55,0.4)' }}>{notice}</div>
            )}
          </div>

          {(handoff || limitReached) && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                margin: '0 13px 8px',
                padding: '9px 12px',
                borderRadius: '10px',
                border: '1px solid rgba(37,211,102,0.45)',
                background: 'rgba(37,211,102,0.12)',
                color: '#9FE7B8',
                fontWeight: 600,
                fontSize: '12.5px',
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
              gap: '7px',
              padding: '10px 13px 11px',
              borderTop: '1px solid rgba(212,175,55,0.14)',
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
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(212,175,55,0.25)',
                borderRadius: '10px',
                color: '#F3EEE2',
                padding: '9px 11px',
                fontSize: '13px',
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={sending || limitReached || !draft.trim()}
              style={{
                background: 'rgba(212,175,55,0.92)',
                color: '#12100A',
                border: 'none',
                borderRadius: '10px',
                padding: '0 13px',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: sending || limitReached || !draft.trim() ? 'not-allowed' : 'pointer',
                opacity: sending || limitReached || !draft.trim() ? 0.5 : 1,
              }}
            >
              {texts.send}
            </button>
          </form>
          <div style={{
            padding: '0 13px 10px',
            display: 'flex',
            justifyContent: 'space-between',
            gap: '8px',
            color: 'rgba(243,238,226,0.42)',
            fontSize: '10.5px',
          }}>
            <span>{texts.disclaimer}</span>
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'rgba(231,206,132,0.8)', textDecoration: 'none', whiteSpace: 'nowrap' }}>
              {texts.human}
            </a>
          </div>
        </div>
      )}

      <div
        className="hide-print"
        style={{
          position: 'fixed',
          bottom: 'calc(104px + var(--orluxus-float-lift, 0px))',
          right: isRtl ? 'auto' : '24px',
          left: isRtl ? '24px' : 'auto',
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
            width: '54px',
            height: '54px',
            borderRadius: '50%',
            border: '1px solid rgba(212,175,55,0.45)',
            background: 'linear-gradient(145deg, #D4AF37 0%, #9E7B14 100%)',
            color: '#12100A',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(0,0,0,0.28)',
            cursor: 'pointer',
            transition: 'transform 0.2s ease',
          }}
          onMouseEnter={(event) => { event.currentTarget.style.transform = 'scale(1.06)'; }}
          onMouseLeave={(event) => { event.currentTarget.style.transform = 'scale(1)'; }}
        >
          <svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.6 9.6 0 0 1-3.6-.7L3 21l1.8-4.6A8.4 8.4 0 1 1 21 11.5z" />
            <path d="M8.5 11h.01M12 11h.01M15.5 11h.01" />
          </svg>
        </button>
      </div>
    </>
  );
}
