// DayWeaver Fitness (lib/dayweave-fit.js): one member's private tracker. Tries everything the other member could do to
// see it, count it, change it or be told about it, and checks the macro and barcode helpers.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { site } from './helpers.mjs';
import { weekStats, fromOff, cleanMeal, cleanLabel, FIT_KINDS, FIT_CAN, understandFit } from '../lib/dayweave-fit.js';
import { understand, CAN } from '../lib/dayweave-hooks.js';
import { installedRelease } from '../lib/dayweave-notify.js';

let S, A, him, her, himCookie, herCookie, himId, herId;
const cookieFrom = r => (r.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).filter(c => c.startsWith('dw_session=') && !c.endsWith('=')).join('; ');
const member = (n, cookie) => { const v = S.visitor(n); return { get: p => v.get(p, { Cookie: cookie }), post: (p, b) => v.post(p, b, { Cookie: cookie }) }; };
const KINDS = 'kinds=' + FIT_KINDS.join(',') + '&from=0000-01-01&to=9999-12-31';
// Match the test household’s default timezone, including evenings after UTC midnight.
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' }).format(new Date());

before(async () => {
  S = await site(); A = await S.admin();
  const join = async (n, name, email) => { const inv = await A.post('/api/admin/dayweave', { action: 'invite' }); const r = await S.visitor(n).post('/api/dw/join', { token: inv.json.path.split('=')[1], name, email, password: 'a long test password ' + n }); assert.equal(r.status, 200, r.text); return cookieFrom(r); };
  himCookie = await join(61, 'Him', 'him@example.com'); herCookie = await join(62, 'Her', 'her@example.com');
  him = member(61, himCookie); her = member(62, herCookie);
  himId = (await him.get('/api/dw/me')).json.me.id; herId = (await her.get('/api/dw/me')).json.me.id;
});
after(() => S.close());

test('off until the site owner turns it on for one member, from the dashboard only', async () => {
  assert.equal((await him.get('/api/dw/me')).json.me.fitness, undefined);
  assert.equal((await him.post('/api/dw/save', { kind: 'fitplan', item: { kcal: 2900 } })).status, 404, 'nobody has it yet');
  assert.equal((await S.visitor(70).post('/api/admin/dayweave', { action: 'fitness-owner', user: himId })).status, 401);
  assert.equal((await S.visitor(70).post('/api/admin/dayweave', { action: 'fitness-owner', user: himId }, { Cookie: himCookie })).status, 401, 'a DayWeaver sign-in is not the dashboard');
  assert.equal((await A.post('/api/admin/dayweave', { action: 'fitness-owner', user: 'nobody-like-this' })).status, 400);
  assert.equal((await A.post('/api/admin/dayweave', { action: 'fitness-owner', user: himId })).status, 200);
  assert.equal((await A.get('/api/admin/dayweave')).json.fitOwner, himId);
  assert.equal((await him.get('/api/dw/me')).json.me.fitness, true);
  const hers = (await her.get('/api/dw/me')).json;
  assert.ok(!('fitness' in hers.me), 'her own profile never mentions it');
  assert.ok(!JSON.stringify(hers).includes('fit'), 'nothing about it anywhere in her me');
});

let foodId, dayId, liftId;
test('the owner saves and reads his own records; one day and one plan each', async () => {
  const plan = await him.post('/api/dw/save', { kind: 'fitplan', item: { id: 'fitplan000001', kcal: 2900, p: 170, c: 330, f: 85, unit: 'lb', goal: 'muscle', admin: true } });
  assert.equal(plan.status, 200, plan.text); assert.ok(!('admin' in plan.json.item));
  assert.equal((await him.post('/api/dw/save', { kind: 'fitplan', item: { id: 'fitplan000002', kcal: 2000 } })).status, 409, 'only one plan');
  const day = await him.post('/api/dw/save', { kind: 'fitday', item: { id: 'fitday0000001', date: today, weight: 172.4, foods: [{ id: 'f1abcd', name: 'Protein shake <script>', kcal: 280, p: 50, c: 10, f: 4, qty: 1, slot: 'snack', src: 'saved' }, { name: '' }] } });
  assert.equal(day.status, 200, day.text); dayId = day.json.item.id;
  assert.equal(day.json.item.foods.length, 1); assert.ok(!day.json.item.foods[0].name.includes('<'), 'markup stripped');
  assert.equal((await him.post('/api/dw/save', { kind: 'fitday', item: { id: 'fitday0000002', date: today, foods: [] } })).status, 409, 'one record a day');
  const food = await him.post('/api/dw/save', { kind: 'fitfood', item: { id: 'fitfood000001', name: 'Greek yogurt', serving: '1 cup', kcal: 130, p: 23, c: 9, f: 0, barcode: '0123456789012' } });
  assert.equal(food.status, 200); foodId = food.json.item.id;
  const lift = await him.post('/api/dw/save', { kind: 'fitlift', item: { id: 'fitlift000001', date: today, name: 'Push', done: true, exercises: [{ name: 'Bench press', sets: [{ w: 185, r: 8, done: true }, { w: 185, r: 7, done: true }] }] } });
  assert.equal(lift.status, 200); liftId = lift.json.item.id;
  const r = (await him.get('/api/dw/data?' + KINDS)).json;
  assert.equal(r.fitday.length, 1); assert.equal(r.fitfood.length, 1); assert.equal(r.fitlift.length, 1); assert.equal(r.fitplan.length, 1);
});

test('the other member can’t see, count, find, change, delete or restore any of it', async () => {
  const seqBefore = (await her.get('/api/dw/sync?since=0')).json;
  const r = (await her.get('/api/dw/data?' + KINDS)).json;
  for (const k of FIT_KINDS) assert.deepEqual(r[k], [], k);
  // saves: her own (not hers to have) and his (by id)
  assert.equal((await her.post('/api/dw/save', { kind: 'fitday', item: { date: today, foods: [] } })).status, 404);
  assert.equal((await her.post('/api/dw/save', { kind: 'fitfood', item: { id: foodId, version: 1, name: 'Changed' } })).status, 404);
  assert.equal((await her.post('/api/dw/save', { kind: 'fitlift', item: { id: liftId, version: 1, date: today, exercises: [] } })).status, 404);
  // deletes are silently ignored
  assert.equal((await her.post('/api/dw/remove', { id: foodId })).status, 200);
  assert.equal((await him.get('/api/dw/data?' + KINDS)).json.fitfood.length, 1, 'still there');
  // sync: his saves never moved the counter she watches
  assert.ok(!(seqBefore.kinds || []).some(k => FIT_KINDS.includes(k)), 'no fitness kinds in sync');
  // search, history, trash, export
  for (const term of ['Greek', 'yogurt', 'Bench', 'Protein shake']) { const q = await her.get('/api/dw/search?q=' + encodeURIComponent(term)); assert.equal(q.status, 200); assert.deepEqual(q.json.results, [], term); }
  const act = await her.get('/api/dw/activity'); assert.equal(act.status, 200); assert.ok(!JSON.stringify(act.json).match(/yogurt|Bench|fitday|fitfood|fitlift/i), 'not in history');
  const exp = await her.get('/api/dw/export'); assert.equal(exp.status, 200); assert.ok(!/fitday|fitfood|fitlift|fitplan|fitroutine|yogurt|Bench press/i.test(exp.text), 'not in her export');
  assert.ok(!exp.text.includes('fitOwner'), 'the export doesn’t name who has it');
  // his own history doesn't log it either (history is shared between you two)
  assert.ok(!JSON.stringify((await him.get('/api/dw/activity')).json).match(/yogurt|Bench|fitday|fitfood|fitlift/i));
  // Recently deleted: delete one of his, she still sees nothing
  assert.equal((await him.post('/api/dw/save', { kind: 'fitfood', item: { id: 'fitfood000009', name: 'Old bar', kcal: 200 } })).status, 200);
  assert.equal((await him.post('/api/dw/remove', { id: 'fitfood000009' })).status, 200);
  const del = await her.get('/api/dw/deleted'); assert.equal(del.status, 200); assert.ok(!/Old bar|fitfood/.test(del.text));
  assert.equal((await her.post('/api/dw/restore', { id: 'fitfood000009' })).status, 404);
  // fitness routes
  for (const [p, b] of [['/api/dw/fit-barcode', { code: '0123456789012' }], ['/api/dw/fit-recipe', { recipeId: 'abcdefgh12' }], ['/api/dw/fit-coach', {}]]) assert.equal((await her.post(p, b)).status, 404, p);
  const fd = new FormData(); fd.append('image', new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'x.jpg'); fd.append('mode', 'meal');
  assert.equal((await fetch(S.url + '/api/dw/fit-read', { method: 'POST', headers: { Origin: S.url, Cookie: herCookie, 'x-fake-ip': '203.0.113.62' }, body: fd })).status, 404);
});

test('no fitness details in either inbox or shared release notes', async () => {
  for (const m of [him, her]) {
    const inbox = await m.get('/api/dw/inbox'); assert.equal(inbox.status, 200);
    assert.ok(!/fitness|workout|macro|yogurt|bench/i.test(inbox.text), 'nothing in the bell');
  }
  assert.equal(installedRelease, '5.0.1', 'shared release version');
  const v = JSON.parse(fs.readFileSync(new URL('../dist/dayweave/version.json', import.meta.url)));
  assert.equal(v.release, installedRelease);
  const refine = fs.readFileSync(new URL('../dist/dayweave/refine.js', import.meta.url), 'utf8');
  assert.ok(!/fitness|macro|workout/i.test(refine), 'release notes the other member reads say nothing about it');
});

test('diagnostics record counts leave it out for the other member, even as schedule admin', async () => {
  await A.post('/api/admin/dayweave', { action: 'schedule-admin', user: herId });
  const d = await her.post('/api/dw/diagnostics', { action: 'admin' });
  assert.equal(d.status, 200, d.text);
  assert.ok(!(d.json.tables || []).some(t => FIT_KINDS.includes(t.kind)));
  await A.post('/api/admin/dayweave', { action: 'schedule-admin', user: '' });
});

test('barcode: saved foods answer without a lookup; only the digits go to Open Food Facts', async () => {
  const keep = globalThis.fetch, asked = [];
  try {
    globalThis.fetch = async (u, o) => { const s = String(u); if (s.startsWith('https://world.openfoodfacts.org/')) { asked.push(s); return new Response(JSON.stringify({ status: 1, product: { product_name: 'Oats', brands: 'Acme, Other', serving_size: '40 g', nutriments: { 'energy-kcal_serving': 150, proteins_serving: 5, carbohydrates_serving: 27, fat_serving: 3 } } }), { status: 200 }); } return keep(u, o); };
    const saved = await him.post('/api/dw/fit-barcode', { code: '0123456789012' });
    assert.equal(saved.status, 200); assert.equal(saved.json.saved, true); assert.equal(asked.length, 0);
    const r = await him.post('/api/dw/fit-barcode', { code: '000111222333' });
    assert.equal(r.status, 200, r.text); assert.equal(r.json.food.name, 'Oats · Acme'); assert.equal(r.json.food.kcal, 150);
    assert.equal(asked.length, 1); assert.match(asked[0], /\/product\/000111222333\.json/);
    assert.equal((await him.post('/api/dw/fit-barcode', { code: '12ab' })).status, 400);
  } finally { globalThis.fetch = keep; }
});

test('photo reads: checked like other pictures, nothing saved; check-in works without AI', async () => {
  const keep = S.env.AI;
  try {
    S.env.AI = { run: async () => ({ response: 'Here: {"items":[{"name":"Chicken breast","portion":"6 oz","kcal":280,"p":52,"c":0,"f":6},{"name":"<b>Rice</b>","kcal":"bad"}]}' }) };
    const webp = fs.readFileSync(new URL('../dist/cat/photos/pluto-stare.webp', import.meta.url));
    const send = (bytes, type, mode) => { const fd = new FormData(); fd.append('image', new Blob([bytes], { type }), 'x'); fd.append('mode', mode); return fetch(S.url + '/api/dw/fit-read', { method: 'POST', headers: { Origin: S.url, Cookie: himCookie, 'x-fake-ip': '203.0.113.61' }, body: fd }).then(async r => ({ status: r.status, json: await r.json().catch(() => ({})) })); };
    assert.equal((await send(new TextEncoder().encode('<svg onload=alert(1)>'), 'image/svg+xml', 'meal')).status, 415);
    const before = (await him.get('/api/dw/data?' + KINDS)).json.fitday[0].foods.length;
    const r = await send(webp, 'image/webp', 'meal');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(r.json.items.map(x => [x.name, x.kcal, x.p]), [['Chicken breast', 280, 52], ['b Rice /b', 0, 0]], 'markup can’t survive (angle brackets become spaces)');
    assert.equal((await him.get('/api/dw/data?' + KINDS)).json.fitday[0].foods.length, before, 'reading saves nothing');
  } finally { S.env.AI = keep; }
  S.env.AI = undefined;
  try { const c = await him.post('/api/dw/fit-coach', {}); assert.equal(c.status, 200); assert.match(c.json.text, /logged 1 of 7 days/); assert.equal(c.json.stats.workouts, 1); }
  finally { S.env.AI = keep; }
});

test('turning it off hides it again, and keeps his records for when it comes back', async () => {
  await A.post('/api/admin/dayweave', { action: 'fitness-owner', user: '' });
  assert.equal((await him.get('/api/dw/me')).json.me.fitness, undefined);
  assert.deepEqual((await him.get('/api/dw/data?' + KINDS)).json.fitday, []);
  await A.post('/api/admin/dayweave', { action: 'fitness-owner', user: himId });
  assert.equal((await him.get('/api/dw/data?' + KINDS)).json.fitday.length, 1);
});

test('helpers: weekly numbers, Open Food Facts, AI answers cleaned', () => {
  const d = (n, foods, weight) => ({ date: new Date(Date.parse('2026-12-21T12:00:00Z') - n * 864e5).toISOString().slice(0, 10), foods, weight });
  const f = (kcal, p) => [{ kcal, p, c: 0, f: 0, qty: 1 }];
  const days = [d(0, f(3000, 180), 172), d(1, f(2800, 150), 172.4), d(2, f(2900, 175)), d(8, [], 171.2), d(9, [], 171)];
  const lifts = [{ date: '2026-12-10', exercises: [{ name: 'Bench press', sets: [{ w: 185, r: 6 }] }, { name: 'Squat', sets: [{ w: 225, r: 5 }] }] },
    { date: '2026-12-20', exercises: [{ name: 'Bench press', sets: [{ w: 185, r: 8, done: true }] }, { name: 'Squat', sets: [{ w: 225, r: 5, done: true }] }] }];
  const s = weekStats(days, lifts, { kcal: 2900, p: 170, unit: 'lb', goal: 'muscle' }, '2026-12-21');
  assert.equal(s.daysLogged, 3); assert.equal(s.avgKcal, 2900); assert.equal(s.proteinDays, 2); assert.equal(s.workouts, 1);
  assert.equal(s.weightChange, 1.1); assert.deepEqual(s.prs, ['Bench press']); assert.deepEqual(s.stalled, ['Squat']);
  assert.equal(fromOff({ product_name: 'X', nutriments: { 'energy-kcal_100g': 389, proteins_100g: 17 } }, '12345678').serving, '100 g');
  assert.equal(fromOff({ nutriments: {} }, '12345678'), null);
  assert.equal(cleanMeal({ items: [{ name: '' }, { name: 'Egg', kcal: 70, p: 6 }] }).length, 1);
  assert.equal(cleanLabel({ kcal: null }), null); assert.equal(cleanLabel({ name: 'Oats', serving: '40 g', kcal: '150', p: 5 }).kcal, 150);
});

test('progress photos: owner only, no camera data, keys never shown, files gone on delete', async () => {
  const webp = fs.readFileSync(new URL('../dist/cat/photos/pluto-stare.webp', import.meta.url));
  const send = (cookie, full = webp, pose = 'front') => { const fd = new FormData(); fd.append('full', new Blob([full], { type: 'image/webp' }), 'p.webp'); fd.append('thumb', new Blob([full], { type: 'image/webp' }), 't.webp'); fd.append('pose', pose); fd.append('date', today); return fetch(S.url + '/api/dw/fit-photo', { method: 'POST', headers: { Origin: S.url, Cookie: cookie, 'x-fake-ip': '203.0.113.61' }, body: fd }).then(async r => ({ status: r.status, json: await r.json().catch(() => ({})) })); };
  assert.equal((await send(herCookie)).status, 404, 'not hers to have');
  const exif = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, 0x45, 0x78, 0x69, 0x66, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xd9]);
  assert.equal((await send(himCookie, exif)).status, 400, 'camera/location data refused');
  const r = await send(himCookie, webp, 'side');
  assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.item.pose, 'side');
  assert.ok(!('rkey' in r.json.item) && !('tkey' in r.json.item));
  const id = r.json.item.id;
  const list = (await him.get('/api/dw/data?' + KINDS)).json.fitphoto; assert.equal(list.length, 1); assert.ok(!JSON.stringify(list).includes('private/'));
  assert.equal((await him.get('/api/dw/fit-photo?id=' + id)).status, 200);
  assert.equal((await her.get('/api/dw/fit-photo?id=' + id)).status, 404, 'she can’t open it even with the id');
  assert.equal((await her.get('/api/dw/photo?id=' + id)).status, 404, 'nor through the shared photo route');
  assert.deepEqual((await her.get('/api/dw/data?kinds=fitphoto,photo')).json.fitphoto, []);
  assert.equal((await him.post('/api/dw/save', { kind: 'fitphoto', item: { date: today } })).status, 400, 'only through the photo button');
  const keys = JSON.parse((await S.rawDb.prepare('SELECT data FROM dw_items WHERE id = ?').bind(id).first()).data);
  assert.equal((await him.post('/api/dw/remove', { id })).status, 200);
  assert.equal((await him.get('/api/dw/fit-photo?id=' + id)).status, 404);
  if (S.env.UPLOADS?.get) assert.equal(await S.env.UPLOADS.get(keys.rkey), null, 'file removed from storage');
  assert.equal((await S.rawDb.prepare('SELECT data FROM dw_items WHERE id = ?').bind(id).first()).data, '{}', 'details wiped');
});

test('deloads ride on the plan, and lifts remember a deload session', async () => {
  const p = (await him.get('/api/dw/data?' + KINDS)).json.fitplan[0];
  const r = await him.post('/api/dw/save', { kind: 'fitplan', item: { ...p, deloads: [{ name: 'Bench press', from: today }, { name: '', from: today }, { name: 'X', from: 'nope' }] } });
  assert.equal(r.status, 200, r.text); assert.deepEqual(r.json.item.deloads, [{ name: 'Bench press', from: today }]);
  const l = await him.post('/api/dw/save', { kind: 'fitlift', item: { id: 'fitlift000002', date: today, exercises: [{ name: 'Bench press', deload: true, sets: [{ w: 165, r: 7, done: true }] }] } });
  assert.equal(l.json.item.exercises[0].deload, true);
});

test('Siri: log food and weigh in, only on the owner’s key; listed only for him', async () => {
  for (const c of FIT_CAN) for (const x of c.say) assert.equal(understand(x)?.do, c.do, x);
  for (const c of CAN) for (const x of c.say) assert.ok(!understandFit(x.replace(/’/g, "'").toLowerCase()), 'never takes over: ' + x);
  assert.ok((await him.get('/api/dw/hook-keys')).json.can.some(c => c.do === 'fitlog'));
  assert.ok(!(await her.get('/api/dw/hook-keys')).json.can.some(c => /^fit/.test(c.do)), 'not on her Siri screen');
  const hk = (await him.post('/api/dw/hook-key-new', { name: 'His phone' })).json.key, sk = (await her.post('/api/dw/hook-key-new', { name: 'Her phone' })).json.key;
  const hook = (key, body) => fetch(S.url + '/api/dw/hook', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}`, 'x-fake-ip': '203.0.113.151' }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, json: await r.json() }));
  const r1 = await hook(hk, { do: 'say', text: 'log two greek yogurts' });
  assert.equal(r1.status, 200, JSON.stringify(r1.json)); assert.match(r1.json.say, /Logged 2 × Greek yogurt: 260 calories, 46 g protein/);
  const r2 = await hook(hk, { do: 'say', text: 'weigh in 173.2' }); assert.match(r2.json.say, /Saved 173.2 lb/);
  const r3 = await hook(hk, { do: 'say', text: 'log a unicorn steak' }); assert.match(r3.json.say, /couldn’t find/);
  for (const t of ['log a protein shake', 'weigh in 120']) { const x = await hook(sk, { do: 'say', text: t }); assert.equal(x.status, 400); assert.match(x.json.say, /didn’t catch/, 'for her it’s as if Fitness doesn’t exist'); }
  assert.equal((await hook(sk, { do: 'fitweigh', weight: 120 })).status, 400);
  const after = (await him.get('/api/dw/data?' + KINDS)).json.fitday;
  assert.ok(after.some(d => d.weight === 173.2)); assert.ok(!(await her.get('/api/dw/inbox')).text.includes('yogurt'));
});

test('targets from a goal: lean pace, safe floor, warnings, weekly adjust, portions (fitmath.js)', async () => {
  const vm = await import('node:vm'), ctx = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../dist/dayweave/fitmath.js', import.meta.url), 'utf8') + ';this.M=FitMath', ctx); const M = ctx.M;
  const t = '2026-12-21', ago = n => new Date(Date.parse(t + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  const base = { unit: 'lb', pace: 'lean', height: 170, age: 28, sex: 'm', kcal: 2300, p: 100, auto: true };
  // gaining toward 125 from 118, eating 2,100 and gaining 0.1 lb a week
  const days = Array.from({ length: 21 }, (_, i) => ({ date: ago(i), weight: i % 2 ? null : 118 - i * 0.1 / 7, foods: [{ kcal: 2100, qty: 1 }] }));
  const g = M.targets({ ...base, goalW: 125 }, days, t);
  assert.equal(g.dir, 'gain'); assert.equal(g.src, 'measured'); assert.ok(g.wk <= 0.4 && g.wk > 0.2, 'lean pace');
  assert.ok(g.kcal > g.maint && g.kcal - g.maint < 220, 'a small surplus'); assert.ok(g.weeks > 15 && g.weeks < 35);
  assert.equal(g.p, 100, '0.8 g per lb of the goal while gaining'); assert.ok(g.c > 0 && g.f > 0);
  const w = M.weekly({ ...base, goalW: 125 }, days, t); assert.ok(w.changed); assert.match(w.why, /went up 0\.1 lb a week on about 2,100 calories/);
  assert.equal(M.weekly({ ...base, goalW: 125, adjusted: ago(3) }, days, t), null, 'once a week');
  assert.equal(M.weekly({ ...base, goalW: 125, auto: false }, days, t), null, 'off when switched off');
  // losing toward 125 from 180: never below the floor, protein stays high
  const l = M.targets({ ...base, goalW: 125, pace: 'date', by: ago(-14) }, [{ date: t, weight: 180, foods: [] }], t);
  assert.equal(l.dir, 'lose'); assert.ok(l.kcal >= 1500); assert.ok(l.p >= 120); assert.ok(l.warn.some(x => /too fast/.test(x)));
  assert.ok(M.targets({ ...base, height: 190, goalW: 125 }, [{ date: t, weight: 150 }], t).warn.some(x => /healthy range/.test(x)));
  assert.equal(M.targets({ ...base, goalW: 126 }, [{ date: t, weight: 125.5 }], t).dir, 'maintain');
  assert.equal(M.targets({ ...base }, days, t), null, 'no goal, no targets');
  let p = { portions: [] }; p.portions = M.learn(p, 'Rice', 200, 300); p.portions = M.learn(p, 'rices', 200, 280);
  assert.equal(p.portions.length, 1); assert.ok(Math.abs(M.portion(p, 'Rice') - 1.45) < 0.01); assert.equal(M.portion(p, 'Chicken'), 1);
});

test('plan keeps the goal and body details; validators clamp them', async () => {
  const cur = (await him.get('/api/dw/data?' + KINDS)).json.fitplan[0];
  const r = await him.post('/api/dw/save', { kind: 'fitplan', item: { ...cur, goalW: 125, height: 172.7, age: 29, sex: 'x', pace: 'lean', auto: true, portions: [{ name: 'Rice', k: 99, n: 2 }], prev: { kcal: 2300, p: 100, c: 300, f: 70 }, why: 'Because <b>' } });
  assert.equal(r.status, 200, r.text);
  const it = r.json.item; assert.equal(it.goalW, 125); assert.equal(it.sex, 'm'); assert.equal(it.portions[0].k, 1, 'out-of-range factor reset'); assert.ok(!it.why.includes('<'));
});

test('Apple Health sync is gone: the action is not understood, even on his key', async () => {
  const hk = (await him.post('/api/dw/hook-key-new', { name: 'Old Health' })).json.key;
  const r = await fetch(S.url + '/api/dw/hook', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hk}`, 'x-fake-ip': '203.0.113.152' }, body: JSON.stringify({ do: 'health', steps: 9000 }) }).then(async r => ({ status: r.status, json: await r.json() }));
  assert.equal(r.status, 400);
});

test('photo uploads up to 3 MB get through the site’s size check (they were refused as “too big”)', async () => {
  const { tooBig } = await import('../functions/_middleware.js');
  const req = n => new Request('https://x.test/api/dw/fit-read', { method: 'POST', headers: { 'Content-Length': String(n) } });
  for (const path of ['/api/dw/fit-read', '/api/dw/fit-photo']) { assert.equal(tooBig(req(2.6 * 1024 * 1024), path), null, path); assert.equal(tooBig(req(4 * 1024 * 1024), path)?.status, 413, path); }
});

test('barcodes: short codes on cans expand; search by name and AI estimates (only for him)', async () => {
  const { codesFor, upcE } = await import('../lib/dayweave-fit.js');
  assert.equal(upcE('490440'), '049000000443', 'Coca-Cola short code');
  assert.deepEqual(codesFor('490440'), ['049000000443', '0049000000443']);
  assert.deepEqual(codesFor('0 12345 67890 5'), ['012345678905', '0012345678905']);
  assert.deepEqual(codesFor('123'), []);
  const keep = globalThis.fetch, keepAI = S.env.AI, asked = [];
  try {
    globalThis.fetch = async (u, o) => { const s = String(u); if (s.startsWith('https://api.nal.usda.gov/')) { asked.push(s); return new Response(JSON.stringify({ foods: [{ description: 'Beverages, carbonated, cola, regular', foodNutrients: [{ nutrientNumber: '208', value: 42, unitName: 'KCAL' }, { nutrientNumber: '205', value: 10.6 }], foodMeasures: [{ disseminationText: '1 can, 12 fl oz', gramWeight: 368, rank: 1 }] }] })); }
      if (s.startsWith('https://world.openfoodfacts.org/')) { asked.push(s);
      if (s.includes('/product/049000000443')) return new Response(JSON.stringify({ status: 1, product: { product_name: 'Coca-Cola mini', brands: 'Coca-Cola', serving_size: '7.5 fl oz', nutriments: { 'energy-kcal_serving': 90, proteins_serving: 0, carbohydrates_serving: 25, fat_serving: 0 } } }));
      if (s.includes('search.pl')) return new Response(JSON.stringify({ products: [{ code: '5449000000996', product_name: 'Coca-Cola', brands: 'Coca-Cola', serving_size: '330 ml', nutriments: { 'energy-kcal_serving': 139, carbohydrates_serving: 35 } }, { product_name: '' }] }));
      return new Response('{"status":0}', { status: 404 }); } return keep(u, o); };
    const b = await him.post('/api/dw/fit-barcode', { code: '490440' });
    assert.equal(b.status, 200, b.text); assert.equal(b.json.food.name, 'Coca-Cola mini · Coca-Cola'); assert.equal(b.json.food.kcal, 90);
    const q = await him.post('/api/dw/fit-search', { q: 'coca cola' });
    assert.equal(q.status, 200, q.text); assert.equal(q.json.foods.length, 2);
    assert.deepEqual([q.json.foods[0].src, q.json.foods[0].name, q.json.foods[0].serving, q.json.foods[0].kcal], ['usda', 'Beverages, carbonated, cola, regular', '1 can (368 g)', 155], 'USDA first, scaled to its usual portion');
    assert.equal(q.json.foods[1].kcal, 139); assert.ok(asked.some(u => u.startsWith('https://api.nal.usda.gov/') && u.includes('query=coca%20cola') && u.includes('api_key=DEMO_KEY')));
    assert.ok(asked.some(u => u.includes('search_terms=coca%20cola')), 'only the words typed are sent');
    assert.equal((await her.post('/api/dw/fit-search', { q: 'coca cola' })).status, 404);
    S.env.AI = { run: async () => ({ response: '{"name":"Grilled chicken breast","serving":"6 oz","kcal":280,"p":52,"c":0,"f":6}' }) };
    const g = await him.post('/api/dw/fit-guess', { text: 'chicken breast 6 oz' });
    assert.equal(g.status, 200, g.text); assert.equal(g.json.food.p, 52);
    assert.equal((await her.post('/api/dw/fit-guess', { text: 'chicken' })).status, 404);
  } finally { globalThis.fetch = keep; S.env.AI = keepAI; }
});

test('exercise library: nicknames, plurals, typos; calories from MET (fitex.js)', async () => {
  const vm = await import('node:vm'), ctx = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../dist/dayweave/fitex.js', import.meta.url), 'utf8') + ';this.X=FitEx', ctx); const X = ctx.X;
  const want = { 'db bench': 'Dumbbell bench press', RDLs: 'Romanian deadlift', 'skull crushers': 'Skull crusher', 'inclin dumbell press': 'Incline dumbbell press', OHP: 'Overhead press', 'lat raises': 'Lateral raise', squats: 'Back squat', 'bicep curls': 'Dumbbell curl', peloton: 'Cycling', 'farmers walk': 'Farmer’s carry' };
  for (const [t, n] of Object.entries(want)) assert.equal(X.find(t)?.name, n, t);
  assert.equal(X.find('something random'), null); assert.equal(X.find('chest'), null, 'a muscle is not an exercise');
  assert.ok(X.find('Running').cardio); assert.deepEqual([...X.find('Bench press').muscles], ['Chest', 'Triceps', 'Shoulders']);
  assert.equal(Math.round(X.burn(6, 80, 60)), 400, '(6 − 1) × 80 kg × 1 hour');
  const names = new Set(X.names); assert.equal(names.size, X.names.length, 'no duplicate names');
});

test('live barcode reader: EAN-13, UPC-A, EAN-8 and short UPC-E codes, either way up, with noise (fitscan.js)', async () => {
  const vm = await import('node:vm'), ctx = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../dist/dayweave/fitscan.js', import.meta.url), 'utf8') + ';this.S=FitScan', ctx); const S = ctx.S;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const row = (code, m, noise = 14, rev = false) => { const mods = []; let dark = true; for (const x of S.widths(code)) { for (let i = 0; i < x; i++) mods.push(dark); dark = !dark; }
    const out = new Uint8Array(1000); for (let i = 0; i < out.length; i++) { const k = Math.floor((i - 80) / m); out[i] = Math.max(0, Math.min(255, (k >= 0 && k < mods.length && mods[k] ? 35 : 215) + (rnd() - 0.5) * 2 * noise)); } return rev ? out.reverse() : out; };
  for (const [code, read] of [['5449000000996', '5449000000996'], ['0049000000443', '049000000443'], ['96385074', '96385074'], ['04252614', '04252614']])
    for (const m of [3.5, 6]) for (const rev of [false, true]) assert.ok(S.readLine(row(code, m, 14, rev)).includes(read), `${code} at ${m}px ${rev ? 'upside down' : ''}`);
  let wrong = 0; for (let t = 0; t < 200; t++) { const r = new Uint8Array(900); let v = 128; for (let i = 0; i < r.length; i++) { if (rnd() < 0.15) v = rnd() < 0.5 ? 30 : 220; r[i] = v; } wrong += S.readLine(r).length; }
  assert.equal(wrong, 0, 'random bars never read as a barcode');
  // a whole frame: votes across lines
  const W = 1000, H = 60, lum = new Uint8Array(W * H); for (let y = 0; y < H; y++) lum.set(row('5449000000996', 5), y * W);
  assert.equal(S.readFrame(lum, W, H), '5449000000996');
});

test('camera is allowed on DayWeaver pages only', async () => {
  const dw = await S.visitor(80).get('/dayweave/'), home = await S.visitor(80).get('/');
  assert.match(dw.headers.get('permissions-policy') || '', /camera=\(self\)/);
  assert.match(home.headers.get('permissions-policy') || '', /camera=\(\)/);
});

test('meal photos can ask one size question; sets keep “reps left”; water and supplements', async () => {
  const { cleanAsk } = await import('../lib/dayweave-fit.js');
  assert.deepEqual(cleanAsk({ ask: { item: 0, question: 'How much rice?', options: [{ label: '1 cup', factor: 1 }, { label: '2 cups', factor: 2 }, { label: 'x', factor: 99 }] } }, 2), { item: 0, question: 'How much rice?', options: [{ label: '1 cup', factor: 1 }, { label: '2 cups', factor: 2 }] });
  assert.equal(cleanAsk({ ask: { item: 5, question: 'q', options: [{ label: 'a', factor: 1 }, { label: 'b', factor: 2 }] } }, 2), null, 'item must exist');
  const l = await him.post('/api/dw/save', { kind: 'fitlift', item: { id: 'fitlift000003', date: today, exercises: [{ name: 'Bench press', sets: [{ w: 185, r: 8, done: true, rir: 2 }, { w: 185, r: 6, done: true, rir: 9 }, { w: 185, r: 6, rir: '' }] }] } });
  assert.deepEqual(l.json.item.exercises[0].sets.map(s => s.rir), [2, null, null], 'out of range is dropped, not guessed');
  const p = (await him.get('/api/dw/data?' + KINDS)).json.fitplan[0];
  assert.equal((await him.post('/api/dw/save', { kind: 'fitplan', item: { ...p, supps: [{ name: 'Creatine', dose: '5 g' }, { name: '' }], waterGoal: 100 } })).json.item.supps.length, 1);
  const hk = (await him.post('/api/dw/hook-key-new', { name: 'Gym' })).json.key, sk = (await her.post('/api/dw/hook-key-new', { name: 'Hers' })).json.key;
  const hook = (key, text) => fetch(S.url + '/api/dw/hook', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}`, 'x-fake-ip': '203.0.113.153' }, body: JSON.stringify({ do: 'say', text }) }).then(async r => ({ status: r.status, json: await r.json() }));
  assert.match((await hook(hk, 'took my creatine')).json.say, /Checked off Creatine/);
  assert.match((await hook(hk, 'drank 16 oz of water')).json.say, /Added 16 oz of water: 16 of 100 oz/);
  assert.match((await hook(hk, 'log 500 ml of water')).json.say, /Added 17 oz/);
  assert.match((await hook(hk, 'took my fish oil')).json.say, /isn’t on your supplement list/);
  for (const t of ['took my creatine', 'drank 16 oz of water']) assert.equal((await hook(sk, t)).status, 400, 'not for her');
  const d = (await him.get('/api/dw/data?' + KINDS)).json.fitday.find(x => x.date === today);
  assert.deepEqual(d.took, ['Creatine']); assert.equal(d.water, 33);
});

test('weekly report: the coach gets only the report’s numbers, kept to known fields', async () => {
  const keep = S.env.AI; let sent = '';
  try {
    S.env.AI = { run: async (m, o) => { sent = o.messages[0].content; return { response: 'Solid week: protein was close and your bench moved. Keep the plan and add the leg sets.' }; } };
    const r = await him.post('/api/dw/fit-coach', { stats: { logged: 6, kcal: 2700, protein: 160, proteinTarget: 170, workouts: 3, prs: ['Bench press', '<img src=x onerror=1>'], goal: 'gain', secret: 'my password', supplements: [{ name: 'Creatine', days: 7 }] }, next: ['Add 3–4 sets for Quads'] });
    assert.equal(r.status, 200, r.text); assert.match(r.json.text, /Solid week/);
    assert.ok(!sent.includes('my password'), 'unknown fields dropped'); assert.ok(!sent.includes('<img'), 'markup stripped'); assert.ok(sent.includes('Add 3–4 sets for Quads'));
    assert.equal((await her.post('/api/dw/fit-coach', { stats: { logged: 6 } })).status, 404);
  } finally { S.env.AI = keep; }
});

test('plate scan (several views in one picture) and restaurant menus: read once, nothing saved, only for him', async () => {
  const { cleanMenu } = await import('../lib/dayweave-fit.js');
  assert.deepEqual(cleanMenu({ dishes: [{ name: 'Salmon bowl', kcal: 720, p: 45, swaps: ['Dressing on the side', 'Double protein', 'third'] }, { name: 'salmon bowl', kcal: 700 }, { name: 'Water', kcal: 0 }] }).map(d => [d.name, d.swaps.length]), [['Salmon bowl', 2]]);
  const keep = S.env.AI; let prompt = '';
  try {
    const webp = fs.readFileSync(new URL('../dist/cat/photos/pluto-stare.webp', import.meta.url));
    const send = (cookie, mode) => { const fd = new FormData(); fd.append('image', new Blob([webp], { type: 'image/webp' }), 'x'); fd.append('mode', mode); return fetch(S.url + '/api/dw/fit-read', { method: 'POST', headers: { Origin: S.url, Cookie: cookie, 'x-fake-ip': '203.0.113.61' }, body: fd }).then(async r => ({ status: r.status, json: await r.json().catch(() => ({})) })); };
    S.env.AI = { run: async (m, o) => { prompt = JSON.stringify(o.messages); return { response: prompt.includes('restaurant menu') ? '{"dishes":[{"name":"Grilled chicken plate","section":"Mains","price":"$15","kcal":650,"p":55,"c":50,"f":22,"swaps":["Sauce on the side"]},{"name":"Fettuccine Alfredo","kcal":1400,"p":40,"c":120,"f":80}]}' : '{"items":[{"name":"Steak","portion":"8 oz","kcal":560,"p":60,"c":0,"f":34}],"ask":{"item":0,"question":"How thick was it?","options":[{"label":"1 inch","factor":1},{"label":"2 inches","factor":1.8}]}}' }; } };
    const plate = await send(himCookie, 'plate');
    assert.equal(plate.status, 200, JSON.stringify(plate.json)); assert.match(prompt, /several angles/); assert.equal(plate.json.items[0].name, 'Steak'); assert.equal(plate.json.ask.options[1].factor, 1.8);
    const menu = await send(himCookie, 'menu');
    assert.equal(menu.status, 200, JSON.stringify(menu.json)); assert.deepEqual(menu.json.dishes.map(d => d.name), ['Grilled chicken plate', 'Fettuccine Alfredo']); assert.equal(menu.json.dishes[0].swaps[0], 'Sauce on the side');
    assert.equal((await send(herCookie, 'menu')).status, 404);
    assert.ok(!(await him.get('/api/dw/data?' + KINDS)).text.includes('Fettuccine'), 'reading a menu saves nothing');
  } finally { S.env.AI = keep; }
});

test('weekly schedule: routines keep their days, optional flag, timed and each-side sets', async () => {
  const r = await him.post('/api/dw/save', { kind: 'fitroutine', item: { name: 'Push and Core', days: [1, 4, 4, 9, 'x'], optional: 1, exercises: [{ name: 'Plank', sets: 2, reps: '30-60', unit: 'secs', each: false }, { name: 'Dead bug', sets: 2, reps: '10', each: 1 }, { name: 'Push-up', sets: 3, reps: 'max', unit: 'minutes' }] } });
  assert.equal(r.status, 200); const it = r.json.item;
  assert.deepEqual(it.days, [1, 4], 'only real weekdays, once each'); assert.equal(it.optional, true);
  assert.deepEqual(it.exercises.map(e => [e.unit, e.each]), [['secs', false], ['reps', true], ['reps', false]]);
  assert.ok(!(await her.get('/api/dw/data?' + KINDS)).text.includes('Push and Core'), 'her account never sees his routines');
});

test('plan import: a printed plan with steps and tips between exercises becomes one routine per day (fitness.js)', async () => {
  const vm = await import('node:vm'), ctx = { console, document: {}, navigator: {}, window: {}, ACT: {}, P: new Proxy({}, { get: () => () => {} }), ico: () => '', esc: String, setTimeout, clearTimeout, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) }; ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of ['fitex', 'fitmath']) vm.runInContext(fs.readFileSync(new URL(`../dist/dayweave/${f}.js`, import.meta.url), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(new URL('../dist/dayweave/fitness.js', import.meta.url), 'utf8') + ';this.F=Fitness', ctx); const F = ctx.F;
  const plan = ['At Home Workout Plan', 'Choose a weight that lets you complete the rep range. For 3 × 8–12, do three sets of 8 to 12 repetitions.',
    'Monday Push and Core', 'Chest, shoulders, and triceps. Complete the strength exercises, then the core block.', 'Push Ups', '3 sets to near failure',
    '1. Start on your hands and knees. Place your hands slightly wider than your shoulders.', 'Stop with about 1–2 clean reps left.',
    'Dumbbell Floor Press', '3 × 8–12', 'Monday core', 'Dead Bugs', '2 × 10 each side', 'Plank', '2 × 30–60 seconds',
    'Tuesday Pull and Core', 'Bent Over Dumbbell Rows', '3 × 8–12', 'Saturday Optional Arms and Shoulders', 'This session is optional. Use the same technique as during the week.',
    'Dumbbell Bicep Curls', '3 × 10–12', 'Sunday Rest and Weekly Progress', 'No strength training or scheduled core. Easy walking is fine.'].join('\n');
  const J = x => JSON.parse(JSON.stringify(x)), out = J(F.parsePlan(plan));
  assert.deepEqual(out.map(r => [r.name, [...r.days], r.optional]), [['Push and Core', [1], false], ['Pull and Core', [2], false], ['Arms and Shoulders', [6], true]], 'the "Monday core" heading stays in Monday; rest day dropped');
  assert.deepEqual(out[0].exercises.map(e => F.rx(e)), ['3 × near failure', '3 × 8-12', '2 × 10 each side', '2 × 30-60 sec']);
  assert.deepEqual(out[0].exercises.map(e => e.name), ['Push-up', 'Dumbbell floor press', 'Dead bug', 'Plank']);
  assert.equal(out[1].exercises[0].name, 'Bent-over dumbbell row', 'a dumbbell row is not a barbell row');
  const inline = J(F.parsePlan('Mon/Thu - Push: Bench 4x8, Lateral raises 3x15\nDay 2: Squat 5x5; RDL 3 sets of 10\nWalk 1x20 min'));
  assert.deepEqual(inline.map(r => [r.name, [...r.days], r.exercises.length]), [['Push', [1, 4], 2], ['Day 2', [], 3]]);
  assert.equal(inline[1].exercises[2].reps, '1200', 'minutes become seconds');
  assert.deepEqual(J(F.parsePlan('Just some notes.\nNothing here')), []);
  const how = J(F.parsePlan('Monday Push\nPush Ups\n3 sets to near failure\n1. Start on your hands and knees, then extend your legs so you\nare supported by your hands and toes.\n2. Keep a straight line.\nStop with about 1-2 clean reps left.\nOptional activity\nChoose one: a walk or gentle mobility. Skip it if tired.'))[0].exercises[0];
  assert.deepEqual(how.how, ['Start on your hands and knees, then extend your legs so you are supported by your hands and toes.', 'Keep a straight line.'], 'numbered steps, wrapped lines joined');
  assert.equal(how.tip, 'Stop with about 1-2 clean reps left.', 'the sentence after the steps is the tip; a new heading ends it');
  const saved = (await him.post('/api/dw/save', { kind: 'fitroutine', item: { name: 'Steps', exercises: [{ name: 'Push-up', how: ['One <b>', '', ...Array(12).fill('x'.repeat(400))], tip: 'Tip <script>' }] } })).json.item.exercises[0];
  assert.equal(saved.how.length, 8); assert.equal(saved.how[0], 'One b'); assert.equal(saved.how[1].length, 220); assert.equal(saved.tip, 'Tip script');
});
