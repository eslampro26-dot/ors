import { NextResponse } from 'next/server';
import { getPartners, addPartner, updatePartner, deletePartner } from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';
import { sendPartnerWelcome } from '@/lib/serverEmail';
import { buildPartnerWelcome } from '@/lib/partnerWelcome';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const partners = await getPartners();
    return NextResponse.json({ success: true, partners: partners || [] });
  } catch (err) {
    console.error('Error fetching partners:', err);
    return NextResponse.json({ success: false, error: 'Failed to fetch partners' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    const { action, partner, id } = body;

    // The welcome mail, shown before it is sent. The preview is the same builder
    // the real send uses, so what he reads is what the partner receives.
    if (action === 'preview-welcome') {
      const preview = buildPartnerWelcome({ partner: partner || {} });
      return NextResponse.json({ success: true, subject: preview.subject, html: preview.html, to: preview.to });
    }

    // Send the welcome again, for a partner already in the list.
    if (action === 'resend-welcome') {
      if (!id) return NextResponse.json({ success: false, error: 'ID is required' }, { status: 400 });
      const partners = await getPartners();
      const found = (partners || []).find((p) => String(p.id) === String(id));
      if (!found) return NextResponse.json({ success: false, error: 'Partner not found' }, { status: 404 });
      const sent = await sendPartnerWelcome({ partner: found });
      return NextResponse.json({ success: sent.success, welcome: sent, error: sent.error });
    }

    if (action === 'delete') {
      if (!id) return NextResponse.json({ success: false, error: 'ID is required' }, { status: 400 });
      const ok = await deletePartner(id);
      return NextResponse.json({ success: ok });
    }

    if (action === 'update') {
      if (!id || !partner) return NextResponse.json({ success: false, error: 'ID and partner data are required' }, { status: 400 });
      const ok = await updatePartner(id, partner);
      return NextResponse.json({ success: ok });
    }

    // Default action: add partner
    if (!partner || !partner.nameAr || !partner.nameEn) {
      return NextResponse.json({ success: false, error: 'Name in Arabic & English is required' }, { status: 400 });
    }

    const created = await addPartner(partner);
    if (!created) {
      return NextResponse.json({ success: false, error: 'Could not save the partner' }, { status: 500 });
    }

    // The welcome mail goes out as part of creating the partner. A mail failure is
    // reported back and never undoes the record: the partner is saved either way.
    let welcome = null;
    if (String(partner.contactEmail || partner.email || '').trim()) {
      welcome = await sendPartnerWelcome({ partner: created }).catch((e) => ({ success: false, error: e?.message }));
    }
    return NextResponse.json({ success: true, partner: created, welcome });
  } catch (err) {
    console.error('Error handling partner request:', err);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
