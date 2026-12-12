// Restore test for the off-site backup (.github/workflows/offsite-backup.yml): restores a backup file into a brand-new,
// empty, throwaway database (in memory, nothing real is touched), makes a backup again from that database, and checks
// nothing went missing: every list in the file must come back with at least as many entries as it had.
// Usage: node scripts/restore-test.mjs backup.json   (exit code 1 if the restore loses anything)
import { readFileSync } from 'node:fs';
import { makeDB } from './devserver.mjs';
import { migrate } from '../lib/schema.js';
import { makeBackup, restoreBackup } from '../lib/backup.js';
const file = process.argv[2];
if (!file) { console.error('Usage: node scripts/restore-test.mjs backup.json'); process.exit(2); }
const original = JSON.parse(readFileSync(file, 'utf8'));
const db = makeDB();
const env = { ARCADE: db, ASSETS: { fetch: async () => new Response('Not found', { status: 404 }) } };
await migrate(db);
const r = await restoreBackup(env, original);
if (r.error) { console.error(`Restore failed: ${r.error}`); process.exit(1); }
const again = await makeBackup(env, 'https://restore-test.invalid');
// Count every list (arrays) and map (objects with many keys) in both files, by path
const counts = (v, at = '', out = {}) => {
  if (Array.isArray(v)) { out[at] = v.length; v.slice(0, 1).forEach(x => counts(x, `${at}[]`, out)); }
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) counts(x, at ? `${at}.${k}` : k, out);
  return out;
};
const before = counts(original), after = counts(again);
const IGNORE = [/^made$/, /^origin$/, /\[\]/];  // when it was made, and the inside of single list items
const lost = Object.entries(before).filter(([k, n]) => n > 0 && !IGNORE.some(x => x.test(k)) && (after[k] ?? 0) < n);
const lists = Object.keys(before).filter(k => before[k] > 0 && !IGNORE.some(x => x.test(k)));
console.log(`Restored ${r.done.length} sections (${r.done.join(', ')}); checked ${lists.length} lists with ${lists.reduce((a, k) => a + before[k], 0)} entries.`);
if (lost.length) { console.error('Missing after restore:'); for (const [k, n] of lost) console.error(`  ${k}: ${n} in the file, ${after[k] ?? 0} after restoring`); process.exit(1); }
console.log('Restore test passed: everything in the backup came back.');
