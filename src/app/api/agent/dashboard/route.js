import { NextResponse } from 'next/server';
import { getCookieFromRequest, verifyAgentToken } from '@/lib/auth';
import { getBookings, getAgents, getAgentById, getAgentByUsername, getPromoCodes, getSettings, getAllTrips, getPackages } from '@/lib/db.admin';
import { commissionBaseOf, rateForServiceCategoryTier, categoryOfBooking, TIER_ORDER } from '@/lib/commission';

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

    const PACKAGE_CATEGORY_IDS = ['relaxation', 'cultural', 'relaxation-cultural', 'nile-cruise', 'beach', 'entertainment-pkg'];
    const [allBookings, allAgents, allPromoCodes, settings, allTrips, ...packageLists] = await Promise.all([
      getBookings(),
      getAgents(),
      getPromoCodes().catch(() => []),
      getSettings().catch(() => ({})),
      getAllTrips().catch(() => []),
      ...PACKAGE_CATEGORY_IDS.map(pid => getPackages(pid).catch(() => [])),
    ]);
    const allPackages = packageLists.flat().filter(Boolean);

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
        const tid = String(b.tripId).trim();
        const byId = servicesList.find(s => String(s.id) === tid || (s.firestoreDocId && String(s.firestoreDocId) === tid));
        if (byId) return byId;
      }
      const bSvc = String(b.service || '').trim().toLowerCase();
      if (!bSvc) return null;
      const bSvcBase = bSvc.split(' - ')[0].trim();
      return servicesList.find(s => {
        const titles = [s.titleEn, s.titleAr, s.title]
          .map(t => String(t || '').trim().toLowerCase())
          .filter(Boolean);
        return titles.some(t => t === bSvc || t === bSvcBase || bSvc.includes(t) || (bSvcBase && t.includes(bSvcBase)));
      }) || null;
    };

    const parseRate = (val, fallback) => {
      if (val === undefined || val === null || val === '') return fallback;
      const n = Number(val);
      return Number.isFinite(n) ? n : fallback;
    };

    const myBookings = myBookingsRaw.map(b => {
      const payoutStatus = b.commissionPayoutStatus === 'transferred' ? 'transferred' : 'processing';

      // A confirmed booking carries its own settled commission: the rate and the
      // amount were written when it was confirmed, from the service's rate for
      // the agent's tier at that moment. Read that back instead of recomputing
      // from today's tier and today's service prices, which would change a
      // settled commission every time either one is edited.
      const frozenAmount = Number(b.serviceCommissionAmount);
      if (b.commissionFrozenAt && Number.isFinite(frozenAmount)) {
        return {
          ...b,
          serviceCommissionRate: Number(b.serviceCommissionRate) || 0,
          serviceCommissionAmount: Math.round(frozenAmount * 100) / 100,
          commissionBaseAmount: Number(b.commissionBaseAmount) || 0,
          // A booking frozen before the tax was excluded from the base carries no
          // source; say so rather than implying the base was recorded net of tax.
          commissionBaseSource: b.commissionBaseSource || 'frozen_before_tax_exclusion',
          commissionFrozen: true,
          commissionPayoutStatus: payoutStatus
        };
      }

      // Not settled yet (bookings confirmed before this rule existed): show the
      // same maths the confirmation would use today, flagged as an estimate.
      const svc = findServiceForBooking(b);
      let rate = 0;
      if (svc) {
        // Same rule the confirmation uses: a service that sells in the three
        // categories pays the rate of the category the customer booked; without
        // that matrix the single per-service rate for the agent's tier applies.
        const byCategory = rateForServiceCategoryTier(svc, TIER_ORDER[tierNum - 1], categoryOfBooking(b));
        rate = byCategory !== null
          ? byCategory
          : parseRate(svc[`commissionTier${tierNum}`], tierNum === 1 ? 10 : tierNum === 2 ? 15 : tierNum === 3 ? 20 : parseRate(svc.commissionTier3, 25));
      } else if (b.serviceCommissionRate !== undefined && b.serviceCommissionRate !== null && b.serviceCommissionRate !== '') {
        rate = Number(b.serviceCommissionRate) || 0;
      }
      // Same base the confirmation will freeze: total after discount, without
      // the tax the checkout charged. An older booking carries no stored tax, so
      // the figure is derived with the checkout's own rule and labelled as such.
      const base = commissionBaseOf(b);
      const calcCommission = svc
        ? (base.amount * (rate / 100))
        : Number(b.serviceCommissionAmount ?? (base.amount * (rate / 100)));
      return {
        ...b,
        serviceCommissionRate: svc ? rate : Number(b.serviceCommissionRate ?? rate),
        serviceCommissionAmount: Number(calcCommission.toFixed(2)),
        commissionBaseAmount: base.amount,
        commissionTaxAmount: base.taxAmount,
        commissionBaseSource: base.taxSource,
        commissionFrozen: false,
        commissionPayoutStatus: payoutStatus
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
