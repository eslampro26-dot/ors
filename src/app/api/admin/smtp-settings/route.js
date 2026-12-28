import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { isAdminRequest } from '@/lib/auth';
import { getAdminDb } from '@/lib/firebaseAdmin';
import {
  SMTP_COLLECTION,
  SMTP_DOC_ID,
  encryptSecret,
  loadStoredSmtp,
  publicSmtpView,
  resolveSmtp,
  secureForPort,
} from '@/lib/smtpConfig';
import { getSettings } from '@/lib/db.admin';

export const dynamic = 'force-dynamic';

// Admin-only screen behind Settings → Email (SMTP).
// The password is never returned; saving is refused unless the server can
// actually connect with the values, so a typo cannot stop booking mail.

function currentEnv() {
  return {
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    SMTP_FROM_NAME: process.env.SMTP_FROM_NAME,
    SMTP_FROM_EMAIL: process.env.SMTP_FROM_EMAIL,
  };
}

async function currentState() {
  const db = getAdminDb();
  const stored = await loadStoredSmtp(db);
  const settings = await getSettings().catch(() => ({}));
  const effective = resolveSmtp({ stored, env: currentEnv(), settings });
  return { db, stored, effective };
}

function transporterFor(cfg) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    tls: { rejectUnauthorized: false },
    connectionTimeout: 12000,
    greetingTimeout: 12000,
    socketTimeout: 15000,
  });
}

async function verify(cfg) {
  try {
    const t = transporterFor(cfg);
    await t.verify();
    return { ok: true };
  } catch (e) {
    const message = String(e?.message || 'Connection failed');
    let hint = '';
    if (/Invalid login|Username and Password not accepted|535/i.test(message)) {
      hint = 'The server refused the username or password. For Gmail use a 16-character App Password, not the account password.';
    } else if (/ETIMEDOUT|ECONNECTION|ENOTFOUND|EAI_AGAIN/i.test(message)) {
      hint = 'The server could not be reached. Check the host and the port.';
    } else if (/wrong version number|SSL|TLS/i.test(message)) {
      hint = 'This port expects a different encryption. 465 uses SSL; 587 uses STARTTLS.';
    }
    return { ok: false, error: message, hint };
  }
}

export async function GET(request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const { stored, effective } = await currentState();
    return NextResponse.json(
      {
        success: true,
        ...publicSmtpView(stored, effective),
        envConfigured: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    console.error('[api/admin/smtp-settings] GET failed:', e?.message);
    return NextResponse.json({ success: false, error: 'Could not read the mail settings' }, { status: 500 });
  }
}

export async function POST(request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
  }

  const action = String(body?.action || 'save');

  try {
    const { db, stored, effective } = await currentState();

    if (action === 'test' || action === 'save') {
      const host = String(body.host || '').trim();
      const port = parseInt(String(body.port || '').trim(), 10);
      const user = String(body.user || '').trim();
      const typedPass = typeof body.pass === 'string' ? body.pass : '';
      const pass = typedPass || stored?.pass || '';
      const fromName = String(body.fromName || '').trim() || 'ORLUXUS';
      const fromEmail = String(body.fromEmail || '').trim() || user;

      if (!host || !user) {
        return NextResponse.json({ success: false, error: 'Host and username are required' }, { status: 400 });
      }
      if (!Number.isFinite(port) || port <= 0 || port > 65535) {
        return NextResponse.json({ success: false, error: 'Port must be a number between 1 and 65535' }, { status: 400 });
      }
      if (!pass) {
        return NextResponse.json({ success: false, error: 'The password is required the first time' }, { status: 400 });
      }

      const candidate = {
        host,
        port,
        secure: secureForPort(port),
        user,
        pass,
        fromName,
        fromEmail,
      };

      const check = await verify(candidate);
      if (!check.ok) {
        return NextResponse.json(
          { success: false, stage: 'verify', error: check.error, hint: check.hint },
          { status: 400 }
        );
      }

      if (action === 'test') {
        return NextResponse.json({ success: true, verified: true });
      }

      if (!db) {
        return NextResponse.json({ success: false, error: 'Database is not configured' }, { status: 500 });
      }

      const payload = {
        host,
        port,
        secure: candidate.secure,
        user,
        fromName,
        fromEmail,
        active: true,
        updatedAt: new Date().toISOString(),
        updatedBy: 'admin',
      };
      // Keep the existing encrypted password when the field was left blank.
      if (typedPass) payload.pass = encryptSecret(typedPass);

      await db.collection(SMTP_COLLECTION).doc(SMTP_DOC_ID).set(payload, { merge: true });

      const fresh = await loadStoredSmtp(db);
      const nextEffective = resolveSmtp({ stored: fresh, env: currentEnv(), settings: {} });
      return NextResponse.json({ success: true, verified: true, ...publicSmtpView(fresh, nextEffective) });
    }

    if (action === 'deactivate') {
      if (!db) {
        return NextResponse.json({ success: false, error: 'Database is not configured' }, { status: 500 });
      }
      if (stored) {
        await db.collection(SMTP_COLLECTION).doc(SMTP_DOC_ID).set(
          { active: false, updatedAt: new Date().toISOString(), updatedBy: 'admin' },
          { merge: true }
        );
      }
      const fresh = await loadStoredSmtp(db);
      const settings = await getSettings().catch(() => ({}));
      const nextEffective = resolveSmtp({ stored: fresh, env: currentEnv(), settings });
      return NextResponse.json({ success: true, ...publicSmtpView(fresh, nextEffective) });
    }

    if (action === 'forget') {
      if (!db) {
        return NextResponse.json({ success: false, error: 'Database is not configured' }, { status: 500 });
      }
      await db.collection(SMTP_COLLECTION).doc(SMTP_DOC_ID).delete();
      const settings = await getSettings().catch(() => ({}));
      const nextEffective = resolveSmtp({ stored: null, env: currentEnv(), settings });
      return NextResponse.json({ success: true, ...publicSmtpView(null, nextEffective) });
    }

    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  } catch (e) {
    console.error('[api/admin/smtp-settings] POST failed:', e?.message);
    return NextResponse.json({ success: false, error: e?.message || 'Request failed' }, { status: 500 });
  }
}
