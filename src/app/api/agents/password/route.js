import { NextResponse } from 'next/server';
import { getAgentById, updateAgent } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';
import { generateAgentPassword } from '@/lib/agentPassword';

/**
 * POST /api/agents/password — admin only.
 *
 * Issues a fresh password for one agent and returns it once. Only the bcrypt
 * hash is stored, so the value in this response is the only time it exists in
 * readable form. lastLoginAt is cleared because the new password has not been
 * used yet.
 */

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    const id = String(body?.id || '').trim();
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

    const agent = await getAgentById(id);
    if (!agent) return NextResponse.json({ error: 'Agent not found' }, { status: 404 });

    const password = generateAgentPassword();
    const bcrypt = require('bcryptjs');
    const hashed = bcrypt.hashSync(password, bcrypt.genSaltSync(10));
    const now = new Date().toISOString();

    const saved = await updateAgent(id, { password: hashed, passwordSetAt: now, lastLoginAt: null });
    if (!saved) return NextResponse.json({ error: 'Failed to save the new password' }, { status: 500 });

    return NextResponse.json({
      success: true,
      credentials: {
        agentId: id,
        agentName: agent.name || '',
        username: agent.username || agent.email || '',
        password,
        loginUrl: '/agent/login',
      },
    });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to set a new password' }, { status: 500 });
  }
}
