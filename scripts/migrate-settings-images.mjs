/**
 * One-off migration: replace base64 data: URIs inside settings.destinations.*.image
 * with uploaded WebP URLs served via /api/media (private Vercel Blob).
 *
 * Usage: node scripts/migrate-settings-images.mjs [--dry-run]
 * Requires: BLOB_READ_WRITE_TOKEN (.env.local), firebase CLI login token.
 */
import { put } from '@vercel/blob';
import sharp from 'sharp';
import { readFileSync } from 'fs';
import { execSync } from 'child_process';
import { homedir } from 'os';
import { join } from 'path';

const DRY_RUN = process.argv.includes('--dry-run');
const PROJECT = 'orluxus';
const DOC = `projects/${PROJECT}/databases/(default)/documents/settings/main`;
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

const envFile = readFileSync('.env.local', 'utf8');
const BLOB_TOKEN = envFile.match(/BLOB_READ_WRITE_TOKEN=(.+)/)?.[1]?.trim().replace(/^["']|["']$/g, '');
if (!BLOB_TOKEN) { console.error('BLOB_READ_WRITE_TOKEN missing'); process.exit(1); }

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
  if (res.status === 401) {
    try { execSync('firebase projects:list', { stdio: 'ignore' }); } catch {}
    return fetch(`${BASE}${path}`, {
      ...opts,
      headers: { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
    });
  }
  return res;
}

const res = await fsFetch('/settings/main');
const doc = await res.json();
if (doc.error) { console.error(doc.error); process.exit(1); }

const destFields = doc.fields?.destinations?.mapValue?.fields || {};
console.log('destinations:', Object.keys(destFields).join(', '));

for (const [slug, d] of Object.entries(destFields)) {
  const img = d.mapValue?.fields?.image?.stringValue;
  if (typeof img !== 'string' || !img.startsWith('data:')) {
    console.log(`${slug}: image already a URL (${String(img).slice(0, 60)}) — skip`);
    continue;
  }
  const m = img.match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,(.+)$/s);
  if (!m) { console.log(`${slug}: unrecognized data URI — skip`); continue; }
  const buf = Buffer.from(m[2], 'base64');
  console.log(`${slug}: base64 ${buf.length} bytes`);

  const webp = await sharp(buf).rotate().resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const pathname = `settings/destinations-${slug}.webp`;
  const url = `/api/media?path=${encodeURIComponent(pathname)}`;

  if (DRY_RUN) { console.log(`  [dry] would upload ${pathname} (${webp.length}b) -> ${url}`); continue; }

  await put(pathname, webp, { access: 'private', token: BLOB_TOKEN, contentType: 'image/webp', allowOverwrite: true });

  const patch = {
    fields: {
      destinations: {
        mapValue: {
          fields: {
            [slug]: {
              mapValue: {
                fields: {
                  image: { stringValue: url },
                },
              },
            },
          },
        },
      },
    },
  };
  const patchRes = await fsFetch(`/settings/main?updateMask.fieldPaths=destinations.\`${slug}\`.image`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  if (!patchRes.ok) {
    console.error(`${slug}: PATCH failed`, patchRes.status, (await patchRes.text()).slice(0, 300));
  } else {
    console.log(`${slug}: updated -> ${url}`);
  }
}
console.log('done');
