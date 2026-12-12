// Dashboard tab files: writes each /dashboard/tabs/<tab>.js file's fingerprint into TAB_FILES in /dashboard.js, so
// browsers fetch a tab file again only when it changed. Run after editing a tab file: node scripts/dash-tabs.mjs
// (--check fails if they're out of date; the tests run that).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../dist/', import.meta.url), core = new URL('dashboard.js', root);
const files = readdirSync(new URL('dashboard/tabs/', root)).filter(f => /^[a-z]+\.js$/.test(f)).sort();
const map = files.map(f => `${f.slice(0, -3)}: '${createHash('sha256').update(readFileSync(new URL(`dashboard/tabs/${f}`, root))).digest('hex').slice(0, 10)}'`).join(', ');
const src = readFileSync(core, 'utf8'), next = src.replace(/const TAB_FILES = \{[^}]*\}/, `const TAB_FILES = { ${map} }`);
if (process.argv.includes('--check')) { if (next !== src) { console.error('Dashboard tab versions are out of date: run node scripts/dash-tabs.mjs'); process.exit(1); } }
else { writeFileSync(core, next); console.log(`${files.length} tab files`); }
