// Outage mode: when the database stops answering, public data comes from the last saved copy, pages show a short
// "resting" note, and nothing personal is ever served from a saved copy.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { site } from './helpers.mjs';
let S, v, realPrepare;
before(async () => { S = await site(); v = S.visitor(); realPrepare = S.db.prepare; });
after(() => S.close());
const breakDB = () => { S.db.prepare = () => { throw new Error('D1 is down'); }; };
const fixDB = () => { S.db.prepare = realPrepare; };

test('saved copies are made while things work', async () => {
  await v.post('/api/log', { name: 'Faye', message: 'see you space cowboy', elapsed: 5000 });
  for (const p of ['/api/log', '/api/site', '/api/content/updates', '/api/ask']) assert.equal((await v.get(p)).status, 200, p);
});
test('during an outage, public data still loads from the saved copy', async () => {
  breakDB();
  try {
    const r = await v.get('/api/log');
    assert.equal(r.status, 200); assert.equal(r.headers.get('x-served-from'), 'saved-copy');
    assert.ok(r.json.entries.some(e => e.name === 'Faye'));
    assert.equal((await v.get('/api/site')).status, 200);
  } finally { fixDB(); }
});
test('during an outage, pages load with the "resting" note', async () => {
  await new Promise(r => setTimeout(r, 16000));  // the page check runs every 15 seconds
  breakDB();
  try {
    const r = await v.get('/');
    assert.equal(r.status, 200); assert.match(r.text, /class="outage-note"/);
  } finally { fixDB(); }
});
test('personal data is never served from a saved copy', async () => {
  breakDB();
  try {
    const r = await v.get('/api/gamenights');
    assert.notEqual(r.headers.get('x-served-from'), 'saved-copy');
    assert.notEqual((await v.post('/api/log', { name: 'X', message: 'during outage', elapsed: 5000 })).status, 200);
  } finally { fixDB(); }
});
