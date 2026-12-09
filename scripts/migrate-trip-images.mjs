/**
 * One-off migration: replace base64 data: URIs in trips.image / trips.images[]
 * with uploaded WebP URLs (Vercel Blob, public).
 *
 *   image  -> 600px-wide card WebP  (listing cards / thumbnails)
 *   images -> 1600px-wide gallery WebP (detail gallery)
 *
 * Usage: node scripts/migrate-trip-images.mjs [--dry-run]
 * Requires: BLOB_READ_WRITE_TOKEN (.env.local), firebase CLI login token.
 */
import { put } from '@vercel/blob';
import sharp from 'sharp';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { execSync } from 'child_process';
import { homedir } from 'os';
import { join } from 'path';

const DRY_RUN = process.argv.includes('--dry-run');
const PROJECT = 'orluxus';
const DB = '(default)';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/${DB}/documents`;

// --- env ---
const envFile = readFileSync('.env.local', 'utf8');
const BLOB_TOKEN = envFile.match(/BLOB_READ_WRITE_TOKEN=(.+)/)?.[1]?.trim().replace(/^["']|["']$/g, '');
if (!BLOB_TOKEN) { console.error('BLOB_READ_WRITE_TOKEN missing'); process.exit(1); }

// --- firestore token (firebase CLI configstore, auto-refresh via CLI) ---
const tokenPath = join(homedir(), '.config', 'configstore', 'firebase-tools.json');
function getToken() {
  const c = JSON.parse(readFileSync(tokenPath, 'utf8'));
  if (c.tokens.expires_at && Date.now() > c.tokens.expires_at - 60000) {
    try { execSync('firebase projects:list', { stdio: 'ignore' }); } catch {}
    return JSON.parse(readFileSync(tokenPath, 'utf8')).tokens.access_token;
  }
  return c.tokens.access_token;
}
async function fsFetch(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  if (res.status === 401) { // force refresh once
    try { execSync('firebase projects:list', { stdio: 'ignore' }); } catch {}
    const retry = await fetch(`${BASE}${path}`, {
      ...opts,
      headers: { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
    });
    return retry;
  }
  return res;
}

// --- image pipeline ---
const uploadCache = new Map(); // hash -> { card, full }
async function processDataUri(dataUri, slug) {
  const hash = createHash('sha1').update(dataUri).digest('hex').slice(0, 16);
  if (uploadCache.has(hash)) return uploadCache.get(hash);

  const m = dataUri.match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,(.+)$/s);
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');

  const cardBuf = await sharp(buf).rotate().resize({ width: 600, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  const fullBuf = await sharp(buf).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();

  let card, full;
  if (DRY_RUN) {
    card = `dry://card/${hash}.webp`;
    full = `dry://full/${hash}.webp`;
  } else {
    // Store is private-only (receipts share it) — images are served through
    // the public /api/trip-image proxy route instead of direct blob URLs.
    const imgUrl = (pathname) => `/api/trip-image?path=${encodeURIComponent(pathname)}`;
    const [c, f] = await Promise.all([
      put(`trips/${slug}/card-${hash}.webp`, cardBuf, { access: 'private', token: BLOB_TOKEN, contentType: 'image/webp', allowOverwrite: true }),
      put(`trips/${slug}/full-${hash}.webp`, fullBuf, { access: 'private', token: BLOB_TOKEN, contentType: 'image/webp', allowOverwrite: true }),
    ]);
    card = imgUrl(c.pathname); full = imgUrl(f.pathname);
  }
  const out = { card, full };
  uploadCache.set(hash, out);
  return out;
}

const isDataUri = (v) => typeof v === 'string' && v.startsWith('data:');
const isHttpUrl = (v) => typeof v === 'string' && /^https?:\/\//.test(v);

// --- list trips docs (paginated) ---
async function listTrips() {
  const docs = [];
  let pageToken = '';
  do {
    const mask = 'mask.fieldPaths=id&mask.fieldPaths=image&mask.fieldPaths=images&mask.fieldPaths=deleted&mask.fieldPaths=slug&mask.fieldPaths=category';
    const res = await fsFetch(`/trips?pageSize=50&${mask}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`);
    const j = await res.json();
    if (j.error) { console.error('list error', j.error.message); break; }
    (j.documents || []).forEach(d => docs.push(d));
    pageToken = j.nextPageToken || '';
  } while (pageToken);
  return docs;
}

function fieldStr(f, k) { return f?.[k]?.stringValue; }
function fieldArr(f, k) { return (f?.[k]?.arrayValue?.values || []).map(v => v.stringValue).filter(Boolean); }

// --- main ---
const docs = await listTrips();
console.log(`found ${docs.length} trip docs`);

let processed = 0, skipped = 0, uploaded = 0, failed = 0;
for (const d of docs) {
  const name = d.name.split('/').pop();
  const f = d.fields || {};
  if (fieldStr(f, 'deleted') === 'true' || name.startsWith('del_')) { skipped++; continue; }

  const slug = fieldStr(f, 'slug') || 'misc';
  const imageVal = fieldStr(f, 'image');
  const imagesVal = fieldArr(f, 'images');
  const hasData = isDataUri(imageVal) || imagesVal.some(isDataUri);
  if (!hasData) { skipped++; continue; }

  try {
    // image -> card webp; images[] -> gallery webp (aligned by index where possible)
    let newImage = imageVal;
    if (isDataUri(imageVal)) {
      const r = await processDataUri(imageVal, slug);
      if (r) { newImage = r.card; uploaded++; }
    }

    // Gallery: each entry becomes a full-size webp. If the entry is the same
    // data URI as `image`, reuse its full render.
    const newImages = [];
    for (const entry of imagesVal) {
      if (isDataUri(entry)) {
        const r = await processDataUri(entry, slug);
        if (r) { newImages.push(r.full); uploaded++; continue; }
      }
      if (isHttpUrl(entry)) newImages.push(entry);
      // drop anything else (empty/garbage)
    }

    if (DRY_RUN) {
      console.log(`[dry] ${name}: image=${String(newImage).slice(0, 50)} images=${newImages.length}`);
      processed++;
      continue;
    }

    const body = {
      fields: {
        image: { stringValue: newImage },
        images: { arrayValue: { values: newImages.map(u => ({ stringValue: u })) } },
      },
    };
    const docPath = d.name.split('/documents/')[1];
    const res = await fsFetch(`/${docPath}?updateMask.fieldPaths=image&updateMask.fieldPaths=images`, { method: 'PATCH', body: JSON.stringify(body) });
    if (!res.ok) {
      console.error(`PATCH ${name} failed:`, res.status, (await res.text()).slice(0, 200));
      failed++;
    } else {
      processed++;
    }
  } catch (e) {
    console.error(`FAIL ${name}:`, e.message);
    failed++;
  }
}
console.log(`done: processed=${processed} skipped=${skipped} uploads=${uploaded} failed=${failed}${DRY_RUN ? ' (dry-run)' : ''}`);
