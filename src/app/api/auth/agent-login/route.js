import { NextResponse } from 'next/server';
import { getAgentByUsername, updateAgent } from '@/lib/db.admin';
import { generateAgentToken, buildAgentCookieHeader } from '@/lib/auth';
import { checkRateLimit, peekRateLimit, clearRateLimit, getClientIp } from '@/lib/rate-limiter';
import { isAgentActive, lockoutMessage } from '@/lib/agentAuth';

/**
 * POST /api/auth/agent-login
 * Server-side agent login with Firebase + fallback to default agents.
 *
 * The lockout counts failed attempts only. A correct sign-in is never blocked
 * by the limit, and it clears the failures behind it, so setting several
 * agents up from one office network no longer burns everybody's budget.
 */

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

function blockedResponse(retryAfter) {
  return NextResponse.json(
    { error: lockoutMessage(retryAfter) },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } }
  );
}

export async function POST(request) {
  try {
    const ip = getClientIp(request);

    const lock = await peekRateLimit(ip, 'agent_login', MAX_ATTEMPTS, WINDOW_MS);
    if (lock.blocked) return blockedResponse(lock.retryAfter);

    const { username, password } = await request.json();

    if (!username || !password) {
      return NextResponse.json({ error: 'الرجاء تعبئة كافة الحقول.' }, { status: 400 });
    }

    const cleanUsername = String(username).trim().toLowerCase();

    // One failure, one count. Nothing else touches the limiter.
    const recordFailure = async () => {
      await checkRateLimit(ip, 'agent_login', MAX_ATTEMPTS, WINDOW_MS);
    };

    // 1) Look up agent in Firebase
    let agent = null;
    try {
      agent = await getAgentByUsername(cleanUsername);
    } catch (e) {
      console.error('Firebase agent lookup failed:', e);
    }

    if (!agent) {
      await recordFailure();
      return NextResponse.json({ error: 'بيانات الدخول غير صحيحة.' }, { status: 401 });
    }

    // 2) Password verification — bcrypt hash OR plaintext fallback for records
    // created before hashing was enforced at the source.
    const bcrypt = require('bcryptjs');
    const stored = agent.password === undefined || agent.password === null ? '' : String(agent.password);
    const isHash = stored.startsWith('$2a$') || stored.startsWith('$2b$') || stored.startsWith('$2y$');
    let passwordMatch = false;

    if (isHash) {
      passwordMatch = await bcrypt.compare(String(password), stored);
    } else if (stored) {
      passwordMatch = String(password) === stored;
      // Auto-upgrade to bcrypt hash for next login
      if (passwordMatch) {
        try {
          const salt = await bcrypt.genSalt(10);
          const hashed = await bcrypt.hash(String(password), salt);
          await updateAgent(agent.id, { password: hashed, passwordSetAt: new Date().toISOString() });
        } catch (e) {
          console.error('Auto-hash upgrade failed:', e);
        }
      }
    }

    if (!passwordMatch) {
      await recordFailure();
      return NextResponse.json({ error: 'بيانات الدخول غير صحيحة.' }, { status: 401 });
    }

    // 'Active' is what the old admin toggle wrote; it must not lock anyone out.
    if (!isAgentActive(agent.status)) {
      return NextResponse.json({ error: 'هذا الحساب موقوف. تواصل مع الإدارة.' }, { status: 403 });
    }

    // Fail closed with a clean 401 if session signing is not configured
    if (!process.env.API_SECRET_TOKEN) {
      return NextResponse.json(
        { error: 'Authentication is not configured.' },
        { status: 401 }
      );
    }

    // Remember the sign-in so the admin can see the password has been used.
    try {
      await updateAgent(agent.id, { lastLoginAt: new Date().toISOString() });
    } catch (e) {
      console.error('Could not record the sign-in time:', e);
    }

    await clearRateLimit(ip, 'agent_login', WINDOW_MS);

    // 4) Generate signed session token (embed username to prevent wrong account fallback)
    const token = generateAgentToken(agent.id, agent.username || cleanUsername);
    const response = NextResponse.json({
      success: true,
      agent: { id: agent.id, name: agent.name, tier: agent.tier },
    });
    response.headers.set('Set-Cookie', buildAgentCookieHeader(token));
    return response;

  } catch (e) {
    console.error('Agent login error:', e);
    return NextResponse.json({ error: 'حدث خطأ أثناء تسجيل الدخول.' }, { status: 500 });
  }
}
