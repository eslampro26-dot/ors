import { NextResponse } from 'next/server';
import { getCookieFromRequest, verifyAgentToken } from '@/lib/auth';
import { getBookings, getAgents, getAgentById, getAgentByUsername, getPromoCodes, getSettings, getAllTrips, getPackages } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * GET /api/agent/dashboard
 * Returns the current agent's bookings (enriched with per-service 3-tier commission & payout status),
 * stats, sub-agents count, promo codes, and annual target bonus info.
 */
export async function GET(request) {
  try {
    const token = getCookieFromRequest(request, 'agent_session');
    const payload = verifyAgentToken(token);

    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let agent = null;
    if (payload.id) {
      try {
        const byId = await getAgentById(payload.id);
        if (byId) {
          const payloadUser = String(payload.username || '').trim().toLowerCase();
          const agentUser = String(byId.username || '').trim().toLowerCase();
          if (!payloadUser || !agentUser || payloadUser === agentUser) {
            agent = byId;
          }
        }
      } catch (_) {}
    }
    if (!agent && payload.username) {
      try { agent = await getAgentByUsername(payload.username); } catch (_) {}
    }

    if (!agent) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 404 });
    }

    const agentId = agent.id;

    const [allBookings, allAgents, allPromoCodes, settings, allTrips, allPackages] = await Promise.all([
      getBookings(),
      getAgents(),
      getPromoCodes().catch(() => []),
      getSettings().catch(() => ({})),
      getAllTrips().catch(() => []),
      getPackages().catch(() => []),
    ]);

    const agentPromoCodesFromDb = (allPromoCodes || [])
      .filter(pc => String(pc.agentId) === String(agentId))
      .map(pc => (pc.code || '').toUpperCase());

    const mergedPromoCodes = Array.from(new Set([
      ...(agent.promoCodes || []).map(c => (c || '').toUpperCase()),
      ...agentPromoCodesFromDb,
    ]));

    const myBookingsRaw = (allBookings || []).filter(b => {
      const byAgentId = b.agentId && (String(b.agentId) === String(agentId) || String(b.agentId) === String(agent.id));
      const byPromo = b.promoCode && mergedPromoCodes.includes(String(b.promoCode).toUpperCase());
      return byAgentId || byPromo;
    });

    // Determine partner tier index: bronze -> 1, silver -> 2, gold -> 3, platinum -> 4
    const rawTier = String(agent.tier || 'bronze').trim().toLowerCase();
    const tierKey = ['bronze', 'silver', 'gold', 'platinum'].includes(rawTier) ? rawTier : 'bronze';
    const tierNum = tierKey === 'bronze' ? 1 : tierKey === 'silver' ? 2 : tierKey === 'gold' ? 3 : 4;

    const servicesList = [...(allTrips || []), ...(allPackages || [])];
    const findServiceForBooking = (b) => {
      if (b.tripId) {
        const byId = servicesList.find(s => String(s.id) === String(b.tripId));
        if (byId) return byId;
      }
      const bSvc = String(b.service || '').trim().toLowerCase();
      if (!bSvc) return null;
      return servicesList.find(s =>
        String(s.titleEn || '').trim().toLowerCase() === bSvc ||
        String(s.titleAr || '').trim().toLowerCase() === bSvc ||
        bSvc.includes(String(s.titleEn || '___').trim().toLowerCase())
      ) || null;
    };

    const myBookings = myBookingsRaw.map(b => {
      const svc = findServiceForBooking(b);
      let rate = 0;
      if (svc) {
        if (tierNum === 1) rate = Number(svc.commissionTier1 ?? 10);
        else if (tierNum === 2) rate = Number(svc.commissionTier2 ?? 15);
        else if (tierNum === 3) rate = Number(svc.commissionTier3 ?? 20);
        else rate = Number(svc.commissionTier4 ?? svc.commissionTier3 ?? 25);
      } else {
        const fallbackMap = settings.tierCommissions || { bronze: 10, silver: 15, gold: 20, platinum: 25 };
        rate = Number(fallbackMap[tierKey] ?? 10);
      }
      const amt = Number(b.finalAmount) || Number(b.amount) || Number(b.originalAmount) || 0;
      const calcCommission = Number(b.serviceCommissionAmount ?? (amt * (rate / 100)));
      return {
        ...b,
        serviceCommissionRate: Number(b.serviceCommissionRate ?? rate),
        serviceCommissionAmount: Number(calcCommission.toFixed(2)),
        commissionPayoutStatus: b.commissionPayoutStatus === 'transferred' ? 'transferred' : 'processing'
      };
    });

    const activeSubAgents = (allAgents || []).filter(
      a => String(a.parentId) === String(agentId) && (a.status === 'نشط' || a.status === 'Active')
    ).length;

    const { password, ...safeAgent } = agent;

    const response = NextResponse.json({
      agent: {
        ...safeAgent,
        promoCodes: mergedPromoCodes,
        annualTarget: Number(agent.annualTarget ?? (tierKey === 'bronze' ? 48000 : tierKey === 'silver' ? 96000 : 150000)),
        annualBonusAmount: Number(agent.annualBonusAmount ?? (tierKey === 'bronze' ? 1000 : tierKey === 'silver' ? 2500 : 5000)),
        annualBonusTransferred: Boolean(agent.annualBonusTransferred),
      },
      bookings: myBookings,
      activeSubAgentsCount: activeSubAgents,
      tierCommissions: settings.tierCommissions || null,
      tierCriteria: settings.tierCriteria || null,
    });
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
    return response;
  } catch (e) {
    console.error('agent dashboard error:', e);
    const response = NextResponse.json({ error: 'Server error' }, { status: 500 });
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    return response;
  }
}
