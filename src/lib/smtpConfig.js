// Outgoing mail configuration — SERVER ONLY.
//
// Where SMTP credentials come from, in priority order:
//   1. the admin's saved configuration (Firestore serverConfig/smtp, active),
//   2. server-only environment variables (SMTP_HOST/PORT/USER/PASS),
//   3. the legacy fields on the settings document.
//
// Nothing here reads or writes the public settings document, and the stored
// password never leaves the server: it is encrypted at rest and the API only
// ever reports whether one is saved.
import crypto from 'crypto';

export const SMTP_COLLECTION = 'serverConfig';
export const SMTP_DOC_ID = 'smtp';

const DEFAULT_HOST = 'smtp.gmail.com';
const DEFAULT_PORT = 465;

function str(value) {
  return value === undefined || value === null ? '' : String(value).trim();
}

function portOf(value, fallback = 0) {
  const n = parseInt(String(value ?? '').trim(), 10);
  return Number.isFinite(n) && n > 0 && n < 65536 ? n : fallback;
}

// Port 465 is implicit TLS; 587/25 start plain and upgrade with STARTTLS.
export function secureForPort(port) {
  return Number(port) === 465;
}

/**
 * The configuration that is actually used to send mail, and where it came from.
 * Pure: pass the stored document (password already decrypted), the env object
 * and the settings document, so the rule can be tested without a database.
 */
export function resolveSmtp({ stored, env = {}, settings = {} } = {}) {
  const s = stored || {};

  const storedUser = str(s.user);
  const storedPass = typeof s.pass === 'string' ? s.pass : '';
  const storedHost = str(s.host);
  const storedPort = portOf(s.port, 0);

  if (s.active === true && storedHost && storedUser && storedPass) {
    const port = storedPort || DEFAULT_PORT;
    return {
      source: 'admin',
      host: storedHost,
      port,
      secure: typeof s.secure === 'boolean' ? s.secure : secureForPort(port),
      user: storedUser,
      pass: storedPass,
      fromName: str(s.fromName) || 'ORLUXUS',
      fromEmail: str(s.fromEmail) || storedUser,
    };
  }

  const envUser = str(env.SMTP_USER);
  const envPass = str(env.SMTP_PASS);
  if (envUser && envPass) {
    const port = portOf(env.SMTP_PORT, storedPort || DEFAULT_PORT);
    return {
      source: 'env',
      host: str(env.SMTP_HOST) || storedHost || DEFAULT_HOST,
      port,
      secure: secureForPort(port),
      user: envUser,
      pass: envPass,
      fromName: str(env.SMTP_FROM_NAME) || 'ORLUXUS Luxury Travel',
      fromEmail: str(env.SMTP_FROM_EMAIL) || envUser,
    };
  }

  const legacyUser = str(settings.smtpUser);
  const legacyPass = str(settings.smtpPass);
  if (legacyUser && legacyPass) {
    const port = portOf(settings.smtpPort, storedPort || DEFAULT_PORT);
    return {
      source: 'settings',
      host: str(settings.smtpHost) || storedHost || DEFAULT_HOST,
      port,
      secure: secureForPort(port),
      user: legacyUser,
      pass: legacyPass,
      fromName: 'ORLUXUS Luxury Travel',
      fromEmail: legacyUser,
    };
  }

  return null;
}

// ── Encryption at rest ──────────────────────────────────────────────────────
// The SMTP password is stored encrypted with AES-256-GCM. The key is derived
// from a server-only secret, so a Firestore read alone does not reveal it.

function encryptionKey() {
  const secret = process.env.SMTP_CONFIG_KEY || process.env.API_SECRET_TOKEN || '';
  if (!secret) return null;
  return crypto.createHash('sha256').update(`orluxus-smtp-config:${secret}`).digest();
}

export function encryptSecret(plain) {
  const key = encryptionKey();
  if (!key) throw new Error('No server secret available to encrypt the SMTP password');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return {
    v: 1,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ct: ct.toString('base64'),
  };
}

export function decryptSecret(blob) {
  if (!blob || typeof blob !== 'object') return '';
  const key = encryptionKey();
  if (!key) return '';
  try {
    const iv = Buffer.from(String(blob.iv || ''), 'base64');
    const tag = Buffer.from(String(blob.tag || ''), 'base64');
    const ct = Buffer.from(String(blob.ct || ''), 'base64');
    if (!iv.length || !tag.length) return '';
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
  } catch {
    // A key change makes old ciphertext unreadable: treat it as "no password
    // saved" so the panel asks for it again instead of failing every send.
    return '';
  }
}

// ── Firestore access (server only) ──────────────────────────────────────────

export async function loadStoredSmtp(db) {
  if (!db) return null;
  try {
    const snap = await db.collection(SMTP_COLLECTION).doc(SMTP_DOC_ID).get();
    if (!snap || !snap.exists) return null;
    const data = snap.data() || {};
    return {
      ...data,
      pass: decryptSecret(data.pass),
      hasPassword: Boolean(data.pass),
    };
  } catch (e) {
    console.warn('[smtpConfig] serverConfig/smtp unreadable:', e?.message);
    return null;
  }
}

// ── Display helpers ─────────────────────────────────────────────────────────

export function maskEmail(value) {
  const v = str(value);
  const at = v.indexOf('@');
  if (at <= 0) return v ? `${v.slice(0, 2)}***` : '';
  const name = v.slice(0, at);
  const domain = v.slice(at);
  const shown = name.length <= 2 ? name.slice(0, 1) : name.slice(0, 3);
  return `${shown}***${domain}`;
}

/** Shape sent to the admin panel: never includes the password. */
export function publicSmtpView(stored, effective) {
  const s = stored || null;
  return {
    saved: s
      ? {
          host: str(s.host),
          port: portOf(s.port, DEFAULT_PORT),
          secure: typeof s.secure === 'boolean' ? s.secure : secureForPort(portOf(s.port, DEFAULT_PORT)),
          user: str(s.user),
          fromName: str(s.fromName),
          fromEmail: str(s.fromEmail) || str(s.user),
          active: s.active === true,
          hasPassword: Boolean(s.hasPassword || s.pass),
          updatedAt: str(s.updatedAt),
          updatedBy: str(s.updatedBy),
        }
      : null,
    effective: effective
      ? {
          source: effective.source,
          host: effective.host,
          port: effective.port,
          secure: effective.secure,
          user: effective.source === 'admin' ? effective.user : maskEmail(effective.user),
          fromName: effective.fromName,
          fromEmail: effective.source === 'admin' ? effective.fromEmail : maskEmail(effective.fromEmail),
        }
      : null,
  };
}
