/**
 * ORLUXUS — settings/main secret-field cleanup
 *
 * DRY-RUN BY DEFAULT. Run without flags to see exactly what would be
 * deleted plus a full JSON backup of the current document.
 *
 *   node scripts/cleanup-settings-secrets.mjs          # dry run
 *   node scripts/cleanup-settings-secrets.mjs --apply  # actually delete
 *
 * Requires the Firebase web config (same public values the app already
 * ships). Uses the client SDK — this only works while Firestore rules
 * still allow writes; run it BEFORE tightening rules.
 */
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, updateDoc, deleteField } from 'firebase/firestore';
import fs from 'fs';

const APPLY = process.argv.includes('--apply');

const app = initializeApp({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyA3Q9bwzj9Xr05ha_gMIMrg-pOTIhSeCTI',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'orluxus.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'orluxus',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'orluxus.firebasestorage.app',
});
const db = getFirestore(app); // (default) database — the live one

// Keep in sync with SECRET_SETTINGS_KEYS in src/lib/settingsProjection.js.
// Credentials only — config fields (commission, tierCommissions, etc.) stay.
const SECRET_FIELDS = [
  'smtpHost', 'smtpPort', 'smtpUser', 'smtpPass',
  'paytabsServerKey', 'paytabsClientKey', 'paytabsProfileId', 'paytabsApiUrl',
  'xpayApiKey', 'googleMapsApiKey',
  'applePayMerchantId', 'googlePayMerchantId',
];

const ref = doc(db, 'settings', 'main');
const snap = await getDoc(ref);

if (!snap.exists()) {
  console.log('settings/main does not exist — nothing to do.');
  process.exit(0);
}

const data = snap.data();

// Full backup of the current document (contains secrets — keep it safe)
const backupPath = `settings-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
fs.writeFileSync(backupPath, JSON.stringify(data, null, 2), 'utf-8');
console.log(`Backup written: ${backupPath}`);

const present = SECRET_FIELDS.filter(k => data[k] !== undefined);

console.log(`\nMode: ${APPLY ? 'APPLY (writing deletions)' : 'DRY RUN (no writes)'}`);
console.log(`Secret-pattern fields present in settings/main: ${present.length}`);
for (const k of present) {
  const v = data[k];
  const preview = typeof v === 'string' ? `${v.slice(0, 4)}…(${v.length} chars)` : JSON.stringify(v).slice(0, 60);
  console.log(`  - settings/main.${k}  =  ${preview}`);
}

if (!APPLY) {
  console.log('\nDry run complete. Re-run with --apply to delete the fields above.');
  process.exit(0);
}

if (present.length === 0) {
  console.log('No secret fields present — nothing to delete.');
  process.exit(0);
}

const deletions = {};
for (const k of present) deletions[k] = deleteField();
await updateDoc(ref, deletions);
console.log(`\nDeleted ${present.length} field(s) from settings/main.`);
console.log('Verify: re-run this script — it should report 0 fields.');
process.exit(0);
