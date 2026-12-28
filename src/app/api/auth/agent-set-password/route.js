import { NextResponse } from 'next/server';
import { getAgents, updateAgent } from '@/lib/db.admin';
import { checkWelcomeToken, consumedTokenFields, hashWelcomeToken } from '@/lib/agentWelcome';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';

export const dynamic = 'force-dynamic';

// Setting a partner's own password from the one-time link in the welcome mail.
//
// The token is looked up by its hash, so the database never holds a usable link.
// It works once (the hash is cleared as the password is written), and it expires
// on its own. The password is hashed with bcrypt here, exactly as the agent login
// expects, so the account signs in at /agent/login with no second mechanism.

const MIN_LENGTH = 8;

function bad(message, status = 400) {
  return NextResponse.json({ success: false, error: message }, { status });
}

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const limit = await checkRateLimit(ip, 'agent_set_password', 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      return bad('Too many attempts. Try again in a few minutes.', 429);
    }

    const body = await request.json().catch(() => null);
    const token = String(body?.token || '').trim();
    const password = String(body?.password || '');
    if (!token) return bad('This link is not valid. Ask for a new welcome mail.');
    if (password.length < MIN_LENGTH) return bad(`Choose a password of at least ${MIN_LENGTH} characters.`);

    // Find the account that owns this token. Only the hash is compared.
    const agents = await getAgents().catch(() => []);
    const wanted = hashWelcomeToken(token);
    const agent = (agents || []).find((a) => String(a.welcomeTokenHash || '') === wanted);
    if (!agent) return bad('This link is not valid or has already been used. Ask for a new welcome mail.');

    const check = checkWelcomeToken(agent, { token });
    if (!check.ok) {
      return bad(check.reason === 'expired'
        ? 'This link has expired. Ask for a new welcome mail.'
        : 'This link is not valid or has already been used. Ask for a new welcome mail.');
    }

    const bcrypt = require('bcryptjs');
    const hashed = bcrypt.hashSync(password, bcrypt.genSaltSync(10));
    const saved = await updateAgent(agent.id, {
      password: hashed,
      passwordSetAt: new Date().toISOString(),
      lastLoginAt: null,
      ...consumedTokenFields(),
    });
    if (!saved) return bad('Could not save the password. Try again.', 500);

    return NextResponse.json({ success: true, username: agent.username || '', loginUrl: '/agent/login' });
  } catch (e) {
    console.error('[agent-set-password] failed:', e?.message);
    return bad('Something went wrong. Try again.', 500);
  }
}
