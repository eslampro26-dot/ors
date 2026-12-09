import crypto from 'crypto';

const SECRET = process.env.XPAY_WEBHOOK_SECRET || '';
const REPLAY_WINDOW_SEC = 300;

/**
 * Verify the XPay-Signature header per XPay docs:
 *   XPay-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, `${t}.${rawBody}`)>
 * Returns { ok, reason }.
 */
export function verifyXPaySignature(rawBody, headerValue, nowSec = Math.floor(Date.now() / 1000)) {
  if (!SECRET) return { ok: false, reason: 'signature_secret_missing' };
  if (!headerValue || typeof headerValue !== 'string') return { ok: false, reason: 'signature_missing' };

  const parts = {};
  for (const kv of headerValue.split(',')) {
    const idx = kv.indexOf('=');
    if (idx > 0) parts[kv.slice(0, idx).trim()] = kv.slice(idx + 1).trim();
  }
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isFinite(t) || !v1) return { ok: false, reason: 'signature_malformed' };
  if (Math.abs(nowSec - t) > REPLAY_WINDOW_SEC) return { ok: false, reason: 'signature_expired' };

  const expected = crypto
    .createHmac('sha256', SECRET)
    .update(`${t}.${rawBody}`)
    .digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(v1).toLowerCase(), 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'signature_mismatch' };
  }
  return { ok: true };
}
