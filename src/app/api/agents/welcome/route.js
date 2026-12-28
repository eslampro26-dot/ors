import { NextResponse } from 'next/server';
import { isAdminRequest } from '@/lib/auth';
import { getAgents, updateAgent } from '@/lib/db.admin';
import { sendAgentWelcome } from '@/lib/serverEmail';
import { buildAgentWelcome, issueWelcomeToken, setPasswordUrl, welcomeTokenFields } from '@/lib/agentWelcome';

export const dynamic = 'force-dynamic';

// The partner welcome mail: preview before it goes, and send (or resend) it.
//
// A partner is an agent, so the mail carries the account's own code, username and
// a one-time set-password link. Sending again issues a fresh token and overwrites
// the stored hash, which kills the previous link the moment the new one exists.

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';

async function findAgent(id) {
  const agents = await getAgents().catch(() => []);
  return (agents || []).find((a) => String(a.id) === String(id)) || null;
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

  const action = String(body?.action || 'preview');
  const id = String(body?.id || '').trim();
  if (!id) return NextResponse.json({ success: false, error: 'Missing partner' }, { status: 400 });

  const agent = await findAgent(id);
  if (!agent) return NextResponse.json({ success: false, error: 'Partner not found' }, { status: 404 });

  // The preview shows the mail with a placeholder link: no real token is issued,
  // so opening a preview never creates a working way into the account.
  if (action === 'preview') {
    const preview = buildAgentWelcome({
      agent,
      siteUrl: SITE,
      setPasswordLink: setPasswordUrl(SITE, 'preview-token-not-valid'),
    });
    return NextResponse.json({
      success: true,
      subject: preview.subject,
      html: preview.html,
      to: preview.to,
      code: preview.code,
      username: preview.username,
    });
  }

  if (action === 'send') {
    const record = issueWelcomeToken();
    const fields = welcomeTokenFields(record);
    const saved = await updateAgent(agent.id, fields);
    if (!saved) {
      return NextResponse.json({ success: false, error: 'Could not store the link' }, { status: 500 });
    }
    const sent = await sendAgentWelcome({ agent, siteUrl: SITE, tokenRecord: record });
    if (!sent.success) {
      return NextResponse.json({
        success: false,
        error: sent.error || 'The mail did not go',
        to: sent.to,
        expiresAt: record.expiresAt,
      }, { status: 502 });
    }
    return NextResponse.json({
      success: true,
      to: sent.to,
      subject: sent.subject,
      code: sent.code,
      username: sent.username,
      expiresAt: record.expiresAt,
    });
  }

  return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
}
