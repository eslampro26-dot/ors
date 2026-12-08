// Firestore full-collection backup → JSON files.
// Usage: node scripts/backup-firestore.mjs [outDir]
// Default outDir: ../backups/firestore-<timestamp>  (outside the repo)
// Read-only: uses the public web API key, same as the client SDK.

import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const COLLECTIONS = [
  'trips', 'packages', 'agents', 'bookings', 'promo_codes',
  'reviews', 'serviceReviews', 'social_media', 'settings',
  'bank_accounts', 'partners', '_meta', 'rate_limits',
];

const app = initializeApp({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyA3Q9bwzj9Xr05ha_gMIMrg-pOTIhSeCTI',
  authDomain: 'orluxus.firebaseapp.com',
  projectId: 'orluxus',
});
const db = getFirestore(app);

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = resolve(process.argv[2] || join('..', 'backups', `firestore-${stamp}`));
mkdirSync(outDir, { recursive: true });

const manifest = {};
for (const name of COLLECTIONS) {
  try {
    const snap = await getDocs(collection(db, name));
    const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    writeFileSync(join(outDir, `${name}.json`), JSON.stringify(docs, null, 2), 'utf8');
    manifest[name] = docs.length;
    console.log(`${name}: ${docs.length} docs`);
  } catch (e) {
    manifest[name] = `ERROR: ${e.message}`;
    console.log(`${name}: ERROR ${e.message}`);
  }
}
writeFileSync(join(outDir, '_manifest.json'), JSON.stringify({ createdAt: new Date().toISOString(), counts: manifest }, null, 2));
console.log(`\nBackup written to: ${outDir}`);
process.exit(0);
