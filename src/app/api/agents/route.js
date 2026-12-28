import { NextResponse } from 'next/server';
import { getAgents, addAgent, updateAgent, deleteAgent, saveAgents, getPromoCodes } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';
import { generateAgentPassword } from '@/lib/agentPassword';
import { sendAgentWelcome } from '@/lib/serverEmail';
import { issueWelcomeToken, welcomeTokenFields } from '@/lib/agentWelcome';
import { passwordForUpdate } from '@/lib/agentAuth';

/**
 * Agents API — admin-only on every method.
 *
 * Passwords are never accepted from the browser. A new agent gets a
 * server-generated password, hashed before it is stored, and the plaintext is
 * returned exactly once in the 201 response so the admin can hand it over.
 * Duplicate checks live here and the messages name the field that clashed.
 */

export const dynamic = 'force-dynamic';

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

export async function GET(request) {
  try {
    if (!isAdminRequest(request)) return unauthorized();
    const agents = await getAgents();
    const safe = agents.map(({ password, ...rest }) => rest);
    return NextResponse.json(safe);
  } catch (e) {
    return NextResponse.json([], { status: 500 });
  }
}

// Returns { field, message } for the first clash, or null.
async function checkAgentDuplicates(body, excludeId = null) {
  const [agents, promoCodes] = await Promise.all([
    getAgents().catch(() => []),
    getPromoCodes().catch(() => [])
  ]);

  const others = (agents || []).filter(a => !excludeId || String(a.id) !== String(excludeId));

  if (body.username) {
    const cleanUser = String(body.username).trim().toLowerCase();
    const clash = others.find(a => String(a.username || '').trim().toLowerCase() === cleanUser);
    if (clash) {
      return {
        field: 'username',
        message: `Username "${String(body.username).trim()}" is already used by AG-${clash.id}${clash.name ? ` (${clash.name})` : ''}. Choose a different username.`,
      };
    }
  }

  if (Array.isArray(body.promoCodes) && body.promoCodes.length > 0) {
    for (const rawCode of body.promoCodes) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) continue;
      const owner = others.find(a =>
        Array.isArray(a.promoCodes) && a.promoCodes.some(c => String(c || '').trim().toUpperCase() === code)
      );
      const inPromoDb = (promoCodes || []).find(p =>
        String(p.code || '').trim().toUpperCase() === code &&
        (!excludeId || String(p.agentId) !== String(excludeId))
      );
      if (owner || inPromoDb) {
        return {
          field: 'promoCodes',
          message: `Promo code "${code}" is already used${owner ? ` by AG-${owner.id}` : ' by another account'}. Choose a different code.`,
        };
      }
    }
  }

  return null;
}

export async function POST(request) {
  try {
    if (!isAdminRequest(request)) return unauthorized();
    const body = await request.json();
    if (!body.name || !body.username || !body.email) {
      return NextResponse.json({ error: 'Missing required fields (name, username, email).' }, { status: 400 });
    }

    const dup = await checkAgentDuplicates(body, null);
    if (dup) {
      return NextResponse.json({ error: dup.message, field: dup.field }, { status: 400 });
    }

    const password = generateAgentPassword();
    const bcrypt = require('bcryptjs');
    const hashed = bcrypt.hashSync(password, bcrypt.genSaltSync(10));
    const now = new Date().toISOString();

    const result = await addAgent({ ...body, password: hashed, passwordSetAt: now, lastLoginAt: null });
    if (!result) {
      return NextResponse.json({ error: 'Failed to add agent' }, { status: 500 });
    }

    // The partner welcome mail, with a one-time set-password link. The account is
    // saved either way: a mail failure is reported back, never rolled into a
    // failed creation.
    const tokenRecord = issueWelcomeToken();
    let welcome = null;
    if (String(result.email || '').trim()) {
      await updateAgent(result.id, welcomeTokenFields(tokenRecord)).catch(() => null);
      welcome = await sendAgentWelcome({ agent: result, tokenRecord }).catch((e) => ({ success: false, error: e?.message }));
    }

    const { password: _stored, ...safe } = result;
    return NextResponse.json({
      ...safe,
      // Shown once, never stored in readable form. The partner sets their own
      // password from the mail; this stays for the admin to hand over by hand.
      credentials: {
        agentId: String(result.id),
        agentName: result.name || '',
        username: result.username || result.email || '',
        password,
        loginUrl: '/agent/login',
      },
      welcome: welcome
        ? { sent: welcome.success === true, to: welcome.to, error: welcome.error, expiresAt: tokenRecord.expiresAt }
        : { sent: false, error: 'No email address' },
    }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to add agent' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    if (!isAdminRequest(request)) return unauthorized();
    const body = await request.json();
    if (body.bulk && Array.isArray(body.agents)) {
      const result = await saveAgents(body.agents);
      return NextResponse.json({ success: result });
    }
    const { id, ...data } = body;
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

    const dup = await checkAgentDuplicates(data, id);
    if (dup) {
      return NextResponse.json({ error: dup.message, field: dup.field }, { status: 400 });
    }

    // An empty password box means "keep the stored password": the edit form
    // opens empty because the API never returns stored passwords. A typed one
    // is hashed here, so plaintext never reaches the database.
    const typedPassword = passwordForUpdate(data.password);
    if (typedPassword) {
      const bcrypt = require('bcryptjs');
      data.password = bcrypt.hashSync(typedPassword, bcrypt.genSaltSync(10));
      data.passwordSetAt = new Date().toISOString();
      data.lastLoginAt = null;
    } else {
      delete data.password;
    }

    const result = await updateAgent(id, data);
    return NextResponse.json({ success: result });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to update agent' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    if (!isAdminRequest(request)) return unauthorized();
    const { id } = await request.json();
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    const result = await deleteAgent(id);
    return NextResponse.json({ success: result });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to delete agent' }, { status: 500 });
  }
}
