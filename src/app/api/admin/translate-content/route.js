import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import {
  getAllTrips,
  getAllPackages,
  updateTrip,
  updatePackage,
  readBackTripDoc,
  readBackPackageDoc,
} from '@/lib/db.admin';
import { isAdminRequest } from '@/lib/auth';
import { CACHE_TAGS } from '@/lib/data-cache';
import { enrichRecord, summarizeReport } from '@/lib/contentTranslation';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Fills in the translations for records that were saved before translation
// happened on save. Same merge rules as a save: a language a person edited is
// kept, a language this system generated is regenerated only when the English
// source moved, and a stored value with no recorded origin is left alone.
//
// It runs a few records per call so a single request stays inside the function
// limit; the response says how many are left, and the panel calls it again.

const onlyTranslationFields = (enriched, stored) => {
  const patch = {};
  for (const [key, value] of Object.entries(enriched)) {
    if (key === 'translationMeta') continue;
    if (key === 'hotelRooms') continue;
    if (JSON.stringify(value) !== JSON.stringify(stored[key])) patch[key] = value;
  }
  if (Array.isArray(enriched.hotelRooms)) {
    const storedRooms = Array.isArray(stored.hotelRooms) ? stored.hotelRooms : [];
    const byId = new Map(storedRooms.map((room) => [String(room?.id || ''), room]));
    const changed = enriched.hotelRooms.some((room) => {
      const before = byId.get(String(room?.id || '')) || {};
      return JSON.stringify(room) !== JSON.stringify(before);
    });
    if (changed) patch.hotelRooms = enriched.hotelRooms;
  }
  patch.translationMeta = enriched.translationMeta;
  return patch;
};

export async function POST(request) {
  try {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const kind = body.kind === 'trips' || body.kind === 'packages' ? body.kind : 'both';
    const dryRun = body.dryRun === true;
    const ids = Array.isArray(body.ids) ? body.ids.map(String) : null;
    const limit = Math.max(1, Math.min(Number(body.limit) || 3, 10));

    const [trips, packages] = await Promise.all([
      kind === 'packages' ? Promise.resolve([]) : getAllTrips(),
      kind === 'trips' ? Promise.resolve([]) : getAllPackages(),
    ]);

    const wanted = (record) => !ids || ids.includes(String(record?.id || ''));
    const queue = [
      ...(trips || []).filter((t) => t && !t.deleted && wanted(t)).map((t) => ({ kind: 'trip', record: t })),
      ...(packages || []).filter((p) => p && !p.deleted && !p.seededFromTrip && wanted(p)).map((p) => ({ kind: 'package', record: p })),
    ];

    const batch = queue.slice(0, limit);
    const results = [];

    for (const item of batch) {
      const { kind: itemKind, record } = item;
      try {
        const { doc, report } = await enrichRecord({
          kind: itemKind,
          incoming: record,
          stored: record,
        });
        const patch = onlyTranslationFields(doc, record);
        const changedFields = Object.keys(patch).filter((k) => k !== 'translationMeta');
        if (dryRun) {
          results.push({
            id: record.id,
            kind: itemKind,
            title: record.titleEn || record.title || '',
            summary: summarizeReport(report),
            wouldWrite: changedFields,
          });
          continue;
        }
        if (changedFields.length === 0) {
          results.push({ id: record.id, kind: itemKind, summary: 'Already stored.', wrote: [] });
          continue;
        }

        let written = false;
        if (itemKind === 'trip') {
          written = await updateTrip(record.id, { ...patch, id: record.id, slug: record.slug, category: record.category });
          const readBack = await readBackTripDoc(record.id, record.slug, record.category);
          written = written && readBack.found;
        } else {
          written = await updatePackage(record.pkgId, record.id, { ...patch, pkgId: record.pkgId, id: record.id });
          const readBack = await readBackPackageDoc(record.pkgId, record.id);
          written = written && readBack.found;
        }
        results.push({
          id: record.id,
          kind: itemKind,
          summary: summarizeReport(report),
          wrote: changedFields,
          stored: written,
        });
      } catch (error) {
        results.push({ id: record.id, kind: itemKind, error: error?.message || 'failed' });
      }
    }

    if (!dryRun && results.some((r) => Array.isArray(r.wrote) && r.wrote.length)) {
      revalidateTag(CACHE_TAGS.trips);
      revalidateTag(CACHE_TAGS.packages);
    }

    return NextResponse.json({
      success: true,
      dryRun,
      processed: batch.length,
      remaining: Math.max(0, queue.length - batch.length),
      total: queue.length,
      results,
    });
  } catch (e) {
    console.error('[translate-content] failed:', e);
    return NextResponse.json({ error: 'translate_failed', message: e?.message || 'failed' }, { status: 500 });
  }
}
