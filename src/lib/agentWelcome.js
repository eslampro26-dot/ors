// The welcome a new partner (agent) gets, and the one-time link that lets them
// set their own password.
//
// A partner IS an agent: the account they sign in with is the one at /agent/login,
// so the mail carries the same three things the admin would otherwise read out
// over the phone: the partner code, the username, and a one-time link to set a
// password. The password itself never appears in a mail.
//
// The link is a random token. Only its SHA-256 hash is stored on the agent, with
// an expiry, so the database can be read without anyone gaining access to an
// account. A token works once: setting the password clears the hash.

import crypto from 'node:crypto';

export const WELCOME_TOKEN_TTL_HOURS = 72;

/** The code the partner quotes to us: their promo code, else their AG id. */
export function partnerCode(agent = {}) {
  const codes = Array.isArray(agent.promoCodes) ? agent.promoCodes : [];
  const first = codes.map((c) => String(c || '').trim()).find(Boolean);
  if (first) return first;
  const id = String(agent.id || '').trim();
  return id ? `AG-${id}` : '';
}

export function hashWelcomeToken(token) {
  return crypto.createHash('sha256').update(String(token || ''), 'utf8').digest('hex');
}

/**
 * A fresh token. The plaintext goes in the mail and is never stored; the hash is
 * what the agent record keeps.
 */
export function issueWelcomeToken({ now = new Date(), ttlHours = WELCOME_TOKEN_TTL_HOURS } = {}) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000).toISOString();
  return { token, hash: hashWelcomeToken(token), expiresAt, ttlHours };
}

export function setPasswordUrl(siteUrl, token) {
  const base = String(siteUrl || 'https://www.orluxus.com').replace(/\/+$/, '');
  return `${base}/agent/set-password?token=${encodeURIComponent(String(token || ''))}`;
}

/**
 * Whether a token may be used right now.
 *
 * Fails closed on every count: no stored hash, a different token, a used token,
 * an expired token. The caller reports a single plain message either way so a
 * stranger cannot learn which of those it was.
 */
export function checkWelcomeToken(agent, { token, now = new Date() } = {}) {
  const stored = String(agent?.welcomeTokenHash || '');
  if (!stored) return { ok: false, reason: 'no-token' };
  if (agent?.welcomeTokenUsedAt) return { ok: false, reason: 'used' };
  const given = hashWelcomeToken(token);
  const a = Buffer.from(stored, 'utf8');
  const b = Buffer.from(given, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, reason: 'mismatch' };
  const expiresAt = String(agent?.welcomeTokenExpiresAt || '');
  if (!expiresAt) return { ok: false, reason: 'expired' };
  if (new Date(expiresAt).getTime() <= new Date(now).getTime()) return { ok: false, reason: 'expired' };
  return { ok: true };
}

/** The fields a fresh token writes onto the agent, replacing any old link. */
export function welcomeTokenFields({ hash, expiresAt }, now = new Date()) {
  return {
    welcomeTokenHash: hash,
    welcomeTokenExpiresAt: expiresAt,
    welcomeTokenIssuedAt: now.toISOString(),
    welcomeTokenUsedAt: null,
  };
}

/** The fields that burn the link after the password is set. */
export function consumedTokenFields(now = new Date()) {
  return {
    welcomeTokenHash: null,
    welcomeTokenExpiresAt: null,
    welcomeTokenUsedAt: now.toISOString(),
  };
}

const escapeHtml = (value) =>
  String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const AGENT_WELCOME_FROM_NAME = 'ORLUXUS Team';

export function agentWelcomeSubject(agent = {}) {
  const name = String(agent.name || agent.username || '').trim().split(/\s+/)[0];
  return name ? `Welcome to ORLUXUS, ${name}` : 'Welcome to ORLUXUS';
}

/**
 * The welcome mail: partner code, username, and the one-time set-password link,
 * in Arabic and English in one message. No password anywhere in it.
 */
export function buildAgentWelcome({
  agent = {},
  companyEmail = 'info@orluxus.com',
  siteUrl = 'https://www.orluxus.com',
  setPasswordLink = '',
  expiresHours = WELCOME_TOKEN_TTL_HOURS,
} = {}) {
  const nameEn = String(agent.name || agent.username || '').trim();
  const nameAr = String(agent.nameAr || agent.name || agent.username || '').trim();
  const username = String(agent.username || '').trim();
  const code = partnerCode(agent);
  const email = String(companyEmail || 'info@orluxus.com').trim();
  const site = String(siteUrl || 'https://www.orluxus.com').trim();
  const loginUrl = `${site.replace(/\/+$/, '')}/agent/login`;
  const hours = Number(expiresHours) || WELCOME_TOKEN_TTL_HOURS;

  const credentials = `
      <table style="width:100%;border-collapse:collapse;margin:0 0 16px;font-size:14px">
        <tr><td style="padding:6px 0;color:#8b949e">Partner code</td><td style="padding:6px 0;font-weight:bold;color:#f0f6fc">${escapeHtml(code)}</td></tr>
        <tr><td style="padding:6px 0;color:#8b949e">Username</td><td style="padding:6px 0;font-weight:bold;color:#f0f6fc">${escapeHtml(username)}</td></tr>
      </table>
      <p style="margin:0 0 10px">
        <a href="${escapeHtml(setPasswordLink)}" style="display:inline-block;background:#d4af37;color:#0d1117;font-weight:bold;padding:12px 20px;border-radius:8px;text-decoration:none">
          Set your password
        </a>
      </p>
      <p style="margin:0 0 6px;color:#8b949e;font-size:12px">This link works once and expires in ${hours} hours.</p>
      <p style="margin:0 0 18px;color:#8b949e;font-size:12px">After setting a password, sign in at <a href="${escapeHtml(loginUrl)}" style="color:#d4af37">${escapeHtml(loginUrl.replace(/^https?:\/\//, ''))}</a></p>`;

  const credentialsAr = `
      <table dir="rtl" style="width:100%;border-collapse:collapse;margin:0 0 16px;font-size:14px;text-align:right">
        <tr><td style="padding:6px 0;color:#8b949e">كود الشريك</td><td style="padding:6px 0;font-weight:bold;color:#f0f6fc">${escapeHtml(code)}</td></tr>
        <tr><td style="padding:6px 0;color:#8b949e">اسم المستخدم</td><td style="padding:6px 0;font-weight:bold;color:#f0f6fc">${escapeHtml(username)}</td></tr>
      </table>
      <p dir="rtl" style="margin:0 0 10px;text-align:right">
        <a href="${escapeHtml(setPasswordLink)}" style="display:inline-block;background:#d4af37;color:#0d1117;font-weight:bold;padding:12px 20px;border-radius:8px;text-decoration:none">
          تعيين كلمة المرور
        </a>
      </p>
      <p dir="rtl" style="margin:0 0 6px;color:#8b949e;font-size:12px;text-align:right">الرابط يعمل مرة واحدة وتنتهي صلاحيته بعد ${hours} ساعة.</p>
      <p dir="rtl" style="margin:0 0 18px;color:#8b949e;font-size:12px;text-align:right">بعد تعيين كلمة المرور، سجّل الدخول من <a href="${escapeHtml(loginUrl)}" style="color:#d4af37">${escapeHtml(loginUrl.replace(/^https?:\/\//, ''))}</a></p>`;

  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#0d1117;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#e6edf3">
  <div style="max-width:600px;margin:0 auto;background:#161b22;border:1px solid #30363d;border-radius:12px;overflow:hidden">
    <div style="padding:22px 24px;border-bottom:2px solid #d4af37">
      <div style="color:#d4af37;font-size:20px;letter-spacing:2px;font-weight:bold">ORLUXUS</div>
    </div>
    <div style="padding:24px">
      <p style="margin:0 0 14px;font-size:16px;color:#f0f6fc">Dear ${escapeHtml(nameEn)},</p>
      <p style="margin:0 0 12px;line-height:1.6">
        Your ORLUXUS partner account is ready. Your code and username are below, and the button sets your own password.
      </p>
      ${credentials}
      <hr style="border:0;border-top:1px solid #21262d;margin:20px 0" />
      <div dir="rtl" style="text-align:right;line-height:1.8">
        <p style="margin:0 0 12px;font-size:16px;color:#f0f6fc">عزيزنا ${escapeHtml(nameAr)}،</p>
        <p style="margin:0 0 12px">حساب الشريك الخاص بكم على ORLUXUS جاهز. الكود واسم المستخدم بالأسفل، والزر لتعيين كلمة المرور بنفسكم.</p>
      </div>
      ${credentialsAr}
    </div>
    <div style="padding:16px 24px;border-top:1px solid #21262d;color:#8b949e;font-size:12px">
      ORLUXUS Marketing and Branding Tourism LLC<br />
      <a href="mailto:${escapeHtml(email)}" style="color:#d4af37">${escapeHtml(email)}</a>
    </div>
  </div>
</body>
</html>`;

  return {
    subject: agentWelcomeSubject(agent),
    html,
    to: String(agent.email || '').trim(),
    fromName: AGENT_WELCOME_FROM_NAME,
    code,
    username,
  };
}
