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
import { enrichRecord, summarizeReport, translationGaps } from '@/lib/contentTranslation';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Fills in the translations for records that were saved before translation
// happened on save. Same merge rules as a save: a language a person edited is
// kept, a language this system generated is regenerated only when the English
// source moved, and a stored value with no recorded origin is left alone.
//
// The queue holds only the records that still need work, in a stable order, and
// every call returns the cursor it reached. Consecutive calls therefore walk
// forward through the catalogue instead of re-checking the same first few
// records, and `remaining` always counts the work that is actually left.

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

// One stable sort key per record, so "after" means the same thing on every call.
const keyOf = (item) => `${item.kind}:${String(item.record.id || '')}`;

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
    const after = typeof body.after === 'string' ? body.after : '';

    const [trips, packages] = await Promise.all([
      kind === 'packages' ? Promise.resolve([]) : getAllTrips(),
      kind === 'trips' ? Promise.resolve([]) : getAllPackages(),
    ]);

    const wanted = (record) => !ids || ids.includes(String(record?.id || ''));

    // Only records that still have a missing or out-of-date translation are in
    // the queue. Everything else is already stored and would cost nothing but
    // would block the records behind it forever.
    const queue = [
      ...(trips || []).filter((t) => t && !t.deleted && wanted(t)).map((t) => ({ kind: 'trip', record: t })),
      ...(packages || []).filter((p) => p && !p.deleted && !p.seededFromTrip && wanted(p)).map((p) => ({ kind: 'package', record: p })),
    ]
      .map((item) => ({ ...item, key: keyOf(item), gaps: translationGaps(item.kind, item.record) }))
      .filter((item) => !item.gaps.complete)
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

    const startIndex = after ? queue.findIndex((item) => item.key > after) : 0;
    const batch = startIndex === -1 ? [] : queue.slice(startIndex, startIndex + limit);
    const nextCursor = batch.length > 0 ? batch[batch.length - 1].key : (after || null);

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
        const changed = Object.keys(patch).filter((key) => key !== 'translationMeta');
        if (dryRun) {
          results.push({
            key: item.key,
            kind: itemKind,
            id: record.id,
            title: record.titleEn || record.title || '',
            gaps: { missing: item.gaps.missing.length, stale: item.gaps.stale.length, editedStale: item.gaps.editedStale.length },
            summary: summarizeReport(report),
            wouldWrite: changed,
          });
          continue;
        }
        if (changed.length === 0) {
          results.push({
            key: item.key,
            kind: itemKind,
            id: record.id,
            changed: [],
            summary: 'Nothing to write: the stored values already match.',
          });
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
          key: item.key,
          kind: itemKind,
          id: record.id,
          title: record.titleEn || record.title || '',
          changed,
          changedCount: changed.length,
          stored: written,
          summary: summarizeReport(report),
        });
      } catch (error) {
        results.push({ key: item.key, kind: itemKind, id: record.id, error: error?.message || 'failed' });
      }
    }

    if (!dryRun && results.some((r) => Array.isArray(r.changed) && r.changed.length)) {
      revalidateTag(CACHE_TAGS.trips);
      revalidateTag(CACHE_TAGS.packages);
    }

    const processed = batch.length;
    const consumed = startIndex === -1 ? queue.length : startIndex + processed;

    return NextResponse.json({
      success: true,
      dryRun,
      processed,
      // Records still waiting, counted from where this call stopped.
      remaining: Math.max(0, queue.length - consumed),
      total: queue.length,
      nextCursor,
      changedFields: results.reduce((sum, r) => sum + (r.changedCount || 0), 0),
      results,
    });
  } catch (e) {
    console.error('[translate-content] failed:', e);
    return NextResponse.json({ error: 'translate_failed', message: e?.message || 'failed' }, { status: 500 });
  }
}
