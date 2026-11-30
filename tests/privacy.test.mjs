// The privacy page can't fall behind the code: every table and every browser-storage key must be in
// lib/privacy-map.js, and everything about visitors must be explained on the privacy page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MIGRATIONS } from '../lib/schema.js';
import { TABLES, DEVICE } from '../lib/privacy-map.js';

const privacyPage = fs.readFileSync('dist/privacy/index.html', 'utf8');
test('every database table is in the privacy map', () => {
  const tables = MIGRATIONS.flat().map(s => (s.match(/CREATE TABLE IF NOT EXISTS (\w+)/) || [])[1]).filter(Boolean);
  assert.deepEqual(tables.filter(t => !TABLES[t]), [], 'Add these to lib/privacy-map.js (and to the privacy page if they hold anything about visitors)');
});
test('everything about visitors is explained on the privacy page', () => {
  const missing = Object.entries(TABLES).filter(([, t]) => t.personal && !(t.page && privacyPage.includes(`<b>${t.page}`))).map(([k, t]) => `${k} (${t.page || 'no label'})`);
  assert.deepEqual(missing, []);
});
test('every browser-storage key is in the privacy map', () => {
  const files = [...fs.readdirSync('dist', { recursive: true })].filter(f => /\.(js|html)$/.test(f)).map(f => fs.readFileSync(path.join('dist', f), 'utf8'));
  const keys = new Set();
  for (const s of files) {
    for (const m of s.matchAll(/(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem)\(['`]([a-zA-Z0-9:_-]+)/g)) keys.add(m[1]);
    for (const m of s.matchAll(/const [A-Z_]*KEY = '((?:dm|dismeigh)-[a-z0-9:_-]+)'/g)) keys.add(m[1]);
  }
  assert.deepEqual([...keys].filter(k => !DEVICE[k]), [], 'Add these to DEVICE in lib/privacy-map.js');
});
