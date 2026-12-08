import { NextResponse } from 'next/server';
import { getAgents, addAgent, updateAgent, deleteAgent, saveAgents, getPromoCodes } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';

/**
 * Agents API — admin-only on every method.
 * Enforces strict uniqueness on username, password, and promoCodes.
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

async function checkAgentDuplicates(body, excludeId = null) {
  const [agents, promoCodes] = await Promise.all([
    getAgents().catch(() => []),
    getPromoCodes().catch(() => [])
  ]);

  const others = (agents || []).filter(a => !excludeId || String(a.id) !== String(excludeId));

  if (body.username) {
    const cleanUser = String(body.username).trim().toLowerCase();
    if (others.some(a => String(a.username || '').trim().toLowerCase() === cleanUser)) {
      return 'Username already exists. Duplicate usernames are not allowed.';
    }
  }

  if (body.password) {
    const cleanPass = String(body.password);
    if (others.some(a => a.password && String(a.password) === cleanPass)) {
      return 'Password is already in use by another account. Please choose a unique password.';
    }
  }

  if (Array.isArray(body.promoCodes) && body.promoCodes.length > 0) {
    for (const rawCode of body.promoCodes) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) continue;
      const inOtherAgent = others.some(a =>
        Array.isArray(a.promoCodes) && a.promoCodes.some(c => String(c || '').trim().toUpperCase() === code)
      );
      const inPromoDb = (promoCodes || []).some(p =>
        String(p.code || '').trim().toUpperCase() === code &&
        (!excludeId || String(p.agentId) !== String(excludeId))
      );
      if (inOtherAgent || inPromoDb) {
        return `Promo code "${code}" already exists. Duplicate promo codes are not allowed.`;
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

    const dupError = await checkAgentDuplicates(body, null);
    if (dupError) {
      return NextResponse.json({ error: dupError }, { status: 400 });
    }

    const result = await addAgent(body);
    if (!result) {
      return NextResponse.json({ error: 'Failed to add agent' }, { status: 500 });
    }
    const { password, ...safe } = result;
    return NextResponse.json(safe, { status: 201 });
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

    const dupError = await checkAgentDuplicates(data, id);
    if (dupError) {
      return NextResponse.json({ error: dupError }, { status: 400 });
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
