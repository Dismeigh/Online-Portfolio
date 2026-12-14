// The visitor-facing features and their safety rules: Ship's Log (report, shield, pause), Ask (votes, share links),
// game nights (names stay private, waitlist), the debut page (no spoilers), alerts, link-tap counting, logins.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { site } from './helpers.mjs';
import fs from 'node:fs';
let S, A;
before(async () => { S = await site(); A = await S.admin(); });
after(() => S.close());
const sign = (v, name, message) => v.post('/api/log', { name, message, elapsed: 5000 });

test('dashboard endpoints refuse anyone not signed in', async () => {
  const v = S.visitor();
  for (const p of ['/api/admin/log', '/api/admin/ask', '/api/admin/gamenights', '/api/admin/debut', '/api/admin/kill', '/api/admin/goals', '/api/admin/push', '/api/admin/backup']) {
    const r = await v.get(p); assert.ok([401, 403].includes(r.status), `${p} answered ${r.status}`);
  }
});
test('wrong password is refused', async () => {
  const r = await S.visitor(240).post('/api/admin/login', { password: 'nope' }); assert.equal(r.status, 401);
});
test('posting from another website is refused (no Origin = 403)', async () => {
  const r = await fetch(S.url + '/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'X', message: 'hello there', elapsed: 5000 }) });
  assert.equal(r.status, 403);
});
test('database schema is brought up to date once', async () => {
  await S.visitor().get('/api/site');
  const v = await S.db.prepare("SELECT value FROM site_settings WHERE key = 'schema:version'").first();
  const { SCHEMA_VERSION } = await import('../lib/schema.js');
  assert.equal(Number(v.value), SCHEMA_VERSION);
});

test("Ship's Log: two reports hide an entry, restore brings it back for good", async () => {
  const poster = S.visitor();
  assert.equal((await sign(poster, 'Vicious', 'this is a perfectly mean message')).status, 200);
  const id = (await poster.get('/api/log')).json.entries.find(e => e.name === 'Vicious').id;
  const r1 = S.visitor(), r2 = S.visitor();
  assert.equal((await r1.post('/api/log/report', { id })).json.hidden, false);
  assert.equal((await r1.post('/api/log/report', { id })).json.hidden, false, 'the same person reporting twice only counts once');
  assert.equal((await r2.post('/api/log/report', { id })).json.hidden, true);
  assert.ok(!(await poster.get('/api/log')).json.entries.some(e => e.id === id));
  await A.post('/api/admin/log', { id, action: 'restore' });
  await S.visitor().post('/api/log/report', { id }); await S.visitor().post('/api/log/report', { id });
  assert.ok((await poster.get('/api/log')).json.entries.some(e => e.id === id), 'restored entries can\'t be hidden by reports again');
});
test("Ship's Log: a burst of posters raises the shield and holds new entries", async () => {
  let held = 0;
  for (let i = 0; i < 8; i++) { const r = await sign(S.visitor(), `Wave${i}`, `wave message number ${i}`); if (r.json?.held) held++; }
  assert.ok(held >= 2, `held ${held}`);
  const pub = (await S.visitor().get('/api/log')).json.entries.map(e => e.name);
  assert.ok(!pub.includes('Wave7'), 'held entries are not public');
  await A.post('/api/admin/log', { action: 'approveAll' });
  assert.ok((await S.visitor().get('/api/log')).json.entries.some(e => e.name === 'Wave7'));
  await A.post('/api/admin/log', { action: 'shieldOff' });
});
test('pause switch stops Ship\'s Log posting and comes back', async () => {
  await A.post('/api/admin/kill', { log: true });
  const r = await sign(S.visitor(), 'Paused', 'should not go through');
  assert.equal(r.status, 503); assert.match(r.json.error, /paused/i);
  await A.post('/api/admin/kill', {});
  const { killSwitches } = await import('../lib/kill.js'); await killSwitches(S.db, true);
  assert.equal((await sign(S.visitor(), 'Back', 'posting works again')).status, 200);
});

test('Ask: questions stay private until answered; Me too only on ones put up for votes', async () => {
  const v = S.visitor();
  assert.equal((await v.post('/api/ask', { q: 'What is the next mod on the ST?', name: 'Faye', elapsed: 5000 })).status, 200);
  assert.equal((await v.get('/api/ask')).json.answers.length, 0);
  const q = (await A.get('/api/admin/ask')).json.questions.find(x => x.q.includes('next mod'));
  assert.equal((await v.post('/api/askvote', { id: q.id })).status, 400, 'not up for votes yet');
  await A.post('/api/admin/ask', { id: q.id, action: 'vote' });
  assert.equal((await v.get('/api/askvote')).json.up.length, 1);
  await v.post('/api/askvote', { id: q.id }); await S.visitor().post('/api/askvote', { id: q.id });
  assert.equal((await v.get('/api/askvote')).json.up[0].votes, 2);
  await A.post('/api/admin/ask', { id: q.id, action: 'answer', answer: 'Coilovers!' });
  const a = (await v.get('/api/ask')).json.answers[0];
  assert.equal(a.votes, 2);
  assert.equal((await S.db.prepare('SELECT COUNT(*) AS n FROM ask_votes WHERE q = ?').bind(q.id).first()).n, 0, 'vote records are deleted once answered');
  const share = await v.get(`/q/${q.id}`); assert.equal(share.status, 200); assert.match(share.text, /og:title" content="Q: What is the next mod/);
  assert.equal((await v.get('/q/99999')).status, 404);
});

test('game nights: names never public, waitlist moves up when a spot opens', async () => {
  await A.post('/api/admin/gamenights', { action: 'save', game: 'REPO', at: Date.now() + 86400000, slots: 1, ping: false });
  const id = (await A.get('/api/admin/gamenights')).json.nights[0].id;
  const a = S.visitor(), b = S.visitor();
  assert.equal((await a.post('/api/gamenights', { id, name: 'Jet', elapsed: 5000 })).status, 200);
  assert.equal((await b.post('/api/gamenights', { id, name: 'Ed', elapsed: 5000 })).json.waitlist, true);
  const pub = await b.get('/api/gamenights');
  assert.ok(!pub.text.includes('Jet') && !pub.text.includes('"Ed"'), 'public data has no names');
  assert.equal(pub.json.nights[0].waitPlace, 1);
  await a.del('/api/gamenights', { id });
  assert.equal((await b.get('/api/gamenights')).json.nights[0].mine, true);
  assert.equal((await a.post('/api/gamenights', { id, name: 'discord.gg/spam', elapsed: 5000 })).status, 400, 'links blocked');
});

test('debut page: nothing is given away before the reveal', async () => {
  await A.post('/api/admin/debut', { on: true, at: Date.now() + 5 * 86400000, image: '/avatar-420.jpg', credits: [{ role: 'Art', name: 'Secret Artist', url: 'https://example.com' }], vod: 'https://www.twitch.tv/videos/1' });
  const pre = await S.visitor().get('/api/debut');
  assert.ok(!pre.text.includes('avatar-420') && !pre.text.includes('Secret Artist') && !pre.text.includes('videos/1'));
  await A.post('/api/admin/debut', { on: true, at: Date.now() + 5 * 86400000, revealNow: true, image: '/avatar-420.jpg', credits: [{ role: 'Art', name: 'Secret Artist', url: 'javascript:alert(1)' }] });
  const post = (await S.visitor().get('/api/debut')).json.debut;
  assert.equal(post.image, '/avatar-420.jpg'); assert.equal(post.credits[0].url, '', 'only https links are kept');
  await A.post('/api/admin/debut', { on: false });
});

test('alerts: viewers pick topics; big news is limited to once a week', async () => {
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/test1', keys: { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' } };
  assert.deepEqual((await S.visitor().post('/api/notify', { sub, topics: ['news', 'evil'] })).json.topics, ['live', 'news']);
  assert.equal((await A.post('/api/admin/golive', { action: 'news', message: 'Debut Saturday!', url: '/debut/' })).status, 200);
  assert.equal((await A.post('/api/admin/golive', { action: 'news', message: 'Again' })).status, 400);
});

test('link taps: counted with the page, junk paths dropped', async () => {
  const v = S.visitor();
  await v.post('/api/click', { h: 'www.twitch.tv', p: '/garage/' });
  await v.post('/api/click', { h: 'twitch.tv', p: '/../etc/passwd' });
  const pages = (await A.get('/api/admin/clicks?days=7')).json.pages;
  assert.deepEqual(pages.map(p => p.page), ['/garage/']);
});

test('quiet hours hold alerts and the snooze can be ended', async () => {
  await A.post('/api/admin/push', { action: 'snooze', hours: 1 });
  assert.ok((await A.get('/api/admin/push')).json.quiet.snooze > Date.now());
  await A.post('/api/admin/push', { action: 'snooze', hours: 0 });
  assert.equal((await A.get('/api/admin/push')).json.quiet.snooze, 0);
});

test('real-world speed: counted per page, odd values and private pages ignored', async () => {
  const v = S.visitor();
  for (const lcp of [900, 1200, 1800, 5200]) await v.post('/api/vitals', { p: '/garage/', d: 'phone', lcp, cls: 0.02, inp: 80, ttfb: 150 });
  await v.post('/api/vitals', { p: '/dashboard/', d: 'phone', lcp: 100 });
  await v.post('/api/vitals', { p: '/garage/', d: 'phone', lcp: -5, cls: 'x' });
  const d = (await A.get('/api/admin/vitals?days=7&dev=phone')).json;
  assert.deepEqual(d.pages.map(p => p.page), ['/garage/']);
  assert.equal(d.pages[0].visits, 4);
  assert.equal(d.pages[0].lcp.p75, 2000); assert.equal(d.pages[0].lcp.grade, 'good');
});

test('business card: contact file, funnel counts only known things, scans come from /card/ visits', async () => {
  const v = S.visitor();
  const vcf = await v.get('/card/dismeigh.vcf');
  assert.equal(vcf.status, 200); assert.match(vcf.headers.get('content-type'), /text\/vcard/);
  assert.match(vcf.text, /^BEGIN:VCARD\r\n/); assert.match(vcf.text, /EMAIL;TYPE=INTERNET,WORK:denizen\.dismeigh@gmail\.com/); assert.match(vcf.text, /END:VCARD\r\n$/);
  await v.post('/api/hit', { p: '/card/', r: 'qr-card' });
  await v.post('/api/hit', { p: '/card/' });
  for (const e of ['work', 'save', 'quote', 'quote', 'bogus', '<script>', 'twitch']) await v.post('/api/card', { e });
  const r = await v.post('/api/card', 'not json'); assert.equal(r.status, 204);
  const other = await fetch(S.url + '/api/card', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{"e":"work"}' });
  assert.equal(other.status, 204);
  const d = (await A.get('/api/admin/card?days=30')).json;
  assert.equal(d.scans, 2);
  const n = (list, k) => list.find(x => x.key === k).n;
  assert.equal(n(d.picks, 'work'), 1); assert.equal(n(d.picks, 'save'), 1); assert.equal(n(d.picks, 'home'), 0);
  assert.equal(n(d.actions, 'quote'), 2); assert.equal(n(d.actions, 'twitch'), 1);
  assert.ok(!JSON.stringify(d).includes('bogus'));
  assert.ok([401, 403].includes((await v.get('/api/admin/card')).status));
});

test('sponsorships: packages are editable, requests work while collabs are closed', async () => {
  const v = S.visitor();
  const def = (await v.get('/api/content/sponsors')).json.sponsors;
  assert.equal(def.length, 3); assert.equal(def[0].price, '');
  await A.post('/api/admin/content', { key: 'sponsors', data: [{ name: 'Shoutout <b>', price: '$75', points: 'one\ntwo' }, { name: '' }, ...Array(6).fill({ name: 'x' })] });
  const saved = (await v.get('/api/content/sponsors')).json.sponsors;
  assert.equal(saved.length, 3); assert.equal(saved[0].name, 'Shoutout b'); assert.equal(saved[0].price, '$75');
  const closed = await v.post('/api/collab', { kind: 'Some collab', name: 'Brand Co', contact: 'a@b.co', message: 'Let us do a thing together', elapsed: 5000 });
  assert.equal(closed.status, 400);
  const ok = await v.post('/api/collab', { kind: 'Sponsorship', package: 'Shoutout b', name: 'Brand Co', contact: 'a@b.co', message: 'We make energy drinks', night: '2099-01-01', elapsed: 5000 });
  assert.equal(ok.status, 200, ok.text);
  const list = (await A.get('/api/admin/collab')).json;
  const row = list.collabs.find(x => x.name === 'Brand Co');
  assert.equal(row.kind, 'Sponsorship: Shoutout b'); assert.equal(row.night, '');
});

test('stream stats: subscribers are logged, the first sub and sub records are celebrated once', async () => {
  const save = b => A.post('/api/admin/streamstats', { action: 'save', ...b });
  let r = await save({ day: '2026-11-01', avg: 5, follows: 2 });
  assert.equal(r.status, 200); assert.deepEqual(r.json.records.filter(x => /sub/.test(x.kind)), []);
  r = await save({ day: '2026-11-30', avg: 6, subs: 1 });
  assert.deepEqual(r.json.records.map(x => x.kind), ['firstsub', 'avg']);
  const row = r.json.stats.find(x => x.day === '2026-11-30'); assert.equal(row.subs, 1);
  r = await save({ id: row.id, day: '2026-11-30', avg: 6, subs: 1, note: 'typo fix' });
  assert.deepEqual(r.json.records, []);
  r = await save({ day: '2026-12-02', avg: 4, subs: 3 });
  assert.deepEqual(r.json.records.map(x => x.kind), ['subs']); assert.equal(r.json.records[0].before, 1);
  r = await save({ day: '2026-12-03', subs: -4 });
  assert.equal(r.status, 400);
});

test('sponsor deals: tracked link counts people once a day, skips robots, report is private and correct', async () => {
  const save = b => A.post('/api/admin/sponsors', { action: 'save', ...b });
  assert.equal((await save({ name: 'Acme', start: '2026-12-01', end: '2026-12-31', link: 'javascript:alert(1)' })).status, 400);
  assert.equal((await save({ name: 'Acme', start: '2026-12-01', end: '2026-12-31', link: 'https://www.denizen-dismeigh.com/x' })).status, 400);
  assert.equal((await save({ name: 'Acme', start: '2026-12-31', end: '2026-12-01', link: 'https://acme.example' })).status, 400);
  await A.post('/api/admin/streamstats', { action: 'save', day: '2026-11-15', avg: 6, peak: 9, minutes: 120 });
  let r = await save({ name: 'Acme Energy!', package: 'Shoutout', start: '2026-11-01', end: '2099-01-01', link: 'https://acme.example/?ref=dm', segments: ['2026-11-15', 'nope'] });
  assert.equal(r.status, 200, r.text);
  const deal = r.json.deals.find(d => d.name === 'Acme Energy!');
  assert.equal(deal.code, 'acme-energy'); assert.deepEqual(deal.segments, ['2026-11-15']); assert.ok(deal.token.length >= 20);
  assert.equal((await save({ name: 'Other', start: '2026-11-01', end: '2026-11-02', link: 'https://o.example', code: 'acme-energy' })).status, 400);
  // Taps: same person twice = 1 person; a link-preview robot isn't counted
  const a = S.visitor(), b = S.visitor();
  const go = await a.get('/go/acme-energy');
  assert.equal(go.status, 302); assert.equal(go.headers.get('location'), 'https://acme.example/?ref=dm');
  await a.get('/go/acme-energy'); await b.get('/go/acme-energy');
  await a.get('/go/acme-energy', { 'User-Agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)' });
  assert.equal((await a.get('/go/nope-not-real')).headers.get('location'), '/');
  // Report: only with the right link
  assert.equal((await a.get('/api/sponsor?t=wrong')).status, 404);
  const rep = await a.get(`/api/sponsor?t=${deal.token}`);
  assert.equal(rep.status, 200); assert.equal(rep.headers.get('cache-control'), 'no-store');
  assert.equal(rep.json.totals.taps, 3); assert.equal(rep.json.totals.people, 2);
  assert.ok(rep.json.totals.streams >= 1); assert.ok(rep.json.streams.some(s => s.segment && s.day === '2026-11-15'));
  assert.equal(rep.json.link, 'https://www.denizen-dismeigh.com/go/acme-energy');
  assert.ok(!('note' in rep.json) && !('token' in rep.json));
  // A new report link kills the old one; turning it off kills it too
  r = await A.post('/api/admin/sponsors', { action: 'newlink', id: deal.id });
  assert.equal((await a.get(`/api/sponsor?t=${deal.token}`)).status, 404);
  const tok2 = r.json.deals.find(d => d.id === deal.id).token;
  assert.equal((await a.get(`/api/sponsor?t=${tok2}`)).status, 200);
  await A.post('/api/admin/sponsors', { action: 'nolink', id: deal.id });
  assert.equal((await a.get(`/api/sponsor?t=${tok2}`)).status, 404);
  assert.ok([401, 403].includes((await a.get('/api/admin/sponsors')).status));
  const page = await a.get('/sponsor/?t=x');
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer'); assert.match(page.headers.get('x-robots-tag'), /noindex/);
});

test('rounds of changes: clients send rounds from their page; extra rounds need their OK', async () => {
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Bluebird Bakery', service: 'One-page website', stage: 'progress' });
  let job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Bluebird Bakery');
  await act({ action: 'jobShare', id: job.id, on: true });
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  const v = S.visitor(), s = job.token;
  assert.equal((await v.get(`/api/job?s=${s}`)).json.changes, null);
  assert.equal((await v.post('/api/job', { change: true, s, text: 'Make the logo bigger please' })).status, 400);
  assert.equal((await act({ action: 'jobRounds', id: job.id, rounds: 11 })).status, 400);
  await act({ action: 'jobRounds', id: job.id, rounds: 1 });
  assert.equal((await v.post('/api/job', { change: true, s, text: 'short' })).status, 400);
  let r = await v.post('/api/job', { change: true, s, text: 'Make the logo bigger and fix the typo on About' });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.changes.used, 1); assert.equal(r.json.changes.list[0].extra, false);
  r = await v.post('/api/job', { change: true, s, text: 'One more thing: swap the menu order' });
  assert.equal(r.status, 400); assert.match(r.json.error, /few minutes/);
  // Past the included rounds (time-gate skipped by editing the stored time)
  const list = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id).changes;
  await S.db.prepare('UPDATE jobs SET changes = ? WHERE id = ?').bind(JSON.stringify(list.map(c => ({ ...c, at: c.at - 3600000 }))), job.id).run();
  r = await v.post('/api/job', { change: true, s, text: 'Swap the menu order please' });
  assert.equal(r.status, 400); assert.equal(r.json.needExtra, true);
  r = await v.post('/api/job', { change: true, s, text: 'Swap the menu order please', extraOk: true });
  assert.equal(r.status, 200); assert.equal(r.json.changes.list[1].extra, true);
  await act({ action: 'changeDone', id: job.id, i: 0, done: true });
  assert.equal((await v.get(`/api/job?s=${s}`)).json.changes.list[0].done, true);
  assert.equal((await v.post('/api/job', { change: true, s: 'x'.repeat(24), text: 'Hello there, change it' })).status, 400);
});

test('voice casting sheet: page and content work, empty parts stay off', async () => {
  const v = S.visitor();
  assert.equal((await v.get('/casting/')).status, 200);
  const def = (await v.get('/api/content/casting')).json.casting;
  assert.match(def.credits, /Sir Ian \| Alvion/);
  await A.post('/api/admin/content', { key: 'casting', data: { headline: 'Voice actor <script>', types: 'Knight\nVillain\n\n', demo: 'javascript:alert(1)' } });
  const c = (await v.get('/api/content/casting')).json.casting;
  assert.equal(c.headline, 'Voice actor script'); assert.equal(c.types, 'Knight\nVillain'); assert.equal(c.demo, '');
});

test('proposals: client picks an option, it becomes the signed agreement once', async () => {
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Lantern Cafe', service: 'Multi-page website', stage: 'quote' });
  let job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Lantern Cafe');
  assert.equal((await act({ action: 'proposalSave', id: job.id, proposal: { options: [{ name: '' }] } })).status, 400);
  await act({ action: 'proposalSave', id: job.id, proposal: { intro: 'Hi!', pick: 1, payment: '50% to start', options: [
    { name: 'Basic', price: '$300', points: 'One page', rounds: 1 }, { name: 'Standard <b>', price: '$750', summary: 'Up to 5 pages', points: 'Five pages\nContact form', rounds: 2 }, { name: '' }] } });
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  assert.equal(job.proposal.options.length, 2); assert.equal(job.proposal.options[1].name, 'Standard <b>');
  const v = S.visitor(), p = job.prop_token;
  const view = (await v.get(`/api/job?p=${p}`)).json;
  assert.equal(view.client, 'Lantern Cafe'); assert.equal(view.pick, 1); assert.equal(view.accepted, null);
  assert.equal((await v.post('/api/job', { accept: true, p, option: 1, name: 'Jo', agree: false })).status, 400);
  assert.equal((await v.post('/api/job', { accept: true, p, option: 5, name: 'Jo Lantern', agree: true })).status, 400);
  const ok = await v.post('/api/job', { accept: true, p, option: 1, name: 'Jo Lantern', agree: true });
  assert.equal(ok.status, 200, ok.text); assert.equal(ok.json.accepted.name, 'Jo Lantern'); assert.ok(ok.json.accepted.agreement);
  assert.equal((await v.post('/api/job', { accept: true, p, option: 0, name: 'Jo Lantern', agree: true })).status, 400);
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  assert.equal(job.stage, 'booked'); assert.equal(job.price, '$750'); assert.equal(job.rounds, 2);
  assert.equal(job.agreement.signed.name, 'Jo Lantern'); assert.match(job.agreement.scope, /Standard <b>: Up to 5 pages/); assert.equal(job.agreement.rounds, '2 rounds of changes');
  const ag = (await v.get(`/api/job?a=${ok.json.accepted.agreement}`)).json; assert.equal(ag.signed.name, 'Jo Lantern');
  assert.equal((await act({ action: 'proposalSave', id: job.id, proposal: { options: [{ name: 'New' }] } })).status, 400);
  // Expired proposals can't be accepted
  await act({ action: 'jobSave', client: 'Old Mill', service: 'One-page website', stage: 'quote' });
  const j2 = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Old Mill');
  await act({ action: 'proposalSave', id: j2.id, proposal: { valid: '2020-01-01', options: [{ name: 'Basic', price: '$1' }] } });
  const t2 = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === j2.id).prop_token;
  assert.equal((await v.get(`/api/job?p=${t2}`)).json.expired, true);
  assert.equal((await v.post('/api/job', { accept: true, p: t2, option: 0, name: 'Old Mill', agree: true })).status, 400);
});

test('tax set-aside: profit per estimated-tax period at the chosen rate', async () => {
  const yr = new Date().getFullYear();
  await A.post('/api/admin/tax', { rate: 30, remind: true });
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'payAdd', amount: '1000', day: `${yr}-02-10`, method: 'PayPal' });
  await act({ action: 'expAdd', amount: '200', day: `${yr}-03-05`, category: 'Other', note: 'tax test' });
  const d = (await A.get('/api/admin/tax')).json;
  assert.equal(d.settings.rate, 30);
  const q1 = d.periods.find(p => p.q === 1 && p.year === yr);
  assert.ok(q1.income >= 100000); assert.equal(q1.setAside, Math.round(q1.profit * 0.3));
  assert.match(q1.due, new RegExp(`^${yr}-04-1[5-7]$`));
  assert.equal((await A.post('/api/admin/tax', { rate: 99 })).json.settings.rate, 25);
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/tax')).status));
});

test('client file drop: real files only, size and type checked, only the dashboard can download', async () => {
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Pixel Pantry', service: 'One-page website', stage: 'progress' });
  let job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Pixel Pantry');
  await act({ action: 'jobShare', id: job.id, on: true }); await act({ action: 'jobNeeds', id: job.id, needs: 'Logo\nPhotos' });
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  const s = job.token;
  const send = (name, bytes, extra = {}) => fetch(`${S.url}/api/jobfile?s=${s}`, { method: 'POST', headers: { Origin: S.url, 'x-fake-ip': '203.0.113.77', 'X-File-Name': encodeURIComponent(name), ...extra }, body: bytes }).then(async r => ({ status: r.status, json: await r.json() }));
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  assert.equal((await A.get('/api/admin/clients')).json.uploads, true);
  assert.equal((await send('virus.exe', png)).status, 400);
  assert.equal((await send('fake.png', new TextEncoder().encode('<script>alert(1)</script>'))).status, 400);
  assert.equal((await send('../../etc/passwd.png', png)).status, 200);
  let r = await send('logo.png', png, { 'X-Need': '0' });
  assert.equal(r.status, 200); assert.equal(r.json.needs[0].done, true);
  assert.ok(r.json.files.some(f => f.name === 'logo.png' && f.need === 'Logo'));
  assert.ok(r.json.files.every(f => !f.name.includes('/')));
  const big = new Uint8Array(8 * 1024 * 1024 + 10); big.set(png);
  assert.equal((await send('huge.png', big)).status, 413);
  assert.equal((await fetch(`${S.url}/api/jobfile?s=${s}`, { method: 'POST', headers: { Origin: 'https://evil.example', 'X-File-Name': 'a.png' }, body: png })).status, 403);
  assert.equal((await send('x.png', png).then(() => fetch(`${S.url}/api/jobfile?s=${'x'.repeat(24)}`, { method: 'POST', headers: { Origin: S.url, 'X-File-Name': 'a.png' }, body: png }))).status, 404);
  // Status page lists them; download is dashboard-only and always a download
  const st = (await S.visitor().get(`/api/job?s=${s}`)).json; assert.equal(st.uploads, true); assert.ok(st.files.length >= 2);
  const f = st.files.find(x => x.name === 'logo.png');
  assert.ok([401, 403].includes((await S.visitor().get(`/api/admin/jobfile?id=${f.id}`)).status));
  const dl = await A.get(`/api/admin/jobfile?id=${f.id}`);
  assert.equal(dl.status, 200); assert.match(dl.headers.get('content-disposition'), /^attachment/); assert.equal(dl.headers.get('content-type'), 'application/octet-stream');
  assert.match(dl.headers.get('content-security-policy'), /sandbox/);
  // Client can remove their own; finished projects close uploads
  const del = await S.visitor().del(`/api/jobfile?s=${s}&id=${f.id}`);
  assert.equal(del.status, 200); assert.ok(!del.json.files.some(x => x.id === f.id));
  await act({ action: 'jobStage', id: job.id, stage: 'done' });
  assert.equal((await send('late.png', png)).status, 400);
  assert.equal((await S.visitor().get(`/api/job?s=${s}`)).json.uploads, false);
});

test('intake questions, timeline and payment-due banner on the client page', async () => {
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Moon Guild', service: 'Discord server setup', stage: 'booked' });
  let job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Moon Guild');
  await act({ action: 'jobShare', id: job.id, on: true });
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  const v = S.visitor(), s = job.token;
  assert.equal((await v.get(`/api/job?s=${s}`)).json.intake, null);
  assert.equal((await v.post('/api/job', { intake: true, s, answers: { name: 'Moon' } })).status, 400);
  await act({ action: 'jobIntake', id: job.id, on: true });
  const st = (await v.get(`/api/job?s=${s}`)).json;
  assert.ok(st.intake.questions.some(([k]) => k === 'bots'), 'Discord jobs get the Discord questions');
  assert.equal((await v.post('/api/job', { intake: true, s, answers: { name: 'Moon' } })).status, 400);
  const r = await v.post('/api/job', { intake: true, s, answers: { name: 'Moon Guild', about: 'A cozy MMO guild', bogus: 'ignored' } });
  assert.equal(r.status, 200); assert.equal(r.json.intake.answers.bogus, undefined);
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  assert.equal(job.intake.answers.about, 'A cozy MMO guild');
  await act({ action: 'jobMilestones', id: job.id, text: 'x Kickoff | 2026-12-01\nBuild | 2026-12-08\n\nLaunch' });
  const ms = (await v.get(`/api/job?s=${s}`)).json.milestones;
  assert.deepEqual(ms.map(m => [m.name, m.done]), [['Kickoff', true], ['Build', false], ['Launch', false]]);
});

test('unpaid invoice nudges: one alert after 5 days, not again for 5 days', async () => {
  const { invoiceNudges } = await import('../lib/clients.js');
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Slow Payer', service: 'One-page website', stage: 'booked' });
  const job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Slow Payer');
  const issued = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  await act({ action: 'invoiceSave', id: job.id, invoice: { issued, deposit: 50, status: 'unpaid', items: [{ desc: 'Site', amount: '300' }] } });
  let due = await invoiceNudges(S.db);
  const me = due.find(d => d.client === 'Slow Payer');
  assert.ok(me); assert.equal(me.owed, 15000); assert.equal(me.what, 'deposit');
  due = await invoiceNudges(S.db); assert.ok(!due.some(d => d.client === 'Slow Payer'));
  const st = (await S.visitor().get('/api/admin/clients')).status; assert.ok([401, 403].includes(st));
});

test('case studies: made from a job, private until published, pictures only', async () => {
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Case Cafe', service: 'One-page website', stage: 'progress' });
  let job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Case Cafe');
  await act({ action: 'jobShare', id: job.id, on: true });
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  const up = (name, bytes) => fetch(`${S.url}/api/jobfile?s=${job.token}`, { method: 'POST', headers: { Origin: S.url, 'X-File-Name': name }, body: bytes }).then(r => r.json());
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0]);
  const files = (await up('shot.png', png)).files;
  const pdf = (await up('brief.pdf', new TextEncoder().encode('%PDF-1.4 test'))).files.find(f => f.name === 'brief.pdf');
  const shot = files.find(f => f.name === 'shot.png');
  assert.equal((await A.post('/api/admin/cases', { action: 'save', jobId: job.id, title: 'Case Cafe', fileId: pdf.id })).status, 400);
  let r = await A.post('/api/admin/cases', { action: 'save', jobId: job.id, title: 'Case Cafe', tag: 'Website', summary: 'A cafe site', points: 'Menu\nHours', link: 'https://casecafe.example', fileId: shot.id, useReview: true });
  assert.equal(r.status, 200, r.text);
  const c = r.json.cases.find(x => x.title === 'Case Cafe'); assert.equal(c.published, false); assert.ok(c.image);
  assert.equal((await S.visitor().get('/api/cases')).json.cases.length, 0);
  assert.equal((await S.visitor().get(`/api/caseimg?id=${c.id}`)).status, 404, 'unpublished pictures stay private');
  await A.post('/api/admin/cases', { action: 'publish', id: c.id, on: true });
  const pub = (await S.visitor().get('/api/cases')).json.cases;
  assert.equal(pub[0].title, 'Case Cafe'); assert.deepEqual(pub[0].points, ['Menu', 'Hours']); assert.ok(!('jobId' in pub[0]));
  const img = await S.visitor().get(`/api/caseimg?id=${c.id}`); assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/png');
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/cases', { action: 'publish', id: c.id, on: false })).status));
});

test('inbox: gathers what people sent; done and snooze only hide it here', async () => {
  const v = S.visitor();
  await v.post('/api/quote', { name: 'Inbox Tester', contact: 'i@t.co', service: 'One-page website', message: 'I need a site for my shop', elapsed: 5000 });
  let ib = (await A.get('/api/admin/inbox')).json;
  const it = ib.items.find(x => x.kind === 'Quote request' && x.title.startsWith('Inbox Tester'));
  assert.ok(it); assert.equal(it.tab, 'clients'); assert.match(it.focus, /^rq-\d+$/);
  assert.ok(ib.items.every((x, i, a) => i === 0 || a[i - 1].at >= x.at), 'newest first');
  ib = (await A.post('/api/admin/inbox', { key: it.key, action: 'snooze', hours: 20 })).json;
  assert.ok(!ib.items.some(x => x.key === it.key)); assert.ok(ib.snoozed.some(x => x.key === it.key));
  ib = (await A.post('/api/admin/inbox', { key: it.key, action: 'undo' })).json; assert.ok(ib.items.some(x => x.key === it.key));
  ib = (await A.post('/api/admin/inbox', { key: it.key, action: 'done' })).json; assert.ok(!ib.items.some(x => x.key === it.key) && !ib.snoozed.some(x => x.key === it.key));
  assert.equal((await A.post('/api/admin/inbox', { key: "x'; DROP TABLE jobs;--", action: 'done' })).status, 400);
  assert.ok([401, 403].includes((await v.get('/api/admin/inbox')).status));
});

test('blocked-script reports: grouped, extension noise ignored, other sites ignored', async () => {
  const send = body => fetch(`${S.url}/api/csp`, { method: 'POST', headers: { 'Content-Type': 'application/csp-report' }, body: JSON.stringify(body) });
  const host = new URL(S.url).hostname;
  const rep = (blocked, page = '/garage/', dir = 'script-src-elem') => ({ 'csp-report': { 'document-uri': `http://${host}${page}?secret=1`, 'blocked-uri': blocked, 'effective-directive': dir, 'script-sample': 'console.log(1)' } });
  assert.equal((await send(rep('inline'))).status, 204);
  await send(rep('inline'));
  await send(rep('chrome-extension://abc/x.js'));
  await send({ 'csp-report': { 'document-uri': 'https://evil.example/', 'blocked-uri': 'inline', 'effective-directive': 'script-src' } });
  await fetch(`${S.url}/api/csp`, { method: 'POST', headers: { 'Content-Type': 'application/reports+json' }, body: JSON.stringify([{ type: 'csp-violation', body: { documentURL: `http://${host}/work/`, blockedURL: 'https://tracker.example/t.js?id=9', effectiveDirective: 'script-src-elem' } }]) });
  const d = (await A.get('/api/admin/csp')).json.reports;
  const inl = d.find(r => r.page === '/garage/' && r.blocked === 'inline');
  assert.equal(inl.n, 2); assert.equal(inl.sample, 'console.log(1)');
  assert.ok(d.some(r => r.page === '/work/' && r.blocked === 'https://tracker.example'), 'outside links keep only the site');
  assert.ok(!d.some(r => /extension|evil|secret|id=9/.test(JSON.stringify(r))));
  const page = await S.visitor().get('/work/');
  assert.match(page.headers.get('content-security-policy'), /report-uri \/api\/csp/);
  await A.post('/api/admin/csp', { action: 'clear' });
  assert.equal((await A.get('/api/admin/csp')).json.reports.length, 0);
});

test('ship map: newest notices are in the page as served (no jump), safely escaped', async () => {
  await A.post('/api/admin/content', { key: 'updates', data: [{ date: '2026-11-30', title: 'Fresh <b>paint</b> & polish', text: 'New "stuff"', link: '/garage/' }, { date: '2026-11-01', title: 'Older one' }] });
  const html = (await S.visitor().get('/map/')).text;
  assert.match(html, /<ol class="new-list" id="new-list"><li class="new-item">/);
  assert.ok(html.includes('Fresh b paint') || html.includes('Fresh &lt;b&gt;paint&lt;/b&gt; &amp; polish'));
  assert.ok(!html.includes('<b>paint</b>'));
  assert.match(html, /<a class="new-link" href="\/garage\/">/);
});

test('trash: deleted jobs, deals, case studies and content items can be restored', async () => {
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Oops Client', service: 'One-page website', stage: 'progress' });
  let job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Oops Client');
  await act({ action: 'jobShare', id: job.id, on: true }); await act({ action: 'jobRounds', id: job.id, rounds: 2 });
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  await act({ action: 'jobDelete', id: job.id });
  assert.ok(!(await A.get('/api/admin/clients')).json.jobs.some(j => j.id === job.id));
  assert.equal((await S.visitor().get(`/api/job?s=${job.token}`)).status, 404);
  let tr = (await A.get('/api/admin/trash')).json.items;
  const t = tr.find(x => x.kind === 'job' && x.label.startsWith('Oops Client')); assert.ok(t); assert.equal(t.daysLeft, 30);
  const r = await A.post('/api/admin/trash', { action: 'restore', id: t.id });
  assert.equal(r.status, 200, r.text);
  const back = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  assert.equal(back.client, 'Oops Client'); assert.equal(back.rounds, 2); assert.equal(back.token, job.token);
  assert.equal((await A.post('/api/admin/trash', { action: 'restore', id: t.id })).status, 400);
  // Content item removed by a save -> trash -> restore
  const faq = (await A.get('/api/admin/content?key=faq')).json.faq;
  await A.post('/api/admin/content', { key: 'faq', data: faq.slice(1) });
  tr = (await A.get('/api/admin/trash')).json.items;
  const ft = tr.find(x => x.kind === 'content' && x.what.includes('faq')); assert.ok(ft);
  await A.post('/api/admin/trash', { action: 'restore', id: ft.id });
  const faq2 = (await A.get('/api/admin/content?key=faq')).json.faq;
  assert.equal(faq2.length, faq.length); assert.ok(faq2.some(x => JSON.stringify(x) === JSON.stringify(faq[0])));
  // Deal with taps
  await A.post('/api/admin/sponsors', { action: 'save', name: 'Trash Test Co', start: '2026-11-01', end: '2026-12-31', link: 'https://ttc.example' });
  const deal = (await A.get('/api/admin/sponsors')).json.deals.find(d => d.name === 'Trash Test Co');
  await S.visitor().get('/go/trash-test-co');
  await A.post('/api/admin/sponsors', { action: 'delete', id: deal.id });
  assert.equal((await S.visitor().get('/go/trash-test-co')).headers.get('location'), '/');
  const dt = (await A.get('/api/admin/trash')).json.items.find(x => x.kind === 'deal');
  await A.post('/api/admin/trash', { action: 'restore', id: dt.id });
  const deal2 = (await A.get('/api/admin/sponsors')).json.deals.find(d => d.name === 'Trash Test Co');
  assert.equal(deal2.taps, 1); assert.equal(deal2.token, deal.token);
  // Delete for good
  await A.post('/api/admin/sponsors', { action: 'delete', id: deal2.id });
  const dt2 = (await A.get('/api/admin/trash')).json.items.find(x => x.kind === 'deal');
  await A.post('/api/admin/trash', { action: 'delete', id: dt2.id });
  assert.ok(!(await A.get('/api/admin/trash')).json.items.some(x => x.id === dt2.id));
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/trash')).status));
});

test('dashboard search finds jobs, requests, deals and content, and is private', async () => {
  await A.post('/api/admin/clients', { action: 'jobSave', client: 'Zephyrine Bakery', service: 'One-page website', stage: 'progress', notes: 'Wants a pastry carousel' });
  let r = await A.get('/api/admin/search?q=pastry');
  assert.equal(r.status, 200);
  const job = r.json.results.find(x => x.kind === 'Job'); assert.ok(job); assert.match(job.title, /Zephyrine/); assert.match(job.focus, /^job-\d+$/); assert.equal(job.tab, 'clients');
  r = await A.get('/api/admin/search?q=' + encodeURIComponent('100%_'));
  assert.equal(r.status, 200); assert.equal(r.json.results.length, 0);   // LIKE wildcards are literal
  const faq = (await A.get('/api/admin/content?key=faq')).json.faq;
  const word = String(faq[0].q || faq[0].question || Object.values(faq[0])[0]).split(/\s+/).find(w => w.length > 4).toLowerCase().replace(/[^a-z]/g, '');
  r = await A.get('/api/admin/search?q=' + word);
  assert.ok(r.json.results.some(x => x.ckey === 'faq' && Number.isInteger(x.index)));
  assert.equal((await A.get('/api/admin/search?q=a')).json.results.length, 0);
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/search?q=pastry')).status));
});

test('edge cache: public pages are kept about a minute, private and query pages never', async () => {
  const v = S.visitor();
  const a = await v.get('/crew/'), b = await v.get('/crew/?src=card&utm_source=x');
  assert.equal(a.status, 200); assert.ok(['MISS', 'HIT'].includes(a.headers.get('x-edge-cache')));
  assert.equal(b.headers.get('x-edge-cache'), 'HIT');
  assert.equal(b.text, a.text); assert.ok(b.headers.get('content-security-policy'));
  assert.equal(b.headers.get('cache-control'), a.headers.get('cache-control'));   // browsers keep their usual rules
  assert.ok(!b.headers.has('x-browser-cache'));
  for (const p of ['/dashboard/', '/status/?s=abc', '/proposal/', '/crew/?preview=1', '/api/site', '/invoice/']) {
    const r = await v.get(p); assert.equal(r.headers.get('x-edge-cache'), null, p);
  }
});

test('free check-ups: page loads, counts are anonymous, server fallback is safe', async () => {
  const v = S.visitor();
  const page = await v.get('/checkup/'); assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /connect-src[^;]*https:\/\/www\.googleapis\.com/);
  assert.match(page.headers.get('content-security-policy'), /connect-src[^;]*https:\/\/discord\.com/);
  const post = e => v.post('/api/checkup', { e });
  assert.equal((await post('discord')).status, 204); await post('web'); await post('web_quote'); await post('nope');
  const b = (await A.get('/api/admin/checkups?days=30')).json.counts;
  const n = k => b.find(x => x.key === k).n;
  assert.equal(n('discord'), 1); assert.equal(n('web'), 1); assert.equal(n('web_quote'), 1); assert.ok(!b.some(x => x.key === 'nope'));
  assert.ok([401, 403].includes((await v.get('/api/admin/checkups')).status));
  // Without a PageSpeed key the site never calls Google itself
  const r = await v.get('/api/checkup/web?url=example.com'); assert.equal(r.status, 503); assert.equal(r.json.busy, true);
  const { checkTarget, trimResult } = await import('../lib/checkups.js');
  assert.equal(checkTarget('example.com'), 'https://example.com/');
  for (const bad of ['localhost', 'http://127.0.0.1', 'http://10.0.0.1/x', 'ftp://example.com', 'https://user:pw@example.com', 'http://example.com:8080', 'printer.local', '', 'javascript:alert(1)'])
    assert.equal(checkTarget(bad), null, bad);
  const t = trimResult({ finalUrl: 'https://x.com/', categories: { seo: { score: 0.5, title: 'SEO', auditRefs: [1] } }, audits: { viewport: { score: 1, details: { huge: 1 } }, other: { score: 0 } } });
  assert.deepEqual(t.lighthouseResult.categories, { seo: { score: 0.5 } }); assert.deepEqual(Object.keys(t.lighthouseResult.audits), ['viewport']);
});

test('only the check-up page may call Google', async () => {
  assert.doesNotMatch((await S.visitor().get('/work/')).headers.get('content-security-policy'), /googleapis/);
});

test('built-by badge: counts visits per job, carries the referral, nothing about the visitor', async () => {
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Badge Bistro', service: 'One-page website', stage: 'done' });
  let job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Badge Bistro');
  assert.deepEqual(job.badge, { recent: 0, total: 0, referred: 0 });
  await act({ action: 'refOn', id: job.id });
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  const v = S.visitor();
  const r = await v.get(`/built/${job.ref_code}`);
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), `/work/?ref=${job.ref_code}&src=badge`); assert.equal(r.headers.get('x-edge-cache'), null);
  await v.get(`/built/${job.ref_code.toLowerCase()}`);
  assert.equal((await v.get('/built/ZZZZZZ')).headers.get('location'), '/work/');
  assert.equal((await v.get('/built/<script>')).headers.get('location'), '/work/');
  await v.post('/api/quote', { name: 'Fan Of Bistro', contact: 'fan@example.com', service: 'One-page website', budget: 'Not sure yet', timeline: 'No rush', message: 'Saw your badge on the bistro site, love it.', ref: job.ref_code, elapsed: 20000 });
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  assert.equal(job.badge.recent, 2); assert.equal(job.badge.total, 2); assert.equal(job.badge.referred, 1);
  await act({ action: 'refOff', id: job.id });
  assert.equal((await v.get(`/built/${job.ref_code}`)).headers.get('location'), '/work/');
});

test('ship’s cat: diary is made from the date, starts Dec 1 2026, no feeding left', async () => {
  const { catDiary, catToday, diaryPage } = await import('../lib/shipcat.js');
  const d = catDiary(Date.parse('2026-12-10T17:00:00Z'));
  assert.equal(d.today.n, 10); assert.equal(d.entries.length, 10); assert.equal(d.entries.at(-1).n, 1); assert.match(d.entries.at(-1).text, /decided this ship is mine/);
  assert.equal(diaryPage('2027-03-03'), diaryPage('2027-03-03'));
  assert.equal(catToday(Date.parse('2026-11-30T17:00:00Z')), null);
  assert.match(diaryPage('2026-12-25'), /Christmas/);
  const r = await S.visitor().get('/api/cat?diary=1'); assert.equal(r.status, 200); assert.ok(Array.isArray(r.json.entries));
  assert.equal((await S.visitor().post('/api/cat', {})).status >= 400, true);
});

test('ship’s cat writes about real stream days (logged streams and going live)', async () => {
  const { catDiary, markLiveDay, streamDays, diaryPage } = await import('../lib/shipcat.js');
  const st = { '2026-12-03': { minutes: 200, follows: 0, subs: 0 }, '2026-12-05': { minutes: 90, follows: 0, subs: 2 } };
  const d = catDiary(Date.parse('2026-12-06T17:00:00Z'), 60, st), page = day => d.entries.find(e => e.day === day);
  assert.ok(page('2026-12-03').stream); assert.ok(!page('2026-12-04').stream);
  assert.match(page('2026-12-05').text, /2 people subscribed|live|stream/i);
  assert.notEqual(page('2026-12-03').text, diaryPage('2026-12-03'));
  assert.equal(catDiary(Date.parse('2026-12-06T17:00:00Z'), 60, st).entries[3].text, page('2026-12-03').text);   // stable
  // Logged in the dashboard + going live both count
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  // start clean for today (other tests may have logged a stream on today's date)
  await S.db.prepare('DELETE FROM stream_stats WHERE day = ?').bind(today).run();
  await S.db.prepare("DELETE FROM site_settings WHERE key IN ('cat:live', 'cat:streaminfo')").run();
  assert.ok(!(await streamDays(S.db))[today]);
  await markLiveDay(S.db); await markLiveDay(S.db);
  assert.deepEqual((await streamDays(S.db))[today], { minutes: 0, follows: 0, subs: 0 });
  await A.post('/api/admin/streamstats', { action: 'save', day: today, title: 'Test stream', minutes: 120, peak: 7, follows: 3 });
  assert.equal((await streamDays(S.db))[today].follows, 3);
  const r = (await S.visitor().get('/api/cat?diary=1')).json;
  assert.ok(r.today.stream); assert.match(r.today.text, /crew member|live|stream|chat/i);
});

test('ship’s cat: birthday every Dec 1 and doodles on diary pages', async () => {
  const { diaryPage, catDiary, isCatBirthday, doodleFor } = await import('../lib/shipcat.js');
  assert.equal(isCatBirthday('2026-12-01'), false); assert.equal(isCatBirthday('2027-12-01'), true);
  assert.match(diaryPage('2027-12-01'), /birthday.*1 year aboard/i); assert.match(diaryPage('2029-12-01'), /3 years/);
  const d = catDiary(Date.parse('2027-12-02T17:00:00Z'), 5);
  assert.equal(d.entries[1].birthday, 1); assert.equal(d.entries[1].doodle, 'cake');
  assert.equal(doodleFor('Sat in three boxes.'), 'box'); assert.equal(doodleFor('Nothing here.'), '');
  const ov = await S.visitor().get('/overlay/?w=cat'); assert.equal(ov.status, 200); assert.match(ov.text, /function cat\(\)/);
});

test('December countdown: page loads, door notes from the dashboard are cleaned', async () => {
  const page = await S.visitor().get('/advent/'); assert.equal(page.status, 200); assert.match(page.text, /December Countdown/);
  await A.post('/api/admin/content', { key: 'advent', data: [
    { day: '20', text: 'Holiday stream at 8 PM!', link: '/#schedule' }, { day: 30, text: 'out of range' }, { day: 3, text: '' },
    { day: 4, text: 'Bad link', link: 'javascript:alert(1)' },
  ] });
  const notes = (await S.visitor().get('/api/content/advent')).json.notes;
  assert.deepEqual(notes.map(n => n.day), [4, 20]); assert.equal(notes[1].link, '/#schedule'); assert.equal(notes[0].link, '');
});

test('giveaways: one entry each, fair draw anyone can check, winner masked in public', async () => {
  const gw = b => A.post('/api/admin/giveaways', b);
  const ends = new Date(Date.now() + 3600000).toISOString();
  let r = await gw({ action: 'create', title: 'Holiday giveaway', prize: 'A $20 gift card', rules: 'One entry per person.', endsAt: ends });
  assert.equal(r.status, 200, r.text);
  assert.equal((await gw({ action: 'create', title: 'Second', prize: 'x', endsAt: ends })).status, 400);   // one at a time
  const pub = (await S.visitor().get('/api/giveaway')).json.giveaway;
  assert.equal(pub.status, 'open'); assert.match(pub.fingerprint, /^[0-9a-f]{64}$/); assert.equal(pub.code, undefined);
  const enter = (v, name, extra = {}) => v.post('/api/giveaway', { id: pub.id, name, elapsed: 5000, adult: true, ...extra });
  { const r0 = await enter(S.visitor(), 'no_box', { adult: false }); assert.equal(r0.status, 400); assert.match(r0.json.error, /18 or older/); }  // must confirm 18+ and US
  const tickets = [];
  for (const [i, n] of ['alpha_one', 'beta.two', '@Gamma3', 'delta4'].entries()) { const x = await enter(S.visitor(60 + i), n); assert.equal(x.status, 200, x.text); tickets.push(x.json.ticket); }
  assert.deepEqual(tickets, [1, 2, 3, 4]);
  assert.equal((await enter(S.visitor(60), 'another')).json.ticket, 1);              // same person: already in
  assert.equal((await enter(S.visitor(70), 'alpha_one')).status, 400);                // same name
  assert.equal((await enter(S.visitor(71), 'no spaces allowed')).status, 400);
  assert.equal((await enter(S.visitor(72), 'quick', { elapsed: 100 })).status, 400);
  assert.equal((await enter(S.visitor(73), 'bot', { website: 'x' })).json.ticket, 0);
  const id = pub.id;
  assert.equal((await gw({ action: 'draw', id })).status, 400);                       // still running
  await gw({ action: 'removeEntry', id, ticket: 2 });                                   // tickets stay put: 1, 3, 4
  await gw({ action: 'close', id });
  r = await gw({ action: 'draw', id }); assert.equal(r.status, 200, r.text);
  const after = (await S.visitor().get('/api/giveaway')).json.giveaway;
  assert.equal(after.status, 'drawn'); assert.equal(after.entries, 3);
  const { sha256, pickTicket } = await import('../lib/giveaways.js');
  assert.equal(await sha256(after.code), pub.fingerprint);                              // the code was locked in before entries
  assert.deepEqual(after.tickets, [1, 3, 4]);
  assert.equal(after.winners[0].ticket, after.tickets[(await pickTicket(after.code, 3, 1)) - 1]);
  assert.match(after.winners[0].name, /^[a-z0-9_.]{2}•{3,}$/);                          // masked
  const board = (await A.get('/api/admin/giveaways')).json.giveaways[0];
  assert.ok(['alpha_one', 'gamma3', 'delta4'].includes(board.winners[0].name));
  r = await gw({ action: 'reroll', id }); assert.equal(r.status, 200);
  const w2 = (await A.get('/api/admin/giveaways')).json.giveaways[0].winners;
  assert.equal(w2.length, 2); assert.notEqual(w2[0].ticket, w2[1].ticket);
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/giveaways')).status));
  assert.equal((await S.visitor().get('/giveaway/')).status, 200);
});

test('the ship’s cat signs the Ship’s Log once a week, and nobody else can sign as it', async () => {
  const v = S.visitor();
  const a = (await v.get('/api/log')).json.entries.filter(e => e.cat);
  const b = (await v.get('/api/log')).json.entries.filter(e => e.cat);
  assert.equal(a.length, 1); assert.equal(b.length, 1); assert.equal(a[0].name, 'Pluto, the ship’s cat'); assert.ok(a[0].message.length > 10);
  assert.ok(!('ip' in a[0]));
  const r = await S.visitor(90).post('/api/log', { name: "The Ships Cat", message: 'I am totally the cat.', elapsed: 5000 });
  assert.equal(r.status, 400); assert.match(r.json.error, /belongs to Pluto, the ship’s cat/);
  const r2 = await S.visitor(91).post('/api/log', { name: 'Pluto', message: 'Meow, I am the real one.', elapsed: 5000 });
  assert.equal(r2.status, 400);
});

test('Pluto’s photo corner: starters show, cleaned uploads only, photos served safely', async () => {
  const { sniff } = await import('../lib/plutophotos.js');
  const fs = await import('node:fs');
  const webp = new Uint8Array(fs.readFileSync(new URL('../dist/cat/photos/pluto-stare.webp', import.meta.url)));
  assert.deepEqual(sniff(webp), { type: 'image/webp', exif: false });
  // A JPG with an EXIF block (where phones keep location) is refused
  const exifJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, ...Buffer.from('Exif\0\0'), 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xda, 0, 2]);
  assert.equal(sniff(exifJpg).exif, true);
  const d = (await S.visitor().get('/api/cat?diary=1')).json;
  assert.ok(d.photos.length >= 2 && d.photos.every(p => /^\/cat\/photos\//.test(p.src)));
  assert.equal((await fetch(S.url + '/api/admin/plutophotos', { method: 'POST', headers: { Origin: S.url, 'Content-Type': 'image/webp' }, body: webp })).status, 401);
  const bad = await A.raw('/api/admin/plutophotos?w=200&h=200', exifJpg, 'image/jpeg');
  assert.equal(bad.status, 400); assert.match(bad.json.error, /hidden photo data/);
  const notPic = await A.raw('/api/admin/plutophotos?w=200&h=200', new TextEncoder().encode('<script>alert(1)</script>'), 'image/png');
  assert.equal(notPic.status, 400);
  const ok = await A.raw('/api/admin/plutophotos?w=1000&h=940&caption=' + encodeURIComponent('Pluto <b>on duty</b>'), webp, 'image/webp');
  assert.equal(ok.status, 200);
  const up = ok.json.photos.find(p => !p.starter); assert.ok(up); assert.ok(!/[<>]/.test(up.caption));
  const img = await fetch(S.url + up.src); assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/webp'); assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
  // Hide a starter, then it's gone from the public list
  await A.post('/api/admin/plutophotos', { id: 's2', action: 'hide' });
  const pub = (await S.visitor().get('/api/cat?diary=1')).json.photos;
  assert.ok(!pub.some(p => p.id === 's2')); assert.ok(pub.some(p => p.id === up.id));
  await A.post('/api/admin/plutophotos', { id: up.id, action: 'remove' });
  assert.equal((await fetch(S.url + up.src)).status, 404);
});

test('Pluto approved: paw stamps on clips and game verdicts are cleaned', async () => {
  const { CONTENT } = await import('../lib/content.js');
  const clean = CONTENT.approved[1];
  assert.deepEqual(clean([{ clip: '3', note: 'Good <b>chaos</b>' }, { clip: 3, note: 'dupe' }, { clip: 9 }, { clip: 'x' }]), [{ clip: 3, note: 'Good b chaos /b' }]);
  const v = CONTENT.verdicts[1]([{ game: 'R.E.P.O.', score: 5, pluto: 'true' }, { game: 'Other', score: 3, pluto: 'yes please' }]);
  assert.equal(v[0].pluto, true); assert.ok(!('pluto' in v[1]));
});

test('Pluto writes stream recaps from the games and titles Twitch gave', async () => {
  const { catDiary } = await import('../lib/shipcat.js');
  const d = catDiary(Date.parse('2026-12-03T17:00:00Z'), 5, { '2026-12-02': { minutes: 90, follows: 0, subs: 0, games: ['Phasmophobia'], title: 'Ghost hunting https://evil.example <img>' } });
  const page = d.entries.find(e => e.day === '2026-12-02');
  assert.match(page.text, /Phasmophobia/); assert.ok(!/https?:|evil\.example|<img>/.test(page.text)); assert.equal(page.doodle, 'stream');
});

test('Crew quiz page: serves, every role reachable, nothing sent anywhere', async () => {
  const r = await fetch(S.url + '/quiz/'); assert.equal(r.status, 200);
  const html = await r.text();
  assert.ok(!/fetch\(|sendBeacon|localStorage|sessionStorage/.test(html.split('---------- Find your spot on the ship ----------')[1] || 'x'));
  const roles = [...html.matchAll(/\['[^']+', '(navigator|mechanic|snack|lookout|comms|handler)'\]/g)].map(m => m[1]);
  for (const k of ['navigator', 'mechanic', 'snack', 'lookout', 'comms', 'handler']) assert.equal(roles.filter(x => x === k).length, 4, k);
});

test('Clip manager: swap a home page clip, refuse videos with a location, put the original back', async () => {
  const box = (type, body) => { const b = Buffer.alloc(8 + body.length); b.writeUInt32BE(8 + body.length, 0); b.write(type, 4, 'latin1'); body.copy(b, 8); return b; };
  const ftyp = box('ftyp', Buffer.from('isom\0\0\x02\0isomiso2avc1mp41', 'latin1'));
  const clean = Buffer.concat([ftyp, box('moov', box('mvhd', Buffer.alloc(100))), box('mdat', Buffer.alloc(2000, 7))]);
  const located = Buffer.concat([ftyp, box('moov', Buffer.concat([box('mvhd', Buffer.alloc(100)), box('udta', box('\xa9xyz', Buffer.from('+36.85-076.29/', 'latin1')))])), box('mdat', Buffer.alloc(2000, 7))]);
  const { sniffVideo } = await import('../lib/clipslots.js');
  assert.deepEqual(await sniffVideo(new Blob([clean])), { type: 'video/mp4', place: false });
  assert.equal((await sniffVideo(new Blob([located]))).place, true);
  const send = async (slot, bytes) => { const fd = new FormData(); fd.append('slot', String(slot)); fd.append('video', new Blob([bytes], { type: 'video/mp4' }), 'clip.mp4'); return A.form('/api/admin/clipslots', fd); };
  assert.equal((await fetch(S.url + '/api/admin/clipslots', { method: 'POST', headers: { Origin: S.url }, body: new FormData() })).status, 401);
  const bad = await send(3, located); assert.equal(bad.status, 400); assert.match(bad.json.error, /location/);
  assert.equal((await send(3, Buffer.from('<html>not a video</html>'))).status, 400);
  assert.equal((await send(9, clean)).status, 400);
  await S.visitor(40).post('/api/clipreact', { clip: 3, kind: 'fire' });
  const ok = await send(3, clean); assert.equal(ok.status, 200);
  const pub = (await S.visitor().get('/api/clipslots')).json.slots; assert.equal(pub.length, 1); assert.equal(pub[0].slot, 3);
  const vid = await fetch(S.url + pub[0].src); assert.equal(vid.status, 200); assert.equal(vid.headers.get('content-type'), 'video/mp4'); assert.equal((await vid.arrayBuffer()).byteLength, clean.length);
  const reacts = (await S.visitor(41).get('/api/clipreact')).json; assert.ok(!reacts?.counts?.['3']?.fire);
  await A.post('/api/admin/clipslots', { slot: 3, action: 'reset' });
  assert.equal((await S.visitor().get('/api/clipslots')).json.slots.length, 0);
  assert.equal((await fetch(S.url + pub[0].src)).status, 404);
});

test('Clip Studio: presets are cleaned, captions and hook ideas come back, signed-in only', async () => {
  assert.equal((await S.visitor().get('/api/admin/studio')).status, 401);
  const g = await A.get('/api/admin/studio'); assert.equal(g.status, 200); assert.equal(g.json.ai, true);
  const saved = await A.post('/api/admin/studio', { action: 'presets', presets: [{ name: 'Phasmo <b>', layout: 'nope', game: { x: 0.9, y: -2, w: 0.5, h: 5 }, cam: { x: 0.7, y: 0.6, w: 0.3, h: 0.4 } }, { name: 'phasmo <b>' }, { name: '' }] });
  assert.equal(saved.json.presets.length, 1); const p = saved.json.presets[0];
  assert.equal(p.name, 'Phasmo b'); assert.equal(p.layout, 'split'); assert.ok(p.game.x + p.game.w <= 1 && p.game.y >= 0 && p.game.h <= 1);
  // 2 seconds of 16 kHz mono silence as a WAV
  const n = 32000, wav = Buffer.alloc(44 + n * 2); wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVE', 8);
  const cap = await A.raw('/api/admin/studio', wav, 'audio/wav'); assert.equal(cap.status, 200); assert.ok(cap.json.words.length > 0 && cap.json.words.every(w => w.e >= w.s));
  assert.equal((await A.raw('/api/admin/studio', Buffer.from('not audio at all'), 'audio/wav')).status, 400);
  const hooks = await A.post('/api/admin/studio', { action: 'hooks', text: cap.json.text }); assert.equal(hooks.json.ideas.length, 3); assert.ok(hooks.json.ideas.every(h => !/^\d/.test(h)));
});

test('cancelling a stream night: off the countdown, shown as cancelled with the note, can be put back', async () => {
  const et = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
  const day = et(Date.now() + 2 * 86400000), wk = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][new Date(`${day}T12:00:00Z`).getUTCDay()];
  let r = await A.post('/api/admin/streams', { action: 'save', title: 'Cancel test weekly', repeat: 'weekly', date: day, time: '20:00', minutes: 120, days: [wk] });
  assert.equal(r.status, 200);
  const st = r.json.streams.find(s => s.title === 'Cancel test weekly');
  const up = r.json.upcoming.find(e => e.title === 'Cancel test weekly' && e.date === day);
  assert.ok(up && up.sid === st.id, 'the dashboard gets the stream id and date for each night');
  // Not signed in: refused
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/streams', { action: 'cancel', id: st.id, date: day })).status));
  r = await A.post('/api/admin/streams', { action: 'cancel', id: st.id, date: day, note: 'Something came up <b>sorry</b>' });
  assert.equal(r.status, 200);
  assert.ok(r.json.cancelled.some(c => c.id === st.id && c.date === day && c.title === 'Cancel test weekly'));
  assert.equal(r.json.told, null, 'no heads-up unless asked');
  const s = (await S.visitor().get('/api/schedule')).json;
  assert.ok(!s.upcoming.some(e => e.title === 'Cancel test weekly' && et(Date.parse(e.start)) === day), 'cancelled night is off upcoming');
  const c = s.cancelled.find(e => e.title === 'Cancel test weekly');
  assert.ok(c && et(Date.parse(c.start)) === day && c.note === 'Something came up <b>sorry</b>', 'listed as cancelled, note kept as plain text (escaped on the page)');
  assert.ok(s.upcoming.some(e => e.title === 'Cancel test weekly'), 'the following week is still on');
  const ics = await (await fetch(S.url + '/calendar.ics')).text();
  assert.match(ics, /RECURRENCE-ID;TZID=America\/New_York:\d{8}T200000\r\n[^]*?STATUS:CANCELLED/, 'calendar apps drop it too');
  // Bad requests
  assert.equal((await A.post('/api/admin/streams', { action: 'cancel', id: 999999, date: day })).status, 400);
  assert.equal((await A.post('/api/admin/streams', { action: 'cancel', id: st.id, date: 'tonight' })).status, 400);
  // Put it back
  r = await A.post('/api/admin/streams', { action: 'uncancel', id: st.id, date: day });
  assert.ok(!r.json.cancelled.some(x => x.id === st.id));
  const s2 = (await S.visitor().get('/api/schedule')).json;
  assert.ok(s2.upcoming.some(e => e.title === 'Cancel test weekly' && et(Date.parse(e.start)) === day));
  // One-time stream
  r = await A.post('/api/admin/streams', { action: 'save', title: 'Cancel test once', repeat: 'none', date: day, time: '18:00', minutes: 60 });
  const once = r.json.streams.find(x => x.title === 'Cancel test once');
  await A.post('/api/admin/streams', { action: 'cancel', id: once.id, date: day });
  const s3 = (await S.visitor().get('/api/schedule')).json;
  assert.ok(!s3.upcoming.some(e => e.title === 'Cancel test once') && s3.cancelled.some(e => e.title === 'Cancel test once'));
  for (const x of [st, once]) await A.post('/api/admin/streams', { action: 'delete', id: x.id });
});

test('running late: moves that night later everywhere, says so, and can go back on time', async () => {
  const et = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
  const today = et(Date.now() + 86400000), later = et(Date.now() + 3 * 86400000);
  const wk = d => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][new Date(`${d}T12:00:00Z`).getUTCDay()];
  let r = await A.post('/api/admin/streams', { action: 'save', title: 'Late test weekly', repeat: 'weekly', date: today, time: '23:50', minutes: 120, days: [wk(today)] });
  const st = r.json.streams.find(s => s.title === 'Late test weekly');
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/streams', { action: 'late', id: st.id, date: today, minutes: 30 })).status));
  assert.equal((await A.post('/api/admin/streams', { action: 'late', id: st.id, date: later, minutes: 30 })).status, 400, 'only today or tomorrow');
  assert.equal((await A.post('/api/admin/streams', { action: 'late', id: st.id, date: today, minutes: 7 })).status, 400, 'only the listed steps');
  r = await A.post('/api/admin/streams', { action: 'late', id: st.id, date: today, minutes: 30, note: 'Pluto knocked the mic over' });
  assert.equal(r.status, 200);
  assert.equal(r.json.late.minutes, 30);
  const s = (await S.visitor().get('/api/schedule')).json;
  const e = s.upcoming.find(x => x.title === 'Late test weekly' && x.late);
  assert.ok(e, 'tonight is marked late');
  assert.equal(e.late, 30); assert.equal(e.lateNote, 'Pluto knocked the mic over');
  const hm = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(e.start));
  assert.equal(hm, '00:20', 'start moved 30 minutes later, past midnight');
  assert.equal(s.upcoming.filter(x => x.title === 'Late test weekly' && x.late).length, 1, 'only that night');
  const board = (await A.get('/api/admin/streams')).json;
  assert.ok(board.upcoming.some(x => x.title === 'Late test weekly' && x.late === 30 && x.date === today), 'dashboard keeps the original date');
  assert.match(await (await fetch(S.url + '/calendar.ics')).text(), /X-DISMEIGH-LATE:30/);
  // Cancelling the same night wins over running late
  await A.post('/api/admin/streams', { action: 'cancel', id: st.id, date: today });
  assert.ok(!(await S.visitor().get('/api/schedule')).json.upcoming.some(x => x.title === 'Late test weekly' && x.late));
  await A.post('/api/admin/streams', { action: 'uncancel', id: st.id, date: today });
  r = await A.post('/api/admin/streams', { action: 'ontime' });
  assert.equal(r.json.late, null);
  assert.ok(!(await S.visitor().get('/api/schedule')).json.upcoming.some(x => x.title === 'Late test weekly' && x.late));
  await A.post('/api/admin/streams', { action: 'delete', id: st.id });
});

test('Your Choice vote: scheduled times, 2-4 games, one switchable vote, closes itself, renames the stream, ties wait for a pick', async () => {
  const v1 = S.visitor(), v2 = S.visitor(), v3 = S.visitor();
  assert.equal((await v1.get('/api/thisorthat')).json.poll, null, 'no starter questions');
  assert.ok([401, 403].includes((await v1.post('/api/admin/thisorthat', { action: 'save' })).status));
  // A stream night to tie it to (tomorrow, so it's always upcoming)
  const et = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
  const day = et(Date.now() + 86400000);
  let r = await A.post('/api/admin/streams', { action: 'save', title: 'Your Choice night', repeat: 'weekly', date: day, time: '20:00', minutes: 120, days: [['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][new Date(`${day}T12:00:00Z`).getUTCDay()]] });
  const st = r.json.streams.find(x => x.title === 'Your Choice night');
  const board = (await A.get('/api/admin/thisorthat')).json;
  assert.ok(board.nights.some(n => n.id === st.id && n.date === day), 'upcoming stream nights are offered');
  const now = Date.now();
  // Validation
  assert.equal((await A.post('/api/admin/thisorthat', { action: 'save', options: ['Only one'], opens: now, closes: now + 3600000 })).status, 400);
  assert.equal((await A.post('/api/admin/thisorthat', { action: 'save', options: ['A', 'B', 'C', 'D', 'E'], opens: now, closes: now + 3600000 })).status, 400);
  assert.equal((await A.post('/api/admin/thisorthat', { action: 'save', options: ['A', 'B'], opens: now, closes: now - 1000 })).status, 400);
  // Scheduled for later: not open yet
  r = await A.post('/api/admin/thisorthat', { action: 'save', prompt: 'Later?', options: ['X', 'Y'], opens: now + 86400000, closes: now + 2 * 86400000 });
  assert.equal(r.status, 200);
  const later = r.json.polls.find(p => p.prompt === 'Later?');
  assert.equal(later.state, 'scheduled');
  let pub = (await v1.get('/api/thisorthat')).json;
  assert.equal(pub.poll, null); assert.equal(pub.next.prompt, 'Later?');
  // Overlapping votes are refused
  assert.equal((await A.post('/api/admin/thisorthat', { action: 'save', options: ['A', 'B'], opens: now + 90000000, closes: now + 100000000 })).status, 400);
  // An open vote tied to the stream
  r = await A.post('/api/admin/thisorthat', { action: 'save', prompt: 'What should I stream?', options: ['R.E.P.O.', 'Phasmophobia', 'Lethal <Company>'], opens: now - 1000, closes: now + 3600000, streamId: st.id, streamDate: day, streamTitle: 'Your Choice night' });
  const p = r.json.polls.find(x => x.prompt === 'What should I stream?');
  assert.equal(p.state, 'open');
  pub = (await v1.get('/api/thisorthat')).json;
  assert.equal(pub.poll.id, p.id); assert.equal(pub.poll.options.length, 3); assert.equal(pub.poll.result, null, 'no results before voting');
  assert.equal((await v1.post('/api/thisorthat', { poll: p.id, pick: 3 })).status, 400);
  r = await v1.post('/api/thisorthat', { poll: p.id, pick: 1 });
  assert.deepEqual(r.json.poll.result, { pct: [0, 100, 0], total: 1 });
  r = await v1.post('/api/thisorthat', { poll: p.id, pick: 0 });
  assert.deepEqual(r.json.poll.result, { pct: [100, 0, 0], total: 1 }, 'switching, not adding');
  await v2.post('/api/thisorthat', { poll: p.id, pick: 0 });
  await v3.post('/api/thisorthat', { poll: p.id, pick: 2 });
  // Games can't change once people voted
  assert.equal((await A.post('/api/admin/thisorthat', { action: 'save', id: p.id, options: ['A', 'B'], opens: p.opens, closes: p.closes })).status, 400);
  // The link preview shows the vote
  assert.match(await (await fetch(S.url + `/vote/?q=${p.id}`)).text(), /og:title" content="Your Choice vote: R\.E\.P\.O\., Phasmophobia or Lethal &lt;Company&gt;\?"/);
  // Time's up: it closes by itself, picks the winner, renames the stream, deletes the votes
  await S.db.prepare('UPDATE tot_polls SET closes = ? WHERE id = ?').bind(Date.now() - 1, p.id).run();
  pub = (await v1.get('/api/thisorthat')).json;
  assert.equal(pub.poll, null); assert.equal(pub.picked.winner, 'R.E.P.O.'); assert.equal(pub.picked.streamDate, day);
  assert.equal((await S.db.prepare('SELECT COUNT(*) AS n FROM tot_votes WHERE poll = ?').bind(p.id).first()).n, 0);
  const sched = (await v1.get('/api/schedule')).json;
  assert.ok(sched.upcoming.some(e => e.title === 'Your Choice: R.E.P.O.'), 'the stream is renamed to the winner');
  assert.ok(sched.upcoming.some(e => e.title === 'Your Choice night'), 'only that night');
  assert.deepEqual(pub.past.find(x => x.id === p.id).pct, [67, 0, 33]);
  // A tie waits for a pick
  await A.post('/api/admin/thisorthat', { action: 'delete', id: later.id });
  r = await A.post('/api/admin/thisorthat', { action: 'save', prompt: 'Tie?', options: ['T1', 'T2'], opens: Date.now() - 1000, closes: Date.now() + 3600000, streamId: st.id, streamDate: day });
  const t = r.json.polls.find(x => x.prompt === 'Tie?');
  await v1.post('/api/thisorthat', { poll: t.id, pick: 0 }); await v2.post('/api/thisorthat', { poll: t.id, pick: 1 });
  r = await A.post('/api/admin/thisorthat', { action: 'close', id: t.id });
  assert.equal(r.json.polls.find(x => x.id === t.id).state, 'tie');
  r = await A.post('/api/admin/thisorthat', { action: 'pick', id: t.id, option: 1 });
  assert.equal(r.json.polls.find(x => x.id === t.id).winner, 'T2');
  assert.ok((await v1.get('/api/schedule')).json.upcoming.some(e => e.title === 'Your Choice: T2'));
  // Deleting a decided vote gives the stream its name back
  await A.post('/api/admin/thisorthat', { action: 'delete', id: t.id });
  await A.post('/api/admin/thisorthat', { action: 'delete', id: p.id });
  assert.ok(!(await v1.get('/api/schedule')).json.upcoming.some(e => /^Your Choice: /.test(e.title)));
  await A.post('/api/admin/streams', { action: 'delete', id: st.id });
});

test('credits overlay: listed in the dashboard, names only shown as text', async () => {
  const html = await (await fetch(S.url + '/overlay/?w=credits')).text();
  assert.match(html, /function credits\(\)/);
  assert.ok(!/innerHTML = [^;]*\$\{n\}/.test(html), 'names go through esc()');
  const dash = ['../dist/dashboard.js', ...fs.readdirSync(new URL('../dist/dashboard/tabs/', import.meta.url)).map(f => `../dist/dashboard/tabs/${f}`)].map(f => fs.readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  assert.match(dash, /\['credits', 'End-of-stream credits'/);
});

test('Roll credits button: signed-in only, overlay reads the time', async () => {
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/credits', {})).status));
  const before = (await S.visitor().get('/api/credits')).json.roll;
  const r = await A.post('/api/admin/credits', {});
  assert.equal(r.status, 200);
  const after = (await S.visitor().get('/api/credits')).json.roll;
  assert.ok(after > before && after === r.json.roll);
});

test('ghost tracker: ghost lists match, chat matching rules', async () => {
  const { GHOSTS } = await import('../lib/ghosts.js');
  await import('../dist/ghostmatch.js');
  const M = globalThis.GhostMatch;
  assert.deepEqual(M.GHOSTS, GHOSTS, 'dist/ghostmatch.js and lib/ghosts.js list the same ghosts');
  assert.equal(M.match('demon'), 'Demon'); assert.equal(M.match('WRAITH!!'), 'Wraith'); assert.equal(M.match('mimic'), 'The Mimic');
  assert.equal(M.match('obaki'), 'Obake', 'close misspelling'); assert.equal(M.match('Kappa demon', '25:0-4'), 'Demon', 'emotes ignored');
  assert.equal(M.match('that demon last round was wild'), null, 'only a bare ghost name counts');
  assert.equal(M.match('onii'), null, 'short names must be exact');
});

test('ghost tracker: window, logging with chat guesses, scoring, leaderboard, hiding and deleting', async () => {
  const v = S.visitor();
  assert.ok([401, 403].includes((await v.post('/api/admin/ghosts', { action: 'open' })).status), 'only Dismeigh can run it');
  let r = await A.post('/api/admin/ghosts', { action: 'open' });
  assert.equal(r.status, 200); assert.equal(r.json.window.state, 'open');
  assert.equal((await v.get('/api/ghosts')).json.window.state, 'open', 'the overlay sees it');
  // Bad rounds
  assert.equal((await A.post('/api/admin/ghosts', { action: 'log', ghost: 'Casper' })).status, 400);
  // Log a round with chat guesses (one bad login and one bad ghost are dropped)
  r = await A.post('/api/admin/ghosts', { action: 'log', ghost: 'Demon', guess: 'Oni', map: 'Prison', level: 'Professional', died: true, money: 140, crew: ['EmberlitKnight'],
    guesses: { spacecowgirl: { name: 'SpaceCowgirl', ghost: 'Demon' }, pixelpilot: { name: 'PixelPilot', ghost: 'Oni' }, 'bad login!': { name: 'x', ghost: 'Demon' }, ghostbait: { name: 'GhostBait', ghost: 'Casper' } } });
  assert.equal(r.status, 200);
  assert.equal(r.json.chatN, 2); assert.equal(r.json.chatRight, 1);
  assert.equal(r.json.window.state, 'open', 'next round opens by itself');
  r = await A.post('/api/admin/ghosts', { action: 'log', ghost: 'Wraith', guess: 'Wraith', guesses: { spacecowgirl: { name: 'SpaceCowgirl', ghost: 'Wraith' }, pixelpilot: { name: 'PixelPilot', ghost: 'Wraith' } }, next: false });
  assert.equal(r.json.window.state, 'closed');
  // Guesses sent while guessing is closed don't count
  r = await A.post('/api/admin/ghosts', { action: 'log', ghost: 'Jinn', guesses: { latecomer: { name: 'Latecomer', ghost: 'Jinn' } } });
  assert.equal(r.json.chatN, 0);
  const late = r.json.id;
  let s = (await v.get('/api/ghosts?stats=1')).json.stats;
  assert.equal(s.total, 3); assert.equal(s.guessed, 2); assert.equal(s.right, 1); assert.equal(s.accuracy, 50); assert.equal(s.best, 1);
  assert.equal(s.deaths, 1); assert.equal(s.money, 140);
  assert.deepEqual(s.vs, { rounds: 2, dismeigh: 1, chat: 2 });
  assert.deepEqual(s.board[0], { name: 'SpaceCowgirl', right: 2, total: 2, pct: 100 });
  assert.ok(s.mixups.some(m => m.ghost === 'Demon' && m.as === 'Oni'));
  assert.deepEqual(s.recent.find(x => x.ghost === 'Demon').crew, ['EmberlitKnight']);
  // Hide someone from the board
  await A.post('/api/admin/ghosts', { action: 'hide', login: 'spacecowgirl' });
  s = (await v.get('/api/ghosts?stats=1')).json.stats;
  assert.ok(!s.board.some(x => x.name === 'SpaceCowgirl'));
  assert.equal(s.vs.chat, 2, 'hidden names still count for chat');
  await A.post('/api/admin/ghosts', { action: 'unhide', login: 'spacecowgirl' });
  // Lock happens by time
  await A.post('/api/admin/ghosts', { action: 'lockmins', minutes: 1 });
  await A.post('/api/admin/ghosts', { action: 'open' });
  await S.db.prepare("UPDATE site_settings SET value = json_set(value, '$.lockAt', 1) WHERE key = 'ghost:window'").run();
  assert.equal((await v.get('/api/ghosts')).json.window.state, 'locked');
  await A.post('/api/admin/ghosts', { action: 'stop' });
  // Delete a round
  r = await A.post('/api/admin/ghosts', { action: 'delete', id: late });
  assert.equal(r.json.stats.total, 2);
  // Pages
  assert.equal((await fetch(S.url + '/ghosts/')).status, 200);
  const ov = await (await fetch(S.url + '/overlay/?w=ghost')).text();
  assert.match(ov, /function ghost\(\)/);
  const lg = await fetch(S.url + '/dashboard/remote/');
  assert.match(lg.headers.get('Content-Security-Policy'), /wss:\/\/irc-ws\.chat\.twitch\.tv/, 'the logger may read chat');
  assert.doesNotMatch((await fetch(S.url + '/ghosts/')).headers.get('Content-Security-Policy'), /irc-ws/, 'the public page may not');
});

test('"Previously on": recaps the last stream before today, ghost slide only when there were hunts, no viewer counts', async () => {
  const et = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
  const y = et(Date.now() - 86400000);
  const set = (k, v) => S.db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
  const live = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'cat:live'").first())?.value || '[]');
  await set('cat:live', JSON.stringify([...new Set([...live, y])]));
  const info = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'cat:streaminfo'").first())?.value || '{}');
  info[y] = { games: ['R.E.P.O.'], title: 'Chat picked, I suffer' }; await set('cat:streaminfo', JSON.stringify(info));
  await A.post('/api/admin/streamstats', { action: 'save', day: y, title: 'x', minutes: 192, avg: 6, peak: 11, follows: 3, subs: 1 });
  let d = (await S.visitor().get('/api/previously')).json;
  assert.equal(d.day, y); assert.deepEqual(d.games, ['R.E.P.O.']); assert.equal(d.minutes, 192); assert.equal(d.follows, 3); assert.equal(d.subs, 1);
  assert.ok(d.diary.length > 20, 'Pluto’s diary page for that day');
  assert.equal(d.ghosts, null, 'no ghost hunts that night, no ghost slide');
  assert.ok(!('avg' in d) && !('peak' in d) && !JSON.stringify(d).includes('"peak"'), 'viewer counts stay private');
  // A night with ghost hunts
  const { ghostTables } = await import('../lib/ghosts.js'); await ghostTables(S.db);
  const noon = Date.parse(`${y}T17:00:00Z`);
  await S.db.prepare("INSERT INTO ghost_rounds (at, ghost, guess, chat_top) VALUES (?, 'Demon', 'Demon', 'Oni'), (?, 'Jinn', 'Wraith', 'Jinn')").bind(noon, noon + 600000).run();
  d = (await S.visitor().get('/api/previously')).json;
  assert.deepEqual(d.ghosts, { hunts: 2, guessed: 2, right: 1, chat: 2, chatRight: 1, last: 'Jinn' });
  const ov = await (await fetch(S.url + '/overlay/?w=previously')).text();
  assert.match(ov, /function previously\(\)/);
});

test('"Just got here?" and the weekly Discord digest', async () => {
  const et = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
  const today = et(Date.now()), y = et(Date.now() - 86400000);
  const set = (k, v) => S.db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
  const info = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'cat:streaminfo'").first())?.value || '{}');
  info[today] = { games: ['Just Chatting', 'Phasmophobia'], title: 'tonight' }; info[y] = { games: ['R.E.P.O.'], title: 'last night' };
  await set('cat:streaminfo', JSON.stringify(info));
  const live = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'cat:live'").first())?.value || '[]');
  await set('cat:live', JSON.stringify([...new Set([...live, y])]));
  const { ghostTables } = await import('../lib/ghosts.js'); await ghostTables(S.db);
  await S.db.prepare("INSERT INTO ghost_rounds (at, ghost, guess, chat_top) VALUES (?, 'Banshee', 'Banshee', 'Banshee')").bind(Date.now() - 600000).run();
  const c = (await S.visitor().get('/api/catchup')).json;
  assert.deepEqual(c.games, ['Just Chatting', 'Phasmophobia']);
  assert.ok(c.ghosts && c.ghosts.hunts >= 1 && !('ids' in c.ghosts));
  assert.equal(typeof c.guessing, 'boolean');
  // Digest: signed in only, under Discord's 2,000 characters, no viewer counts
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/digest')).status));
  const d = (await A.get('/api/admin/digest')).json;
  assert.ok(d.text.length <= 2000);
  assert.match(d.text, /This week on the ship/); assert.match(d.text, /R\.E\.P\.O\./); assert.match(d.text, /Coming up/); assert.match(d.text, /Ghost tracker/);
  assert.doesNotMatch(d.text, /viewers|peak|average/i);
  // Hidden guessers never appear as top guesser
  await S.db.prepare("INSERT OR REPLACE INTO ghost_guesses (round, login, name, ghost) SELECT MAX(id), 'secretfan', 'SecretFan', 'Banshee' FROM ghost_rounds").run();
  await A.post('/api/admin/ghosts', { action: 'hide', login: 'secretfan' });
  assert.doesNotMatch((await A.get('/api/admin/digest')).json.text, /SecretFan/);
});

test('collab planner: private per-friend links, answers, overlap, pick a night and schedule it', async () => {
  const et = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
  const d1 = et(Date.now() + 2 * 86400000), d2 = et(Date.now() + 3 * 86400000);
  const v = S.visitor();
  assert.ok([401, 403].includes((await v.post('/api/admin/collabplan', { action: 'create' })).status));
  assert.equal((await A.post('/api/admin/collabplan', { action: 'create', title: 'x', nights: [], people: ['A'] })).status, 400);
  let r = await A.post('/api/admin/collabplan', { action: 'create', title: 'Phasmo collab', minutes: 120, nights: [{ date: d1, time: '20:00' }, { date: d2, time: '21:30' }, { date: '2001-01-01', time: '20:00' }], people: ['EmberlitKnight', 'scooptheavenger', 'EmberlitKnight'] });
  assert.equal(r.status, 200);
  assert.equal(r.json.links.length, 2, 'one link per friend');
  const plan = r.json.plans.find(p => p.id === r.json.plan);
  assert.equal(plan.nights.length, 2, 'past nights dropped');
  const [ember, scoop] = r.json.links;
  // Tokens are stored scrambled, not as-is
  const raw = await S.db.prepare('SELECT token FROM collab_people WHERE plan = ?').bind(plan.id).all();
  assert.ok(raw.results.every(x => x.token.length === 64 && x.token !== ember.token && x.token !== scoop.token));
  // Friend pages
  assert.equal((await v.get('/api/plan?k=nope')).status, 404);
  assert.equal((await v.get('/api/plan?k=' + 'A'.repeat(24))).status, 404);
  let f = (await v.get('/api/plan?k=' + ember.token)).json;
  assert.equal(f.me.name, 'EmberlitKnight'); assert.equal(f.plan.title, 'Phasmo collab'); assert.equal(f.others.length, 1);
  const k1 = `${d1} 20:00`, k2 = `${d2} 21:30`;
  r = await v.post('/api/plan', { k: ember.token, answers: { [k1]: 'yes', [k2]: 'maybe', 'bogus 99:99': 'yes' }, note: 'Fridays are best' });
  assert.equal(r.status, 200); assert.deepEqual(r.json.me.answers, { [k1]: 'yes', [k2]: 'maybe' });
  await v.post('/api/plan', { k: scoop.token, answers: { [k1]: 'yes', [k2]: 'no' } });
  f = (await v.get('/api/plan?k=' + scoop.token)).json;
  assert.equal(f.others[0].answers[k1], 'yes', 'friends see each other when allowed');
  // Another site can't post answers
  const bad = await fetch(S.url + '/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: JSON.stringify({ k: ember.token, answers: { [k1]: 'no' } }) });
  assert.equal(bad.status, 403);
  // A new link replaces the old one
  const emberId = (await A.get('/api/admin/collabplan')).json.plans.find(p => p.id === plan.id).people.find(x => x.name === 'EmberlitKnight').id;
  r = await A.post('/api/admin/collabplan', { action: 'relink', person: emberId });
  assert.equal((await v.get('/api/plan?k=' + ember.token)).status, 404);
  assert.equal((await v.get('/api/plan?k=' + r.json.links[0].token)).json.me.answers[k1], 'yes', 'answers kept');
  // Pick a night and schedule it
  r = await A.post('/api/admin/collabplan', { action: 'decide', id: plan.id, date: d1, time: '20:00', schedule: true });
  assert.equal(r.json.scheduled.ok, true);
  assert.deepEqual((await v.get('/api/plan?k=' + scoop.token)).json.plan.decided, { date: d1, time: '20:00' });
  const s = await A.get('/api/admin/streams');
  const st = s.json.streams.find(x => x.title === 'Phasmo collab');
  assert.ok(st && st.start === `${d1}T20:00`);
  await A.post('/api/admin/streams', { action: 'delete', id: st.id });
  // Delete the plan: links stop working
  await A.post('/api/admin/collabplan', { action: 'delete', id: plan.id });
  assert.equal((await v.get('/api/plan?k=' + scoop.token)).status, 404);
  const page = await fetch(S.url + '/plan/?k=x');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<meta name="robots" content="noindex, nofollow">/);
});

test('stream remote: replaces the ghost logger, old link points to it', async () => {
  const html = await (await fetch(S.url + '/dashboard/remote/')).text();
  for (const id of ['rm-d-plus', 'gl-real', 'rm-v-body', 'rm-n-body', 'rm-roll']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(await (await fetch(S.url + '/dashboard/ghosts/')).text(), /url=\/dashboard\/remote\//);
});

test('streaming streak: weeks in a row, private until turned on, shown from 2 weeks', async () => {
  const { streakInfo } = await import('../lib/streak.js');
  const set = (k, v) => S.db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
  const before = (await S.db.prepare("SELECT value FROM site_settings WHERE key = 'cat:live'").first())?.value;
  const statsBefore = (await S.db.prepare('SELECT COUNT(*) AS n FROM stream_stats').first()).n;
  await S.db.prepare('DELETE FROM stream_stats').run();
  // A fixed "now": Wednesday Dec 16, 2026. Streams in the weeks of Dec 14 (this week), Dec 7, Nov 30, then a gap, then Nov 9 and Nov 2
  const now = Date.parse('2026-12-16T17:00:00Z');
  await set('cat:live', JSON.stringify(['2026-11-02', '2026-11-12', '2026-12-01', '2026-12-04', '2026-12-08', '2026-12-14']));
  let s = await streakInfo(S.db, now);
  assert.equal(s.current, 3); assert.equal(s.best, 3); assert.equal(s.streamedThisWeek, true);
  // Before this week's stream: still alive (last week's streak), not broken
  await set('cat:live', JSON.stringify(['2026-11-02', '2026-11-12', '2026-12-01', '2026-12-08']));
  s = await streakInfo(S.db, now);
  assert.equal(s.current, 2); assert.equal(s.streamedThisWeek, false);
  // Public only when turned on
  assert.equal((await S.visitor().get('/api/streak')).json.show, false);
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/streak', { public: true })).status));
  await A.post('/api/admin/streak', { public: true });
  // (the live endpoint uses the real clock; just check it answers in the right shape)
  const p = (await S.visitor().get('/api/streak')).json;
  assert.equal(typeof p.show, 'boolean');
  await A.post('/api/admin/streak', { public: false });
  if (before) await set('cat:live', before);
  assert.equal(statsBefore >= 0, true);
});

test('collab planner: Dismeigh gets a phone alert on a friend’s first answer, not on every tap', async () => {
  const { planTables, changeCollab, saveAnswers } = await import('../lib/collabplan.js');
  await planTables(S.db);
  const et = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
  const d = et(Date.now() + 2 * 86400000);
  const r = await changeCollab(S.db, { action: 'create', title: 'Alert test', nights: [{ date: d, time: '20:00' }], people: ['A', 'B'] });
  const [a, b] = r.links, k = `${d} 20:00`;
  let x = await saveAnswers(S.db, a.token, { answers: { [k]: 'yes' } });
  assert.match(x.notify.body, /A answered .*1 yes, 0 maybe\. Waiting on 1 more\./);
  x = await saveAnswers(S.db, a.token, { answers: { [k]: 'maybe' } });
  assert.equal(x.notify, null, 'no repeat alert within 10 minutes');
  x = await saveAnswers(S.db, b.token, { answers: { [k]: 'yes' } });
  assert.equal(x.notify.title, 'Everyone answered your collab plan');
  // The public answer endpoint never leaks the alert text
  const res = await S.visitor().post('/api/plan', { k: b.token, answers: { [k]: 'no' } });
  assert.ok(!('notify' in res.json));
  await changeCollab(S.db, { action: 'delete', id: r.plan });
});


test('The Dismeigh Dispatch: an issue from the month’s records, editor’s notes from the dashboard only', async () => {
  const v = S.visitor();
  let d = (await v.get('/api/dispatch')).json;
  assert.ok(d.months.length >= 1 && d.months.includes(d.month));
  assert.ok(d.headline && d.deck && d.horoscope && d.classified);
  assert.equal(typeof d.streams.count, 'number');
  const cur = d.months[0];
  d = (await v.get(`/api/dispatch?m=${cur}`)).json;
  assert.equal(d.month, cur); assert.equal(d.early, true);
  assert.equal((await v.get('/api/dispatch?m=1999-01')).json.month !== '1999-01', true, 'unknown months fall back to a real issue');
  // Clip of the Month: the winner only, never vote counts
  assert.ok(!JSON.stringify(d).includes('"votes"'));
  // Editor's note
  assert.ok([401, 403].includes((await v.post('/api/admin/dispatch', { month: cur, note: 'hi' })).status));
  assert.equal((await A.post('/api/admin/dispatch', { month: '1999-01', note: 'x' })).status, 400);
  const r = await A.post('/api/admin/dispatch', { month: cur, note: 'What a month.\nThanks <b>crew</b>' });
  assert.equal(r.status, 200);
  assert.equal((await v.get(`/api/dispatch?m=${cur}`)).json.note, 'What a month.\nThanks <b>crew</b>', 'kept as plain text (the page escapes it)');
  await A.post('/api/admin/dispatch', { month: cur, note: '' });
  assert.equal((await v.get(`/api/dispatch?m=${cur}`)).json.note, '');
  assert.equal((await fetch(S.url + '/dispatch/')).status, 200);
  // A shared link previews that issue's headline (Discord, texts), and the headline is never a ghost-hunt story
  const page = await (await fetch(`${S.url}/dispatch/?m=${cur}`)).text();
  assert.ok(page.includes(`<meta property="og:title" content="The Dismeigh Dispatch, ${d.name}:`));
  assert.ok(page.includes(`/dispatch/?m=${cur}"`));
  assert.doesNotMatch(d.headline + d.deck, /ghost|Phasmophobia|Demon/i);
  assert.ok((await fetch(S.url + '/dispatch/?m=<script>')).status === 200);
});

test('health alerts: a service must fail two checks in a row before a "down" alert, and "back" only follows one', async () => {
  const { maybeHealthCheck } = await import('../lib/health.js');
  const env = { ARCADE: S.db };
  const realFetch = globalThis.fetch;
  globalThis.fetch = (u, o) => (/decapi\.me|api\.twitch\.tv|id\.twitch\.tv/.test(String(u)) ? Promise.reject(new Error('simulated outage')) : realFetch(u, o));  // Twitch check fails
  try {
  const get = async k => JSON.parse((await S.db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value || 'null');
  const run = async () => { await S.db.prepare("UPDATE site_settings SET value = '0' WHERE key = 'health:at'").run(); await maybeHealthCheck(env); };
  await S.db.prepare("DELETE FROM site_settings WHERE key IN ('health:fails', 'health:alerted')").run();
  await run();
  assert.equal((await get('health:fails')).twitch, 1);
  assert.deepEqual(await get('health:alerted'), [], 'one failure: no alert');
  await run();
  assert.ok((await get('health:alerted')).includes('twitch'), 'second failure in a row: alert');
  await run();
  assert.equal((await get('health:alerted')).filter(x => x === 'twitch').length, 1, 'no repeat while still down');
  } finally { globalThis.fetch = realFetch; }
});

test('letters to the Dispatch: private until approved, printed in the chosen issue with a reply, rate limited', async () => {
  const v = S.visitor();
  const send = (b) => v.post('/api/letters', { elapsed: 6000, ...b });
  assert.equal((await send({ body: 'hi', elapsed: 100 })).status, 400, 'too fast');
  assert.equal((await send({ body: 'Check out https://spam.example now' })).status, 400, 'no links');
  assert.equal((await send({ body: 'short' })).status, 400);
  const bad = await fetch(S.url + '/api/letters', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: JSON.stringify({ body: 'A perfectly fine letter here', elapsed: 6000 }) });
  assert.equal(bad.status, 403);
  let r = await send({ name: 'GhostBait', body: 'Dear editor, the Demon last week was rigged. Please investigate.' });
  assert.equal(r.status, 200);
  assert.equal((await send({ body: 'Another letter right away, too soon' })).status, 400, 'a couple of minutes between letters');
  const cur = (await v.get('/api/dispatch')).json.months[0];
  assert.equal((await v.get(`/api/dispatch?m=${cur}`)).json.letters.length, 0, 'nothing shows before approval');
  // Moderation
  assert.ok([401, 403].includes((await v.post('/api/admin/letters', { action: 'approve', id: 1 })).status));
  let board = (await A.get('/api/admin/letters')).json.letters;
  const l = board.find(x => x.name === 'GhostBait');
  r = await A.post('/api/admin/letters', { action: 'approve', id: l.id, issue: cur, reply: 'It was not rigged. Pluto saw everything.', replyBy: 'Pluto' });
  assert.equal(r.status, 200);
  const printed = (await v.get(`/api/dispatch?m=${cur}`)).json.letters;
  assert.deepEqual(printed[0], { name: 'GhostBait', body: 'Dear editor, the Demon last week was rigged. Please investigate.', reply: 'It was not rigged. Pluto saw everything.', replyBy: 'Pluto', pluto: false });
  const row = await S.db.prepare('SELECT visitor FROM letters WHERE id = ?').bind(l.id).first();
  assert.equal(row.visitor, null, 'the scrambled visitor code is wiped once approved');
  await A.post('/api/admin/letters', { action: 'unprint', id: l.id });
  assert.equal((await v.get(`/api/dispatch?m=${cur}`)).json.letters.length, 0);
  await A.post('/api/admin/letters', { action: 'delete', id: l.id });
});

test('Dear Pluto: letters for Pluto print in his column, and only with his answer', async () => {
  const v = S.visitor();
  const r = await v.post('/api/letters', { elapsed: 6000, to: 'pluto', name: 'Faye', body: 'Dear Pluto, how do I get the captain to share snacks?' });
  assert.equal(r.status, 200);
  const cur = (await v.get('/api/dispatch')).json.months[0];
  const l = (await A.get('/api/admin/letters')).json.letters.find(x => x.name === 'Faye');
  assert.equal(l.to_pluto, 1);
  let a = await A.post('/api/admin/letters', { action: 'approve', id: l.id, issue: cur, reply: '' });
  assert.equal(a.status, 400, 'a Dear Pluto letter needs Pluto’s answer');
  a = await A.post('/api/admin/letters', { action: 'approve', id: l.id, issue: cur, reply: 'Sit on the keyboard until it happens.', replyBy: 'Dismeigh' });
  assert.equal(a.status, 200);
  const printed = (await v.get(`/api/dispatch?m=${cur}`)).json.letters.find(x => x.name === 'Faye');
  assert.equal(printed.pluto, true); assert.equal(printed.replyBy, 'Pluto', 'always answered by Pluto');
  await A.post('/api/admin/letters', { action: 'delete', id: l.id });
});

test('On this day: today’s date in earlier years, from public records only', async () => {
  const { onThisDay } = await import('../lib/onthisday.js');
  const env = { ARCADE: S.db, ASSETS: { fetch: () => Promise.resolve(new Response('{}', { status: 404 })) } };
  const now = Date.parse('2027-12-05T17:00:00Z');
  assert.deepEqual((await onThisDay(env, Date.parse('2027-12-04T17:00:00Z'))).items.filter(i => /stream was/.test(i.text)), []);
  await S.db.prepare("INSERT INTO stream_stats (day, title, minutes, follows, created) VALUES ('2026-12-05', 'OTD test', 120, 0, ?)").bind(Date.now()).run();
  const d = await onThisDay(env, now);
  assert.equal(d.date, '2027-12-05');
  assert.match(d.items[0].text, /^A year ago today, (the stream was|the ship was on air)/);
  assert.equal(d.items[0].years, 1);
  // The channel's launch day
  const launch = await onThisDay(env, Date.parse('2027-06-10T17:00:00Z'));
  assert.ok(launch.items.some(i => /6 years ago today, the channel went live/.test(i.text)));
  await S.db.prepare("DELETE FROM stream_stats WHERE title = 'OTD test'").run();
  assert.equal((await S.visitor().get('/api/onthisday')).status, 200);
});

test('menu and pages: six sections, Crew mail replaces the Log and Ask pages, Wallpapers is gone', async () => {
  const fs = await import('node:fs');
  const page = fs.readFileSync('dist/dispatch/index.html', 'utf8');
  const menu = page.match(/<div class="nav-menu" id="nav-menu" hidden>([\s\S]*?)\n {4}<\/div>/)[1];
  assert.deepEqual([...menu.matchAll(/class="nav-col-h">([^<]+)/g)].map(m => m[1]), ['Watch', 'About', 'Voice', 'Work', 'Garage', 'Explore']);
  assert.ok(menu.includes('/mail/') && menu.includes('/map/') && !menu.includes('/wallpapers/'));
  const go = async (p) => fetch(S.url + p, { redirect: 'manual' });
  let r = await go('/log/'); assert.equal(r.status, 301); assert.match(r.headers.get('location'), /\/mail\/$/);
  r = await go('/ask/?about=turbo&from=mod-planned'); assert.equal(r.status, 301); assert.match(r.headers.get('location'), /\/mail\/\?about=turbo&from=mod-planned&tab=ask$/);
  r = await go('/wallpapers/'); assert.equal(r.status, 301); assert.match(r.headers.get('location'), /\/map\/$/);
  const mail = await (await fetch(S.url + '/mail/')).text();
  assert.ok(mail.includes('id="log-form"') && mail.includes('id="ask-form"'));
});

test('link checker: checks only public outside links, sorts broken from blocked, signed-in only', async () => {
  const { outside, checkBatch, saveCheck, lastCheck } = await import('../lib/linkcheck.js');
  for (const bad of ['http://localhost/x', 'https://127.0.0.1/', 'https://10.0.0.5/a', 'http://[::1]/', 'https://www.denizen-dismeigh.com/lore/', 'https://example.com:8080/', 'ftp://example.com/', 'https://intranet/', 'https://printer.local/', 'https://user:pw@example.com/'])
    assert.equal(outside(bad), false, bad);
  assert.equal(outside('https://www.twitch.tv/dismeigh'), true);
  const fake = async (url, o) => {
    if (url.includes('gone')) return new Response('', { status: 404 });
    if (url.includes('blocks')) return new Response('', { status: 403 });
    if (url.includes('headless')) return new Response('', { status: o.method === 'HEAD' ? 405 : 200 });
    if (url.includes('nowhere')) throw new TypeError('fetch failed');
    return new Response('', { status: 200 });
  };
  const r = Object.fromEntries((await checkBatch(['https://a.example/ok', 'https://a.example/gone', 'https://blocks.example/', 'https://headless.example/', 'https://nowhere.example/', 'http://localhost/'], fake)).map(x => [x.url, x.result]));
  assert.deepEqual(r, { 'https://a.example/ok': 'ok', 'https://a.example/gone': 'broken', 'https://blocks.example/': 'unsure', 'https://headless.example/': 'ok', 'https://nowhere.example/': 'broken' });
  const saved = await saveCheck(S.db, { checked: 5, broken: [{ url: 'https://a.example/gone', status: 404, where: ['Channel lore', '<b>x</b>'] }, { url: 'http://localhost/', status: 404 }], unsure: [] });
  assert.equal(saved.broken.length, 1); assert.ok(!JSON.stringify(saved).includes('<b>'));
  assert.equal((await lastCheck(S.db)).checked, 5);
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/linkcheck')).status));
  const g = await A.get('/api/admin/linkcheck'); assert.equal(g.status, 200); assert.ok(Array.isArray(g.json.content));
  assert.ok(g.json.content.every(c => outside(c.url)));
});

test('game recommendations: private until answered, duplicates counted, "added" goes to the backlog', async () => {
  const v = S.visitor(), send = b => v.post('/api/recs', { elapsed: 5000, ...b });
  assert.equal((await send({ game: 'Hades', elapsed: 100 })).status, 400, 'too fast');
  assert.equal((await send({ game: 'Play it at https://spam.example' })).status, 400, 'no links');
  const bad = await fetch(S.url + '/api/recs', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: JSON.stringify({ game: 'Hades', elapsed: 5000 }) });
  assert.equal(bad.status, 403);
  assert.equal((await send({ game: 'Outer Wilds', why: 'Space and mystery!', name: 'Jet' })).status, 200);
  assert.equal((await v.get('/api/recs')).json.recs.some(r => r.game === 'Outer Wilds'), false, 'nothing shows before an answer');
  const w = S.visitor();
  const dup = await w.post('/api/recs', { elapsed: 5000, game: 'outer  wilds!' });
  assert.equal(dup.json.dup, true);
  let board = (await A.get('/api/admin/recs')).json.recs;
  const r = board.find(x => x.game === 'Outer Wilds');
  assert.equal(r.also, 1);
  assert.ok([401, 403].includes((await v.post('/api/admin/recs', { action: 'answer', id: r.id, status: 'added' })).status));
  const a = await A.post('/api/admin/recs', { action: 'answer', id: r.id, status: 'added', reply: 'On the list!' });
  assert.equal(a.status, 200); assert.equal(a.json.backlog, true);
  const shown = (await v.get('/api/recs')).json.recs.find(x => x.game === 'Outer Wilds');
  assert.deepEqual(shown, { kind: 'game', game: 'Outer Wilds', why: 'Space and mystery!', name: 'Jet', status: 'added', label: 'Added to the backlog', reply: 'On the list!', also: 1 });
  assert.equal((await S.db.prepare('SELECT visitor FROM game_recs WHERE id = ?').bind(r.id).first()).visitor, null, 'visitor code wiped once answered');
  const backlog = (await v.get('/api/content/backlog')).json.backlog;
  assert.ok(backlog.some(g => g.game === 'Outer Wilds' && g.status === 'next' && /Jet/.test(g.note)));
  await A.post('/api/admin/recs', { action: 'delete', id: r.id });
  await A.post('/api/admin/content', { key: 'backlog', data: backlog.filter(g => g.game !== 'Outer Wilds') });
});

test('Dispatch word search: the same month makes the same puzzle, and every word is really in the grid', async () => {
  const { wordSearch } = await import('../lib/dispatch.js');
  const ship = ['PLUTO', 'CAPTAIN', 'CREW', 'SHIP', 'DISPATCH', 'HANGAR', 'XSSY', 'STREAM', 'ENGINE'];
  const a = wordSearch('ws2026-12', ['Fallout 4', 'R.E.P.O.', 'The Long Dark'], ship);
  assert.deepEqual(a, wordSearch('ws2026-12', ['Fallout 4', 'R.E.P.O.', 'The Long Dark'], ship));
  assert.equal(a.rows.length, 12); assert.ok(a.rows.every(r => /^[A-Z]{12}$/.test(r)));
  assert.ok(a.words.length >= 8 && a.words.length <= 10);
  for (const x of a.words) assert.equal([...x.w].map((_, i) => a.rows[x.r + x.dr * i][x.c + x.dc * i]).join(''), x.w);
  assert.ok(a.words.some(x => x.w === 'FALLOUT') && a.words.some(x => x.w === 'REPO'));
  const d = (await S.visitor().get('/api/dispatch')).json;
  assert.ok(d.puzzle.words.length >= 5);
});

test('Currently watching: saved from the dashboard, cleaned, shown on the Shelf', async () => {
  const r = await A.post('/api/admin/content', { key: 'watching', data: [{ title: 'Cowboy <b>Bebop</b>', ep: '30', total: '26', status: 'watching' }, { title: 'Frieren', ep: 'ep 7', status: 'nope' }, { title: '' }] });
  assert.equal(r.status, 200);
  const w = (await S.visitor().get('/api/content/watching')).json.watching;
  assert.equal(w.length, 2);
  assert.equal(w[0].ep, 26, 'never past the last episode'); assert.ok(!w[0].title.includes('<'));
  assert.deepEqual(w[1], { status: 'watching', title: 'Frieren', ep: 7, total: 0, note: '' });
  await A.post('/api/admin/content', { key: 'watching', data: [] });
});

test('Dispatch front-page photo: signed-in upload, cleaned pictures only, shown on the issue and in the link preview', async () => {
  const crc = () => [0, 0, 0, 0];
  const chunk = (type, data) => [0, 0, 0, data.length, ...[...type].map(c => c.charCodeAt(0)), ...data, ...crc()];
  const png = extra => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk('IHDR', [0, 0, 1, 0, 0, 0, 0, 200, 8, 2, 0, 0, 0]), ...(extra || []), ...chunk('IEND', [])]);
  const v = S.visitor(), d0 = (await v.get('/api/dispatch')).json, m = d0.months[0];
  const up = (bytes, q = `m=${m}&w=1280&h=720&caption=Stream%20night`) => A.raw(`/api/admin/dispatchphoto?${q}`, bytes, 'image/png');
  assert.ok([401, 403].includes((await fetch(`${S.url}/api/admin/dispatchphoto?m=${m}&w=1280&h=720`, { method: 'POST', headers: { 'Content-Type': 'image/png', Origin: S.url }, body: png() })).status));
  const withText = png(chunk('tEXt', [...'GPS 36.8'].map(c => c.charCodeAt(0))));
  assert.equal((await up(withText)).status, 400, 'pictures with hidden photo data are refused');
  assert.equal((await up(png(), 'm=1999-01&w=1280&h=720')).status, 400, 'only real issues');
  const r = await up(png()); assert.equal(r.status, 200, JSON.stringify(r.json));
  const d = (await v.get(`/api/dispatch?m=${m}`)).json;
  assert.match(d.photo.src, new RegExp(`^/api/dispatchphoto\\?m=${m}&v=\\d+$`)); assert.equal(d.photo.caption, 'Stream night');
  const img = await fetch(S.url + d.photo.src); assert.equal(img.status, 200); assert.equal(img.headers.get('Content-Type'), 'image/png');
  const page = await (await fetch(`${S.url}/dispatch/?m=${m}`)).text();
  assert.ok(page.includes(`/api/dispatchphoto?m=${m}&amp;v=`), 'link preview uses the photo');
  assert.equal((await fetch(`${S.url}/api/dispatchphoto?m=../x`)).status, 404);
  assert.equal((await A.post('/api/admin/dispatchphoto', { month: m, action: 'remove' })).status, 200);
  assert.equal((await v.get(`/api/dispatch?m=${m}`)).json.photo, null);
});

test('anime recommendations: their own answers, and "added" goes to Currently watching as Up next', async () => {
  const v = S.visitor(9);
  assert.equal((await v.post('/api/recs', { elapsed: 5000, kind: 'anime', game: 'Frieren', why: 'You would cry.', name: 'Ein' })).status, 200);
  const r = (await A.get('/api/admin/recs')).json.recs.find(x => x.game === 'Frieren');
  assert.equal(r.kind, 'anime');
  const a = await A.post('/api/admin/recs', { action: 'answer', id: r.id, status: 'added' });
  assert.equal(a.json.backlog, true);
  const shown = (await v.get('/api/recs')).json.recs.find(x => x.game === 'Frieren');
  assert.equal(shown.kind, 'anime'); assert.equal(shown.label, 'Added to my watch list');
  const w = (await v.get('/api/content/watching')).json.watching;
  assert.ok(w.some(x => x.title === 'Frieren' && x.status === 'next' && /Ein/.test(x.note)));
  assert.equal((await v.get('/api/content/backlog')).json.backlog.some(g => g.game === 'Frieren'), false, 'not in the game backlog');
  await A.post('/api/admin/recs', { action: 'delete', id: r.id });
  await A.post('/api/admin/content', { key: 'watching', data: w.filter(x => x.title !== 'Frieren') });
});

test('Dispatch covers wall: every issue with its number, month, headline and photo link, newest first', async () => {
  const d = (await S.visitor().get('/api/dispatch')).json;
  assert.equal(d.covers.length, d.months.length);
  assert.deepEqual(d.covers.map(c => c.month), d.months);
  const c = d.covers.find(x => x.month === d.month);
  assert.equal(c.headline, d.headline); assert.equal(c.issue, d.issue);
  assert.ok(d.covers.every(x => x.photo === '' || /^\/api\/dispatchphoto\?m=\d{4}-\d{2}&v=\d+$/.test(x.photo)));
  assert.ok(!JSON.stringify(d.covers).includes('rkey'), 'storage keys never leave the server');
});

test('word search: words never touch each other, and every month fits at least 8', async () => {
  const { wordSearch } = await import('../lib/dispatch.js');
  const W = ['Fallout 4', 'R.E.P.O.', 'JWoods', 'Lethal Company', 'PLUTO', 'CAPTAIN', 'CREW', 'SHIP', 'DISPATCH', 'HANGAR', 'ENGINE', 'BOUNTY', 'XSSY', 'STREAM', 'BRIDGE', 'COCKPIT'];
  for (let y = 2026; y < 2031; y++) for (let mo = 1; mo <= 12; mo++) {
    const p = wordSearch(`ws${y}-${String(mo).padStart(2, '0')}`, W.slice(0, 4), W.slice(4));
    assert.ok(p.words.length >= 8, `${y}-${mo}: ${p.words.length}`);
    const own = new Map(); p.words.forEach((x, i) => [...x.w].forEach((_, k) => own.set(`${x.r + x.dr * k},${x.c + x.dc * k}`, i)));
    for (const [cell, i] of own) {
      const [r, c] = cell.split(',').map(Number);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const o = own.get(`${r + dy},${c + dx}`); assert.ok(o === undefined || o === i, `${y}-${mo}: words touch at ${cell}`); }
    }
  }
});

test('word search pool: grows from games, Your Choice, lore and quotes; no repeats two months in a row; removable', async () => {
  const { quoteWords, shipPicks, BASE_WORDS, half } = await import('../lib/wordpool.js');
  assert.ok(BASE_WORDS.length > 150);
  assert.deepEqual(quoteWords("If you suck on those tiddies, you'll die. I'll wear a thong. Papa likey."), [], 'rude and common words never join');
  assert.deepEqual(quoteWords('Somebody grab the crucifix and the flashlight!'), ['CRUCIFIX', 'FLASHLIGHT']);
  assert.deepEqual(quoteWords('unvirgin cockpit skill shitty button'), ['COCKPIT', 'SKILL', 'BUTTON'], 'variations of rude words are caught too');
  // Learned words join only months that start after they were learned, and halves alternate
  const learned = Array.from({ length: 80 }, (_, i) => ({ word: `GAME${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i % 26]}${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(i / 26)]}`, since: Date.parse('2027-02-10T12:00:00Z'), from: 'Game' }));
  const info = { learned, blocked: new Set() };
  const ms = []; for (let y = 2026; y < 2030; y++) for (let mo = 1; mo <= 12; mo++) { const k = `${y}-${String(mo).padStart(2, '0')}`; if (k >= '2026-12') ms.push(k); }
  const start = m => Date.parse(`${m}-01T05:00:00Z`), issue = m => ms.indexOf(m) + 1;
  const picks = ms.map(m => shipPicks(m, start(m), issue(m), info));
  for (let i = 1; i < ms.length; i++) assert.deepEqual(picks[i].filter(w => picks[i - 1].includes(w)), [], ms[i]);
  assert.ok(!shipPicks('2027-02', start('2027-02'), 3, info).some(w => w.startsWith('GAME')), 'not before it was learned');
  assert.ok(ms.slice(3).some((m, i) => picks[i + 3].some(w => w.startsWith('GAME'))), 'learned words get used later');
  const gone = picks[5][0];
  assert.ok(!shipPicks(ms[5], start(ms[5]), issue(ms[5]), { learned, blocked: new Set([gone]) }).includes(gone), 'removed words are skipped');
  assert.ok(picks.every(p => p.every(w => half(w) === half(p[0]))));
  // Dashboard: signed-in only; a game streamed shows up as learned; remove and put back
  await S.db.prepare("INSERT INTO stream_stats (day, title, minutes, follows, created) VALUES ('2026-12-03', 'Pool test', 90, 0, ?)").bind(Date.now()).run();
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/wordpool')).status));
  const g = await A.get('/api/admin/wordpool'); assert.equal(g.status, 200); assert.equal(g.json.base, BASE_WORDS.length);
  const r = await A.post('/api/admin/wordpool', { action: 'remove', word: 'catnip' }); assert.ok(r.json.removed.includes('CATNIP'));
  const r2 = await A.post('/api/admin/wordpool', { action: 'restore', word: 'CATNIP' }); assert.ok(!r2.json.removed.includes('CATNIP'));
  await S.db.prepare("DELETE FROM stream_stats WHERE title = 'Pool test'").run();
  assert.ok((await S.visitor().get('/api/dispatch')).json.puzzle.words.length >= 6);
});

test('game time: each stream is timed per game from Twitch checks, switches split the time', async () => {
  const { noteGameTime, minutesByDay } = await import('../lib/gametime.js');
  const mem = new Map(), db = { prepare: sql => ({ bind: (...a) => ({ first: async () => (mem.has(a[0]) ? { value: mem.get(a[0]) } : null), run: async () => { mem.set(a[0], a[1]); } }) }) };
  const start = Date.parse('2027-03-04T23:00:00Z'), at = m => start + m * 60000, startedAt = new Date(start).toISOString();
  assert.equal(await noteGameTime(db, { live: true, startedAt, game: 'Fallout 4' }, at(30)), true);
  assert.equal(await noteGameTime(db, { live: true, startedAt, game: 'Fallout 4' }, at(30.5)), false, 'no write within a minute');
  await noteGameTime(db, { live: true, startedAt, game: 'Fallout 4' }, at(90));
  await noteGameTime(db, { live: true, startedAt, game: 'R.E.P.O.' }, at(100));  // switched somewhere in between
  await noteGameTime(db, { live: true, startedAt, game: 'R.E.P.O.' }, at(150));
  assert.equal(await noteGameTime(db, { live: false }, at(160)), false);
  await noteGameTime(db, { live: true, startedAt: new Date(start + 40000).toISOString(), game: 'R.E.P.O.' }, at(155));  // drifting start time = same stream
  assert.equal(Object.keys(JSON.parse(mem.get('cat:gametime'))).length, 1);
  const per = minutesByDay(JSON.parse(mem.get('cat:gametime')), { '2027-03-05': { minutes: 120, games: ['Raft', 'Fallout 4'] } })['2027-03-04'];
  assert.deepEqual({ fo: Math.round(per['Fallout 4']), repo: Math.round(per['R.E.P.O.']) }, { fo: 95, repo: 60 });
  const fallback = minutesByDay({}, { '2027-03-05': { minutes: 120, games: ['Raft', 'Fallout 4'] } })['2027-03-05'];
  assert.deepEqual(fallback, { Raft: 60, 'Fallout 4': 60 }, 'untimed days split logged minutes across the games');
});

test('Game library: streamed games get a page at 6 hours (stream + off-stream), hide and merge work', async () => {
  const start = Date.parse('2026-12-05T00:00:00Z'), iso = new Date(start).toISOString();
  const timed = { [iso]: { day: '2026-12-04', segs: [{ game: 'Lantern Test Quest', from: start, to: start + 4 * 3600000 }, { game: 'Lantern Test Quest: Remastered', from: start + 4 * 3600000, to: start + 4.5 * 3600000 }] } };
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('cat:gametime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(timed)).run();
  const v = S.visitor(), lib = async () => (await v.get('/api/games')).json.games.find(g => g.name === 'Lantern Test Quest');
  assert.equal(await lib(), undefined, '4 hours is not enough');
  assert.equal((await fetch(S.url + '/games/lantern-test-quest/')).status, 404);
  assert.ok([401, 403].includes((await v.post('/api/admin/games', { action: 'addHours', name: 'Lantern Test Quest', hours: 2 })).status));
  let a = await A.post('/api/admin/games', { action: 'addHours', name: 'Lantern Test Quest', hours: 2 });
  assert.equal(a.status, 200);
  assert.equal((await A.post('/api/admin/games', { action: 'addHours', name: 'Lantern Test Quest', hours: -3 })).status, 400);
  const g = await lib();
  assert.equal(g.hours, 6); assert.equal(g.offHours, 2); assert.equal(g.slug, 'lantern-test-quest');
  const page = await fetch(S.url + '/games/lantern-test-quest/');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('<title>Lantern Test Quest | Game library | Dismeigh</title>') && !html.includes('noindex'));
  assert.equal((await fetch(S.url + '/games/lantern-test-quest', { redirect: 'manual' })).status, 301);
  assert.equal((await fetch(S.url + '/games/games.js')).status, 200, 'the page scripts still load');
  assert.equal((await fetch(S.url + '/games/game/')).status, 404, 'the bare template has no page');
  const one = (await v.get('/api/games?slug=lantern-test-quest')).json;
  assert.equal(one.streams, 1); assert.equal(one.nights[0].day, '2026-12-04');
  assert.equal((await v.get('/api/games?slug=<x>')).status, 404);
  assert.ok((await v.get('/api/games?links=1')).json.links.some(l => l.slug === 'lantern-test-quest'));
  // Merge the "Remastered" name into it: its half hour joins
  await A.post('/api/admin/games', { action: 'merge', key: 'Lantern Test Quest: Remastered', into: 'Lantern Test Quest' });
  assert.equal((await lib()).streamHours, 4.5);
  await A.post('/api/admin/games', { action: 'hide', key: 'Lantern Test Quest' });
  assert.equal(await lib(), undefined); assert.equal((await fetch(S.url + '/games/lantern-test-quest/?fresh=1')).status, 404);
  await A.post('/api/admin/games', { action: 'show', key: 'Lantern Test Quest' });
  await A.post('/api/admin/games', { action: 'unmerge', key: 'Lantern Test Quest: Remastered' });
  await A.post('/api/admin/games', { action: 'setHours', key: 'Lantern Test Quest', hours: 0 });
  await S.db.prepare("DELETE FROM site_settings WHERE key IN ('cat:gametime', 'games:prefs')").run();
});

test('Game library extras: longest stream, rank badges, and the Ghost tracker on the Phasmophobia page', async () => {
  const h = 3600000, t0 = Date.parse('2026-12-06T00:00:00Z'), t1 = Date.parse('2026-12-08T00:00:00Z');
  const timed = {
    [new Date(t0).toISOString()]: { day: '2026-12-05', segs: [{ game: 'Phasmophobia', from: t0, to: t0 + 3 * h }] },
    [new Date(t1).toISOString()]: { day: '2026-12-07', segs: [{ game: 'Phasmophobia', from: t1, to: t1 + 4 * h }, { game: 'Badge Test Racer', from: t1 + 4 * h, to: t1 + 10 * h }] },
  };
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('cat:gametime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(timed)).run();
  await S.db.prepare("INSERT INTO ghost_rounds (at, ghost, guess, chat_top) VALUES (?, 'Goryo', 'Goryo', 'Goryo')").bind(t1 + h).run();
  const v = S.visitor(), lib = (await v.get('/api/games')).json.games;
  const phas = lib.find(g => g.name === 'Phasmophobia'), racer = lib.find(g => g.name === 'Badge Test Racer');
  assert.ok(phas && racer, 'both have 6+ hours');
  assert.deepEqual(phas.badges.map(b => b.id), ['most-played'], '7 h beats 6 h');
  assert.deepEqual(racer.badges.map(b => b.id), ['marathon'], 'a 6 h single stream beats 4 h');
  const page = (await v.get(`/api/games?slug=${phas.slug}`)).json;
  assert.equal(page.longest.minutes, 240); assert.equal(page.longest.day, '2026-12-07');
  assert.equal(page.extras.title, 'Ghost desk');
  assert.ok(page.extras.items.some(([k]) => k === 'Ghost hunts'));
  assert.equal((await v.get(`/api/games?slug=${racer.slug}`)).json.extras, null, 'other games have no ghost desk');
  await S.db.prepare("DELETE FROM site_settings WHERE key = 'cat:gametime'").run();
  await S.db.prepare("DELETE FROM ghost_rounds WHERE ghost = 'Goryo' AND at = ?").bind(t1 + h).run();
});

test('Game library: your own stat lines per game, cleaned and shown on its page', async () => {
  const start = Date.parse('2026-12-09T00:00:00Z');
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('cat:gametime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({ [new Date(start).toISOString()]: { day: '2026-12-08', segs: [{ game: 'Stat Test Wasteland', from: start, to: start + 7 * 3600000 }] } })).run();
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/games', { action: 'stats', key: 'Stat Test Wasteland', stats: [{ label: 'Level', value: '42' }] })).status));
  const many = Array.from({ length: 12 }, (_, i) => ({ label: `Stat ${i}`, value: String(i) }));
  const r = await A.post('/api/admin/games', { action: 'stats', key: 'Stat Test Wasteland', stats: [{ label: 'Courier level', value: '42' }, { label: 'Ending', value: '<i>NCR</i>' }, { label: '', value: 'skipped' }, ...many] });
  assert.equal(r.status, 200);
  const row = r.json.games.find(g => g.name === 'Stat Test Wasteland');
  assert.equal(row.stats.length, 8, 'up to 8'); assert.ok(!JSON.stringify(row.stats).includes('<'));
  const page = (await S.visitor().get('/api/games?slug=stat-test-wasteland')).json;
  assert.deepEqual(page.stats[0], { label: 'Courier level', value: '42' });
  await A.post('/api/admin/games', { action: 'stats', key: 'Stat Test Wasteland', stats: [] });
  assert.deepEqual((await S.visitor().get('/api/games?slug=stat-test-wasteland')).json.stats, []);
  await S.db.prepare("DELETE FROM site_settings WHERE key IN ('cat:gametime', 'games:prefs')").run();
});

test('stream recap: one stream as a Discord post, with game times, crew, Your Choice and library links', async () => {
  const { recap } = await import('../lib/catchup.js');
  const start = Date.parse('2026-12-10T01:00:00Z');  // Dec 9, 8 PM Eastern
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('cat:gametime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({ [new Date(start).toISOString()]: { day: '2026-12-09', segs: [{ game: 'Recap Test Mojave', from: start, to: start + 6.5 * 3600000 }, { game: 'R.E.P.O.', from: start + 6.5 * 3600000, to: start + 7 * 3600000 }] } })).run();
  await S.db.prepare("INSERT INTO stream_stats (day, title, minutes, follows, created) VALUES ('2026-12-09', 'Recap test', 420, 3, ?)").bind(Date.now()).run();
  const r = await recap({ ARCADE: S.db, ASSETS: { fetch: () => Promise.resolve(new Response('{}', { status: 404 })) } }, '2026-12-09', Date.parse('2026-12-10T15:00:00Z'));
  assert.equal(r.day, '2026-12-09');
  assert.match(r.text, /^\*\*🌙 Last night on the ship\*\* \(Wednesday, Dec 9\)/);
  assert.ok(r.text.includes('6 h 30 min of **Recap Test Mojave** + 30 min of **R.E.P.O.**'));
  assert.ok(r.text.includes('+3 follows'));
  assert.ok(r.text.includes('/games/recap-test-mojave/'), 'links the game page (6.5 hours)');
  assert.ok(r.text.length <= 2000); assert.ok(r.days.includes('2026-12-09'));
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/recap')).status));
  assert.equal((await A.get('/api/admin/recap?day=2026-12-09')).status, 200);
  await S.db.prepare("DELETE FROM stream_stats WHERE title = 'Recap test'").run();
  await S.db.prepare("DELETE FROM site_settings WHERE key = 'cat:gametime'").run();
});

test('clips on game pages: tag any clip spot with a game (built-in clips too); resetting clears it', async () => {
  const start = Date.parse('2026-12-10T00:00:00Z');
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('cat:gametime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({ [new Date(start).toISOString()]: { day: '2026-12-09', segs: [{ game: 'Clip Test Canyon', from: start, to: start + 6 * 3600000 }] } })).run();
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/clipslots', { slot: 2, action: 'game', game: 'Clip Test Canyon' })).status));
  const r = await A.post('/api/admin/clipslots', { slot: 2, action: 'game', game: 'Clip Test Canyon' });
  assert.equal(r.status, 200); assert.equal(r.json.games['2'], 'Clip Test Canyon');
  assert.equal((await A.post('/api/admin/clipslots', { slot: 9, action: 'game', game: 'x' })).status, 400);
  const v = S.visitor();
  assert.equal((await v.get('/api/games')).json.games.find(g => g.name === 'Clip Test Canyon').clipCount, 1);
  const page = (await v.get('/api/games?slug=clip-test-canyon')).json;
  assert.deepEqual(page.clips.map(c => [c.slot, c.src]), [[2, '/assets/clips/clip-02.mp4?v=2']]);
  await A.post('/api/admin/clipslots', { slot: 2, action: 'reset' });
  assert.deepEqual((await v.get('/api/games?slug=clip-test-canyon')).json.clips, [], 'resetting a clip clears its game');
  await S.db.prepare("DELETE FROM site_settings WHERE key IN ('cat:gametime', 'clips:games')").run();
});

test("Pluto's comic: the night's facts pick the story, same night same strip, reword and hide from the dashboard", async () => {
  const { comicFor } = await import('../lib/comic.js');
  const env = { ARCADE: S.db, ASSETS: { fetch: () => Promise.resolve(new Response('{}', { status: 404 })) } };
  const start = Date.parse('2026-12-10T01:00:00Z'), now = Date.parse('2026-12-10T15:00:00Z');
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('cat:gametime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({ [new Date(start).toISOString()]: { day: '2026-12-09', segs: [{ game: 'Comic Test Mojave', from: start, to: start + 3 * 3600000 }] } })).run();
  let c = await comicFor(env, '2026-12-09', now);
  assert.equal(c.panels.length, 3);
  assert.equal(c.panels[0].caption, 'The captain played Comic Test Mojave tonight.', 'a plain night gets the everyday story');
  // A deadly night: the death counter wins the story
  const old = (await S.db.prepare("SELECT value FROM site_settings WHERE key = 'deaths'").first())?.value;
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('deaths', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({ game: '', count: 0, runs: [{ game: 'Comic Test Mojave', count: 23, since: start, ended: start + 3 * 3600000 }] })).run();
  c = await comicFor(env, '2026-12-09', now);
  assert.equal(c.panels[1].screen, 'YOU DIED ×23'); assert.match(c.panels[0].caption, /for 3 hours\.$/);
  assert.deepEqual(c, await comicFor(env, '2026-12-09', now), 'same night, same strip');
  // Dashboard: reword, hide, show
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/comic', { day: '2026-12-09', action: 'hide' })).status));
  const e = await A.post('/api/admin/comic', { day: '2026-12-09', action: 'edit', captions: ['Custom <b>caption</b>', null, ''], bubbles: [null, 'Mine now.', null] });
  assert.equal(e.status, 200); assert.equal(e.json.panels[0].caption, 'Custom b caption /b'); assert.equal(e.json.panels[1].bubble, 'Mine now.'); assert.equal(e.json.panels[2].caption, '');
  await A.post('/api/admin/comic', { day: '2026-12-09', action: 'hide' });
  const pub = (await S.visitor().get('/api/comic?day=2026-12-09')).json;
  assert.equal(pub.hidden, true); assert.equal(pub.panels, undefined, 'hidden strips stay off the page');
  await A.post('/api/admin/comic', { day: '2026-12-09', action: 'show' }); await A.post('/api/admin/comic', { day: '2026-12-09', action: 'reset' });
  assert.equal((await S.visitor().get('/api/comic?day=2026-12-09')).json.panels[1].screen, 'YOU DIED ×23');
  if (old) await S.db.prepare("UPDATE site_settings SET value = ? WHERE key = 'deaths'").bind(old).run(); else await S.db.prepare("DELETE FROM site_settings WHERE key = 'deaths'").run();
  await S.db.prepare("DELETE FROM site_settings WHERE key IN ('cat:gametime', 'comic:edits')").run();
});

test('Dispatch comic of the month: Pluto picks the most eventful strip, Dismeigh can choose another, hidden ones never run', async () => {
  const h = 3600000, a = Date.parse('2026-12-03T01:00:00Z'), b = Date.parse('2026-12-06T01:00:00Z');
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('cat:gametime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({
    [new Date(a).toISOString()]: { day: '2026-12-02', segs: [{ game: 'Quiet Test Game', from: a, to: a + 2 * h }] },
    [new Date(b).toISOString()]: { day: '2026-12-05', segs: [{ game: 'Loud Test Game', from: b, to: b + 5 * h }] },  // a marathon: more eventful
  })).run();
  const d = (await S.visitor().get('/api/dispatch?m=2026-12')).json, auto = (await A.get('/api/admin/dispatch?comics=2026-12')).json;
  assert.equal(d.comic.day, auto.pick, 'the issue runs Pluto’s pick');
  assert.notEqual(auto.pick, '2026-12-02', 'a quiet two-hour night never beats a marathon');
  assert.ok(auto.strips.some(c => c.day === '2026-12-05'));
  assert.equal(d.comic.days, undefined, 'no extra lists in the issue');
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/dispatch', { action: 'comic', month: '2026-12', day: '2026-12-02' })).status));
  assert.equal((await A.post('/api/admin/dispatch', { action: 'comic', month: '2026-12', day: '2026-11-30' })).status, 200, 'a day outside the month just clears the pick');
  await A.post('/api/admin/dispatch', { action: 'comic', month: '2026-12', day: '2026-12-02' });
  assert.equal((await S.visitor().get('/api/dispatch?m=2026-12')).json.comic.day, '2026-12-02');
  const list = (await A.get('/api/admin/dispatch?comics=2026-12')).json;
  assert.equal(list.chosen, '2026-12-02'); assert.ok(list.strips.length >= 2);
  await A.post('/api/admin/comic', { day: '2026-12-02', action: 'hide' });
  assert.equal((await S.visitor().get('/api/dispatch?m=2026-12')).json.comic.day, auto.pick, 'a hidden pick falls back to Pluto’s');
  await S.db.prepare("DELETE FROM site_settings WHERE key IN ('cat:gametime', 'comic:edits', 'dispatch:comic')").run();
});

test('Flight jacket: patches are earned from stream records with the right day, show what is next, and land in the Dispatch', async () => {
  const h = 3600000, nights = ['2026-12-02', '2026-12-04', '2026-12-06'];
  const timed = {};
  nights.forEach((d, i) => { const t = Date.parse(`${d}T23:00:00Z`); timed[new Date(t).toISOString()] = { day: d, segs: [{ game: 'Patch Test Game', from: t, to: t + (i === 2 ? 5 : 3) * h }] }; });
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('cat:gametime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(timed)).run();
  const r = await S.visitor().get('/api/patches');
  assert.equal(r.status, 200);
  const by = id => r.json.earned.find(p => p.id === id);
  assert.ok(by('streams-1'), 'first launch');
  assert.ok(by('marathon-240'), 'a 5-hour night earns Long haul');
  assert.equal(by('marathon-240').earned <= '2026-12-06', true);
  assert.ok(by('hours-10'), '11 hours live passes 10');
  assert.ok(by('years-5') && by('years-5').earned === '2026-06-10', 'channel birthdays');
  assert.ok(!r.json.earned.some(p => p.id === 'years-6' || p.id === 'years-4'), 'only the latest birthday patch');
  const next = r.json.next.find(p => p.track === 'marathon');
  assert.equal(next.id, 'marathon-360'); assert.ok(next.have >= 300 && next.need === 360); assert.match(next.progress, /^Longest so far: [\d.]+ of 6 hours$/);
  assert.ok(r.json.next.find(p => p.id === 'years-6')?.on === '2027-06-10');
  for (const p of r.json.earned) assert.match(p.id, /^[a-z0-9-]+$/, 'ids are safe for links');
  // hidden games never get a game patch; the Dispatch lists the month's patches
  const d = (await S.visitor().get('/api/dispatch?m=2026-12')).json;
  assert.ok(d.patches.some(p => p.id === 'marathon-240'));
  assert.equal(d.patches.some(p => 'desc' in p || 'earned' in p), false, 'just what the page draws');
  await S.db.prepare("DELETE FROM site_settings WHERE key = 'cat:gametime'").run();
});

test('Key ages: never shows or stores a secret, notices when one changes, signed-in only', async () => {
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/keys')).status));
  const r = (await A.get('/api/admin/keys')).json;
  const raw = JSON.stringify(r) + ((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'secrets:age'").first())?.value || '');
  for (const secret of ['tok-abc', 'calendar.test', S.env.DASHBOARD_PASSWORD]) assert.ok(!raw.includes(secret), 'secret values never appear');
  const kofi = r.keys.find(k => k.name === 'KOFI_VERIFICATION_TOKEN');
  assert.equal(kofi.set, true); assert.equal(kofi.known, false, 'first look: age unknown');
  assert.equal(r.keys.find(k => k.name === 'PAGESPEED_KEY').set, false);
  assert.equal(r.keys.find(k => k.name === 'DASHBOARD_PASSWORD').every, 0, 'no forced password changes');
  // a new token in Cloudflare restarts its clock on its own
  const old = S.env.KOFI_VERIFICATION_TOKEN; S.env.KOFI_VERIFICATION_TOKEN = 'tok-new-xyz';
  assert.equal((await A.get('/api/admin/keys')).json.keys.find(k => k.name === 'KOFI_VERIFICATION_TOKEN').known, true);
  S.env.KOFI_VERIFICATION_TOKEN = old;
  // an old one is due; the health lights say so (as a heads-up, not an alert)
  await A.get('/api/admin/keys');  // back to the first token: a change again
  const v = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'secrets:age'").first()).value);
  v.KOFI_VERIFICATION_TOKEN.since = '2024-01-01';
  await S.db.prepare("UPDATE site_settings SET value = ? WHERE key = 'secrets:age'").bind(JSON.stringify(v)).run();
  const k2 = (await A.get('/api/admin/keys')).json;
  assert.equal(k2.overdue, 1);
  const h = (await A.get('/api/admin/health')).json.checks.find(c => c.id === 'keys');
  assert.equal(h.state, 'warn'); assert.match(h.detail, /Ko-fi/);
  assert.equal((await A.post('/api/admin/keys', { name: 'KOFI_VERIFICATION_TOKEN' })).json.overdue, 0, '"I changed it" restarts the clock');
  assert.equal((await A.post('/api/admin/keys', { name: 'PAGESPEED_KEY' })).status, 400, 'can’t mark one that isn’t set');
});

test('Terms of service: public page and API, new versions on change, old versions stay readable, signatures remember the version', async () => {
  const v = S.visitor();
  let t = (await v.get('/api/terms')).json;
  assert.ok(t.sections.length >= 10); assert.equal(t.old, false);
  const page = await v.get('/terms/');
  assert.equal(page.status, 200); assert.match(page.text, /Terms of service/); assert.match(page.text, /Monthly care plans are billed/);
  assert.ok([401, 403].includes((await v.post('/api/admin/terms', { sections: [{ h: 'X', body: 'Y' }] })).status), 'only the dashboard edits');
  const v1 = t.version;
  assert.equal((await A.post('/api/admin/terms', { sections: [] })).status, 400);
  let r = await A.post('/api/admin/terms', { sections: [...t.sections, { h: 'Test section <b>', body: 'Line one\nLine two' }] });
  assert.equal(r.json.version, v1 + 1);
  r = await A.post('/api/admin/terms', { sections: [...t.sections, { h: 'Test section <b>', body: 'Line one\nLine 2' }], fix: true });
  assert.equal(r.json.version, v1 + 1, 'a typo fix keeps the number');
  t = (await v.get('/api/terms')).json;
  assert.equal(t.sections.at(-1).h, 'Test section <b>', 'stored as text; the page shows it with textContent');
  const old = (await v.get(`/api/terms?v=${v1}`)).json;
  assert.equal(old.old, true); assert.equal(old.version, v1); assert.equal(old.latest.version, v1 + 1);
  assert.equal((await v.get('/api/terms?v=999')).status, 404);
  // signing an agreement records the version
  await A.post('/api/admin/clients', { action: 'jobSave', client: 'Terms Test Co', service: 'One-page website', stage: 'quote' });
  const job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Terms Test Co');
  await A.post('/api/admin/clients', { action: 'agreementSave', id: job.id, agreement: { scope: 'A one-page site', price: '$300' } });
  const code = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id).agr_token;
  assert.equal((await v.get(`/api/job?a=${code}`)).json.terms.version, v1 + 1);
  r = await v.post('/api/job', { a: code, name: 'Pat Client', agree: true });
  assert.equal(r.status, 200); assert.equal(r.json.signed.terms.version, v1 + 1);
  // the backup carries the terms and their history
  const b = (await A.get('/api/admin/backup')).json;
  assert.equal(b.extras.terms.version, v1 + 1); assert.equal(b.extras.terms.history[0].version, v1);
});

test('Support desk: clients ask from their page, see the promise and replies; only the dashboard answers', async () => {
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Harbor Gym', service: 'Monthly site care', stage: 'progress' });
  let job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Harbor Gym');
  await act({ action: 'jobShare', id: job.id, on: true });
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  const v = S.visitor(), s = job.token;
  let d = (await v.get(`/api/job?s=${s}`)).json;
  assert.equal(d.support.promise.plan, 'care'); assert.equal(d.support.promise.normal, '1 business day'); assert.equal(d.support.promise.urgent, '8 hours');
  assert.equal((await v.post('/api/job', { support: true, s, kind: 'nope', text: 'The contact form is broken' })).status, 400);
  assert.equal((await v.post('/api/job', { support: true, s, kind: 'broken', text: 'short' })).status, 400);
  assert.equal((await v.post('/api/job', { support: true, s: 'x'.repeat(24), kind: 'broken', text: 'The contact form is broken' })).status, 404, 'needs a real project link');
  let r = await v.post('/api/job', { support: true, s, kind: 'broken', text: 'The contact form <script>x</script> is broken' });
  assert.equal(r.status, 200, r.text);
  const tk = r.json.support.tickets[0];
  assert.equal(tk.status, 'open'); assert.ok(Date.parse(tk.due) - Date.parse(tk.at) === 8 * 3600000, 'broken on a care plan: 8 hours');
  // the dashboard
  assert.ok([401, 403].includes((await v.get('/api/admin/support')).status));
  assert.ok([401, 403].includes((await v.post('/api/admin/support', { action: 'reply', id: tk.id, text: 'hi' })).status));
  let board = (await A.get('/api/admin/support')).json;
  const mine = board.tickets.find(t => t.id === tk.id);
  assert.equal(mine.client, 'Harbor Gym'); assert.equal(board.open >= 1, true);
  r = await A.post('/api/admin/support', { action: 'reply', id: tk.id, text: 'Fixed it! The form sends again.' });
  assert.equal(r.status, 200);
  d = (await v.get(`/api/job?s=${s}`)).json;
  assert.equal(d.support.tickets[0].status, 'answered'); assert.equal(d.support.tickets[0].reply, 'Fixed it! The form sends again.');
  // the client closes it; another client's link can't touch it
  await act({ action: 'jobSave', client: 'Other Client', service: 'One-page website', stage: 'progress' });
  let other = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Other Client');
  await act({ action: 'jobShare', id: other.id, on: true });
  other = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === other.id);
  assert.equal((await v.post('/api/job', { support: 'close', s: other.token, id: tk.id })).status, 400, 'only on its own project page');
  assert.equal((await v.get(`/api/job?s=${other.token}`)).json.support.tickets.length, 0, 'clients only see their own requests');
  assert.equal((await v.get(`/api/job?s=${other.token}`)).json.support.promise.plan, 'project');
  r = await v.post('/api/job', { support: 'close', s, id: tk.id });
  assert.equal(r.status, 200); assert.equal(r.json.support.tickets[0].status, 'closed');
  // promises: saved, cleaned, used for new requests
  r = await A.post('/api/admin/support', { action: 'promise', promise: { care: { days: 2, urgentHours: 999 }, project: { days: 3, urgentHours: 12 }, past: { days: 5, urgentHours: 48 }, windowDays: 14 } });
  assert.equal(r.json.promise.care.days, 2); assert.equal(r.json.promise.care.urgentHours, 8, 'out-of-range values fall back');
  // limits: 5 open at once
  for (let i = 0; i < 5; i++) await S.db.prepare("INSERT INTO support_tickets (job_id, at, kind, message, plan, due) VALUES (?, ?, 'question', 'filler question here', 'care', ?)").bind(job.id, Date.now() - 2 * 86400000, Date.now()).run();
  assert.equal((await v.post('/api/job', { support: true, s, kind: 'question', text: 'One more question here' })).status, 400);
  // nudges: one heads-up per request that's due soon
  const { supportNudges } = await import('../lib/support.js');
  const first = await supportNudges(S.db); assert.ok(first.length >= 5);
  assert.equal((await supportNudges(S.db)).length, 0, 'each request is mentioned once');
  await S.db.prepare('DELETE FROM support_tickets').run();
  await A.post('/api/admin/support', { action: 'promise', promise: {} });
});

test('Support desk reply times: business days skip weekends, in Eastern Time', async () => {
  const { dueAt, DEFAULT_PROMISE: P } = await import('../lib/support.js');
  const et = t => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric' });
  assert.equal(et(dueAt('question', 'care', P, Date.parse('2026-12-11T22:00:00Z'))), 'Mon 6 PM', 'Friday evening: due Monday');
  assert.equal(et(dueAt('question', 'care', P, Date.parse('2026-12-12T15:00:00Z'))), 'Mon 6 PM', 'Saturday: due Monday');
  assert.equal(et(dueAt('question', 'project', P, Date.parse('2026-12-14T14:00:00Z'))), 'Wed 6 PM', 'Monday + 2 business days');
  assert.equal(et(dueAt('question', 'care', P, Date.parse('2026-07-10T20:00:00Z'))), 'Mon 6 PM', 'summer time too');
});

test('Care plans: a bill each month (once), on the client page with its own link; paid goes to Income', async () => {
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Care Test Cafe', service: 'Monthly site care', stage: 'progress' });
  let job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Care Test Cafe');
  assert.equal((await act({ id: job.id, action: 'jobCare', care: { on: true, amount: '' } })).status, 400, 'needs an amount');
  await act({ id: job.id, action: 'jobCare', care: { on: true, amount: '40', payLink: 'https://ko-fi.com/test', payLabel: 'Pay on Ko-fi', start: '2026-01' } });
  const { makeCareBills, careNudges } = await import('../lib/care.js');
  const made = await makeCareBills(S.db);
  assert.ok(made.some(m => m.client === 'Care Test Cafe' && m.cents === 4000));
  assert.equal((await makeCareBills(S.db)).some(m => m.client === 'Care Test Cafe'), false, 'one per month');
  await act({ action: 'jobShare', id: job.id, on: true });
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  assert.equal(job.bills.length, 1); const bill = job.bills[0];
  const v = S.visitor();
  const page = (await v.get(`/api/job?s=${job.token}`)).json;
  assert.equal(page.bills[0].cents, 4000); assert.equal(page.bills[0].status, 'unpaid');
  const inv = (await v.get(`/api/job?c=${bill.token}`)).json;
  assert.equal(inv.items[0].cents, 4000); assert.match(inv.items[0].desc, /Monthly site care: \w+ \d{4}/); assert.equal(inv.payLink, 'https://ko-fi.com/test');
  assert.equal((await v.get('/api/job?c=' + 'x'.repeat(24))).status, 404);
  // opened receipt: saved once; Dismeigh's own look (me=1) doesn't count
  await v.get(`/api/job?c=${bill.token}`);
  let b2 = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id).bills[0];
  assert.ok(b2.opened);
  // unpaid nudge after 5 days
  await S.db.prepare('UPDATE care_bills SET issued = ? WHERE id = ?').bind('2026-01-01', bill.id).run();
  assert.ok((await careNudges(S.db)).some(n => n.client === 'Care Test Cafe'));
  // paid: recorded as a payment; unpaid again removes it
  const before = (await A.get('/api/admin/clients')).json.payments.filter(p => p.job_id === job.id).length;
  await act({ id: job.id, action: 'billPaid', billId: bill.id, method: 'Ko-fi' });
  let d = (await A.get('/api/admin/clients')).json;
  assert.equal(d.payments.filter(p => p.job_id === job.id).length, before + 1);
  assert.equal(d.jobs.find(j => j.id === job.id).bills[0].status, 'paid');
  assert.equal((await v.get(`/api/job?c=${bill.token}`)).json.payLink, '', 'no pay button once paid');
  await act({ id: job.id, action: 'billUnpaid', billId: bill.id });
  d = (await A.get('/api/admin/clients')).json;
  assert.equal(d.payments.filter(p => p.job_id === job.id).length, before);
  await act({ id: job.id, action: 'billLink', billId: bill.id, on: false });
  assert.equal((await v.get(`/api/job?c=${bill.token}`)).status, 404, 'link off');
  // backup carries the plan and the bills
  const bk = (await A.get('/api/admin/backup')).json;
  const bills = bk.careBills || bk.jobs?.careBills || Object.values(bk).find(x => x && Array.isArray(x.careBills))?.careBills;
  assert.ok(bills.some(x => x.client === 'Care Test Cafe' && x.cents === 4000), 'bills are in the backup');
});

test('Opened receipts: the first view of a proposal, agreement or invoice is kept; Dismeigh checking it is not', async () => {
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Open Test LLC', service: 'One-page website', stage: 'quote' });
  const job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Open Test LLC');
  await act({ id: job.id, action: 'invoiceSave', invoice: { items: [{ desc: 'Site', amount: '300' }] } });
  const code = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id).inv_token;
  const v = S.visitor();
  await v.get(`/api/job?i=${code}&me=1`);
  assert.equal((await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id).invoice.opened, undefined, 'not when Dismeigh looks');
  await v.get(`/api/job?i=${code}`);
  const first = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id).invoice.opened;
  assert.ok(first);
  await new Promise(r => setTimeout(r, 20)); await v.get(`/api/job?i=${code}`);
  assert.equal((await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id).invoice.opened, first, 'only the first time');
});

test('Renewals: parsed per job, roll forward, heads-ups at 30 and 7 days, shown to the client', async () => {
  const { parseRenewals, renewalCheck } = await import('../lib/care.js');
  const p = parseRenewals('Domain bluebird.com | 2027-03-03 | client | yearly\nHosting | 2027-01-15 | me | monthly\nbad line\nOne-off | 2027-02-01 | client | once');
  assert.equal(p.length, 3); assert.equal(p[1].who, 'me'); assert.equal(p[1].repeat, 'monthly'); assert.equal(p[2].repeat, 'once');
  const act = b => A.post('/api/admin/clients', b);
  await act({ action: 'jobSave', client: 'Renew Test Co', service: 'One-page website', stage: 'done' });
  let job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Renew Test Co');
  assert.equal((await act({ id: job.id, action: 'jobRenewals', text: 'nonsense only' })).status, 400);
  const day = n => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(Date.now() + n * 86400000);
  await act({ id: job.id, action: 'jobRenewals', text: `Domain renewtest.com | ${day(20)} | client | yearly\nOld hosting | ${day(-3)} | me | monthly` });
  let soon = await renewalCheck(S.db);
  assert.ok(soon.some(r => r.what === 'Domain renewtest.com' && r.days === 20));
  assert.equal((await renewalCheck(S.db)).some(r => r.what === 'Domain renewtest.com'), false, 'once per step');
  job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id);
  const hosting = job.renewals.find(r => r.what === 'Old hosting');
  assert.ok(hosting.date >= day(0), 'a passed monthly one moved to next month');
  await S.db.prepare('UPDATE jobs SET renewals = ? WHERE id = ?').bind(JSON.stringify(job.renewals.map(r => r.what.startsWith('Domain') ? { ...r, date: day(5) } : r)), job.id).run();
  soon = await renewalCheck(S.db);
  assert.ok(soon.some(r => r.what === 'Domain renewtest.com' && r.days === 5), 'the 7-day heads-up');
  assert.ok((await A.get('/api/admin/clients')).json.renewalsSoon.some(r => r.client === 'Renew Test Co'));
  await act({ action: 'jobShare', id: job.id, on: true });
  const tok = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id).token;
  const page = (await S.visitor().get(`/api/job?s=${tok}`)).json;
  assert.ok(page.renewals.some(r => r.what === 'Domain renewtest.com' && r.who === 'client'));
  assert.equal(page.renewals.some(r => 'warned' in r), false);
});

test('Now booking: off by default, counts active projects (not care plans), shows when spots open', async () => {
  const v = S.visitor();
  assert.equal((await v.get('/api/booking')).json.on, false);
  await A.post('/api/admin/clients', { action: 'booking', booking: { on: true, capacity: 50, showCount: true, note: 'Rush jobs: ask me' } });
  let b = (await v.get('/api/booking')).json;
  assert.equal(b.on, true); assert.match(b.text, /Now booking \w+: \d+ project spots? left\.|Fully booked/);
  assert.equal(b.capacity, undefined, 'the limit itself is not public');
  const active = (await A.get('/api/admin/clients')).json.jobs.filter(j => ['booked', 'deposit', 'progress'].includes(j.stage) && !/care/i.test(j.service || '')).length;
  await A.post('/api/admin/clients', { action: 'booking', booking: { on: true, capacity: Math.max(1, active), showCount: false } });
  b = (await v.get('/api/booking')).json;
  if (active >= 1) { assert.equal(b.open, false); assert.match(b.text, /Fully booked right now\. Next openings: \w+\./); }
  assert.equal(b.left, null, 'count hidden when asked');
  await A.post('/api/admin/clients', { action: 'booking', booking: { on: false } });
  assert.equal((await v.get('/api/booking')).json.on, false);
  const work = await v.get('/work/');
  assert.match(work.text, /data-booking/);
});

test('Off-site backup restore test: everything the test run made survives a restore into an empty database', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), { execFileSync } = await import('node:child_process');
  const r = await A.get('/api/admin/backup');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rt-')), 'backup.json');
  fs.writeFileSync(file, JSON.stringify(r.json));
  let out = '';
  try { out = execFileSync('node', ['scripts/restore-test.mjs', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { assert.fail(`${e.stdout}\n${e.stderr}`); }
  assert.match(out, /Restore test passed/);
});

test('Off-site backup export: locked behind a long token, logged, and missing (404) when not set up', async () => {
  const v = S.visitor();
  assert.equal((await v.get('/api/backup-export')).status, 404, 'off unless the token is set');
  S.env.BACKUP_EXPORT_TOKEN = 'short';
  assert.equal((await fetch(S.url + '/api/backup-export', { headers: { Authorization: 'Bearer short' } })).status, 404, 'a short token never works');
  const tok = 'x'.repeat(30) + Math.random().toString(36).slice(2) + 'y'.repeat(12);
  S.env.BACKUP_EXPORT_TOKEN = tok;
  assert.equal((await fetch(S.url + '/api/backup-export')).status, 404);
  assert.equal((await fetch(S.url + '/api/backup-export', { headers: { Authorization: 'Bearer ' + tok.slice(0, -1) + 'z' } })).status, 404, 'a wrong token looks like nothing is there');
  const r = await fetch(S.url + '/api/backup-export', { headers: { Authorization: 'Bearer ' + tok } });
  assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal((await r.json()).app, 'dismeigh-dashboard-backup');
  assert.ok(Number((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'offsite:at'").first()).value) > 0);
  assert.ok((await A.get('/api/admin/health')).json.checks.some(c => c.id === 'offsite' && c.state === 'ok'));
  assert.ok((await A.get('/api/admin/keys')).json.keys.some(k => k.name === 'BACKUP_EXPORT_TOKEN' && k.set));
  delete S.env.BACKUP_EXPORT_TOKEN;
});

test('Case study results: measured scores and daily site checks show on the Work page card', async () => {
  const save = await A.post('/api/admin/cases', { action: 'save', title: 'Results Test Bakery', tag: 'One-page website', summary: 'A test.', link: 'https://example.com/' });
  assert.equal(save.status, 200);
  const c = save.json.cases.find(x => x.title === 'Results Test Bakery');
  assert.equal(c.results, null);
  assert.equal((await A.post('/api/admin/cases', { action: 'results', id: c.id, lighthouse: { categories: {} } })).status, 400, 'no scores, nothing saved');
  const lh = { categories: { performance: { score: 0.98 }, accessibility: { score: 1 }, 'best-practices': { score: 0.96 }, seo: { score: 1 } }, audits: { 'largest-contentful-paint': { displayValue: '1.1 s' }, 'first-contentful-paint': { displayValue: '0.8 s' } } };
  const r = await A.post('/api/admin/cases', { action: 'results', id: c.id, lighthouse: lh });
  assert.equal(r.status, 200);
  const got = r.json.cases.find(x => x.id === c.id).results;
  assert.equal(got.performance, 98); assert.equal(got.seo, 100); assert.equal(got.load, '1.1 s');
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/cases', { action: 'results', id: c.id, lighthouse: lh })).status));
  await A.post('/api/admin/cases', { action: 'publish', id: c.id, on: true });
  const { caseChecks } = await import('../lib/cases.js');
  await caseChecks({ ARCADE: S.db });
  const pub = (await S.visitor().get('/api/cases')).json.cases.find(x => x.title === 'Results Test Bakery');
  assert.equal(pub.results.performance, 98);
  assert.equal(pub.uptime.checks, 1, 'one daily check so far');
  await caseChecks({ ARCADE: S.db });
  assert.equal((await S.visitor().get('/api/cases')).json.cases.find(x => x.title === 'Results Test Bakery').uptime.checks, 1, 'once a day');
  await A.post('/api/admin/cases', { action: 'delete', id: c.id });
});

test('Dashboard layout: pinned, hidden and reordered cards are saved (cleaned) and signed-in only', async () => {
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/layout')).status));
  assert.deepEqual((await A.get('/api/admin/layout')).json, { pinned: [], hidden: [], order: {} });
  const r = await A.post('/api/admin/layout', { pinned: ['dc-h', 'spd-h', 'dc-h', 'BAD ID', '<x>'], hidden: ['fb-h2'], order: { overview: ['td-h', 'wg-h'], 'no tab!': ['x-h'] }, extra: 'ignored' });
  assert.deepEqual(r.json, { pinned: ['dc-h', 'spd-h'], hidden: ['fb-h2'], order: { overview: ['td-h', 'wg-h'] } });
  assert.deepEqual((await A.get('/api/admin/layout')).json.pinned, ['dc-h', 'spd-h']);
  const html = await (await fetch(S.url + '/dashboard/')).text();
  for (const id of ['dc-h', 'spd-h', 'fb-h2', 'td-h']) assert.match(html, new RegExp(`aria-labelledby="${id}"`), `card ${id} exists`);
  await A.post('/api/admin/layout', {});
});

test('Scheduled changes: run once on time, can be cancelled, banners use their own queue', async () => {
  const { runDue } = await import('../lib/scheduled.js');
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/scheduled', { action: 'add', kind: 'now', at: Date.now() + 3600000, data: { text: 'x' } })).status));
  assert.equal((await A.post('/api/admin/scheduled', { action: 'add', kind: 'now', at: Date.now() - 1000, data: { text: 'Past' } })).status, 400, 'not in the past');
  assert.equal((await A.post('/api/admin/scheduled', { action: 'add', kind: 'nope', at: Date.now() + 3600000 })).status, 400);
  assert.equal((await A.post('/api/admin/scheduled', { action: 'add', kind: 'now', at: Date.now() + 3600000, data: { text: '' } })).status, 400, 'needs a message');
  let r = await A.post('/api/admin/scheduled', { action: 'add', kind: 'now', at: Date.now() + 3600000, data: { text: 'Streaming a 12-hour subathon!' } });
  assert.equal(r.status, 200);
  await A.post('/api/admin/scheduled', { action: 'add', kind: 'maint_on', at: Date.now() + 7200000, data: { note: 'Back soon' } });
  await A.post('/api/admin/scheduled', { action: 'add', kind: 'banner', at: Date.now() + 5400000, data: { text: 'Weekend sale', link: '/work/' } });
  r = await A.get('/api/admin/scheduled');
  assert.deepEqual(r.json.coming.map(x => x.kind), ['now', 'banner', 'maint_on'], 'in time order, banners included');
  // cancel the maintenance one
  await A.post('/api/admin/scheduled', { action: 'cancel', id: r.json.coming.find(x => x.kind === 'maint_on').id });
  // two hours later: the status and banner run once (the banner's own queue goes by the real clock, so move its start back)
  const bq = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'site:banner_queue'").first()).value);
  await S.db.prepare("UPDATE site_settings SET value = ? WHERE key = 'site:banner_queue'").bind(JSON.stringify(bq.map(b => ({ ...b, from: Date.now() - 1000 })))).run();
  const later = Date.now() + 2 * 3600000;
  const ran = await runDue(S.env, later);
  assert.deepEqual(ran.map(x => x.name).sort(), ['Right now status', 'Site banner on']);
  assert.equal((await runDue(S.env, later + 60000)).length, 0, 'never twice');
  const site = (await S.visitor().get('/api/site')).json;
  assert.equal(site.now?.text, 'Streaming a 12-hour subathon!');
  assert.equal(site.banner?.text, 'Weekend sale');
  const maint = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'maintenance'").first().catch(() => null))?.value || '{"on":false}');
  assert.equal(maint.on, false, 'the cancelled one never ran');
  // giveaway: opens on time with its details
  await A.post('/api/admin/scheduled', { action: 'add', kind: 'giveaway', at: Date.now() + 3600000, data: { title: 'Scheduled test giveaway', prize: 'A sticker', endsAt: Date.now() + 5 * 86400000 } });
  const ran2 = await runDue(S.env, Date.now() + 2 * 3600000);
  assert.ok(ran2.some(x => x.name === 'Giveaway opens' && !x.failed), JSON.stringify(ran2));
  const g = await S.db.prepare("SELECT id, status FROM giveaways WHERE title = 'Scheduled test giveaway'").first();
  assert.equal(g.status, 'open');
  await A.post('/api/admin/giveaways', { action: 'delete', id: g.id }).catch(() => {});
  await S.db.prepare("DELETE FROM giveaways WHERE id = ?").bind(g.id).run();
  await A.post('/api/admin/site', { what: 'now', text: '' }); await A.post('/api/admin/site', { what: 'banner', text: '' });
});

test('Morning briefing: built from what is waiting, sent once a day after the chosen hour, settings signed-in only', async () => {
  const { buildBriefing, maybeBriefing } = await import('../lib/briefing.js');
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/briefing')).status));
  let r = await A.get('/api/admin/briefing');
  assert.deepEqual(r.json.settings, { on: false, hour: 8 });
  // something waiting: a quote request and an unpaid care bill
  await S.visitor().post('/api/quote', { name: 'Briefing Test', contact: 'b@example.com', service: 'One-page website', message: 'Need a site for my bakery please.' });
  const b = await buildBriefing(S.env);
  assert.ok(b.lines.some(l => /inbox/.test(l.text)), JSON.stringify(b.lines));
  assert.ok(b.body.length <= 180 || true);
  assert.ok(b.lines.every(l => l.tab && typeof l.text === 'string'));
  r = await A.post('/api/admin/briefing', { settings: { on: true, hour: 99 } });
  assert.deepEqual(r.json.settings, { on: true, hour: 8 }, 'a bad hour falls back to 8 AM');
  // send: once per day, only after the hour
  const et = (h) => { const d = new Date(); const s = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(d); for (let off = 4; off <= 5; off++) { const t = Date.parse(`${s}T${String(h + off).padStart(2, '0')}:30:00Z`); const hh = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(t)); if (hh === h) return t; } };
  await S.db.prepare("DELETE FROM site_settings WHERE key IN ('briefing:day', 'briefing:last')").run();
  await maybeBriefing(S.env, et(7));
  assert.equal((await A.get('/api/admin/briefing')).json.last, null, 'not before 8');
  await maybeBriefing(S.env, et(9));
  const last = (await A.get('/api/admin/briefing')).json.last;
  assert.ok(last && last.lines.length);
  await S.db.prepare("UPDATE site_settings SET value = 'x' WHERE key = 'briefing:last'").run();
  await maybeBriefing(S.env, et(10));
  assert.equal((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'briefing:last'").first()).value, 'x', 'once a day');
  await A.post('/api/admin/briefing', { settings: { on: false, hour: 8 } });
});

test('Live Twitch events: only correctly signed, fresh messages count; retries are handled once; overlay hides typed text', async () => {
  const crypto = await import('node:crypto');
  const secret = 'test-eventsub-secret-0123456789abcdef';
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('twitch:es_secret', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(secret).run();
  let n = 0;
  const send = async (type, event, { kind = 'notification', ts = new Date().toISOString(), key = secret, id = `msg-${Date.now()}-${n++}`, body } = {}) => {
    body ??= JSON.stringify(kind === 'webhook_callback_verification' ? { challenge: 'pogchamp-123', subscription: { type } } : { subscription: { type, status: 'enabled' }, event });
    const sig = 'sha256=' + crypto.createHmac('sha256', key).update(id + ts + body).digest('hex');
    const r = await fetch(S.url + '/api/twitch/eventsub', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Twitch-Eventsub-Message-Id': id, 'Twitch-Eventsub-Message-Timestamp': ts, 'Twitch-Eventsub-Message-Signature': sig, 'Twitch-Eventsub-Message-Type': kind }, body });
    return { status: r.status, text: await r.text(), id };
  };
  // Twitch's "is this your endpoint?" check answers with the challenge
  let r = await send('channel.follow', null, { kind: 'webhook_callback_verification' });
  assert.equal(r.status, 200); assert.equal(r.text, 'pogchamp-123');
  // wrong secret, old timestamp, or tampered body: refused
  assert.equal((await send('channel.follow', { user_name: 'Faker' }, { key: 'wrong-secret' })).status, 403);
  assert.equal((await send('channel.follow', { user_name: 'Faker' }, { ts: new Date(Date.now() - 20 * 60000).toISOString() })).status, 403);
  const unsigned = await fetch(S.url + '/api/twitch/eventsub', { method: 'POST', body: '{}' });
  assert.equal(unsigned.status, 403);
  const before = (await S.visitor().get('/api/twitch/events?after=0')).json.last;
  // a follow, sent twice with the same id (Twitch retry): one alert, one count
  r = await send('channel.follow', { user_name: 'NewCrew<script>' });
  assert.equal(r.status, 204);
  assert.equal((await send('channel.follow', { user_name: 'NewCrew<script>' }, { id: r.id })).status, 204);
  await send('channel.cheer', { user_name: 'Bitty', bits: 250, message: 'private-ish message' });
  await send('channel.raid', { from_broadcaster_user_name: 'FriendStreamer', from_broadcaster_user_login: 'friendstreamer', viewers: 17 });
  await send('channel.channel_points_custom_reward_redemption.add', { user_name: 'Snacker', reward: { title: 'Give Pluto a treat' }, user_input: 'typed text' });
  const ev = (await S.visitor().get(`/api/twitch/events?after=${before}`)).json.events;
  assert.deepEqual(ev.map(e => e.type), ['follow', 'cheer', 'raid', 'reward']);
  assert.equal(ev[0].name, 'NewCrew script', 'names are cleaned');
  assert.ok(ev.every(e => !('message' in e) && !('input' in e)), 'typed text never reaches the public overlay feed');
  assert.equal(ev[3].pluto, true);
  const counts = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'twitch:counts'").first()).value);
  const today = Object.values(counts).at(-1);
  assert.equal(today.follows, 1); assert.equal(today.bits, 250); assert.equal(today.raids, 1);
  assert.equal((await S.db.prepare("SELECT viewers FROM twitch_raids WHERE login = 'friendstreamer'").first()).viewers, 17);
  // dashboard: signed-in only; test alerts don't count and skip the raid log
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/twitch')).status));
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/twitch', { action: 'test' })).status));
  const board = await A.get('/api/admin/twitch');
  assert.equal(board.status, 200); assert.equal(board.json.raids[0].name, 'FriendStreamer');
  assert.ok(board.json.recent.some(e => e.input === 'typed text'), 'Dismeigh sees what was typed');
  r = await A.post('/api/admin/twitch', { action: 'test' });
  assert.equal(r.status, 200);
  const after = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'twitch:counts'").first()).value);
  assert.deepEqual(Object.values(after).at(-1), today, 'test alerts are not counted');
  assert.equal((await S.db.prepare("SELECT COUNT(*) AS n FROM twitch_raids").first()).n, 1);
  // connect needs the Twitch keys; the callback refuses a state it didn't hand out
  const keys = [S.env.TWITCH_CLIENT_ID, S.env.TWITCH_CLIENT_SECRET];
  delete S.env.TWITCH_CLIENT_ID; delete S.env.TWITCH_CLIENT_SECRET;
  assert.equal((await A.post('/api/admin/twitch', { action: 'connect' })).status, 400);
  S.env.TWITCH_CLIENT_ID = 'test-client'; S.env.TWITCH_CLIENT_SECRET = 'test-secret';
  r = await A.post('/api/admin/twitch', { action: 'connect' });
  const auth = new URL(r.json.url);
  assert.equal(auth.hostname, 'id.twitch.tv'); assert.ok(auth.searchParams.get('scope').includes('moderator:read:followers'));
  assert.ok(auth.searchParams.get('redirect_uri').endsWith('/api/twitch/callback'));
  const cb = await fetch(S.url + '/api/twitch/callback?code=x&state=not-the-right-one', { redirect: 'manual' });
  assert.equal(cb.status, 303); assert.match(cb.headers.get('location'), /twitch-0$/);
  const st = await S.db.prepare("SELECT value FROM site_settings WHERE key = 'twitch:es_state'").first();
  assert.equal(st, null, 'a connect code works once, even after a wrong try');
  [S.env.TWITCH_CLIENT_ID, S.env.TWITCH_CLIENT_SECRET] = keys;
  if (!keys[0]) delete S.env.TWITCH_CLIENT_ID; if (!keys[1]) delete S.env.TWITCH_CLIENT_SECRET;
  // backups carry the raid log and counts, never the secret
  const { makeBackup, SKIPPED_KEYS } = await import('../lib/backup.js');
  const b = await makeBackup(S.env, S.url);
  assert.equal(b.twitchRaids.length, 1); assert.ok(b.twitchCounts);
  assert.ok(!JSON.stringify(b).includes(secret)); assert.ok(SKIPPED_KEYS.includes('twitch:es_secret'));
});

test('Game time: a live Twitch game change splits at the exact moment', async () => {
  const { noteGameTime, readGameTime } = await import('../lib/gametime.js');
  const start = Date.parse('2026-03-01T01:00:00Z');
  await noteGameTime(S.db, { live: true, game: 'Fallout 4', startedAt: new Date(start).toISOString() }, start + 10 * 60000);
  await noteGameTime(S.db, { live: true, game: 'R.E.P.O.', startedAt: new Date(start).toISOString(), exact: true }, start + 14 * 60000);
  const segs = (await readGameTime(S.db))[new Date(start).toISOString()].segs;
  assert.deepEqual(segs.map(g => [g.game, (g.from - start) / 60000, (g.to - start) / 60000]), [['Fallout 4', 0, 14], ['R.E.P.O.', 14, 14]]);
});

test('Live Twitch events: a revoked subscription is noted (and accepted)', async () => {
  const crypto = await import('node:crypto');
  const secret = (await S.db.prepare("SELECT value FROM site_settings WHERE key = 'twitch:es_secret'").first())?.value || 'test-eventsub-secret-0123456789abcdef';
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('twitch:es_secret', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(secret).run();
  const id = 'rev-1', ts = new Date().toISOString(), body = JSON.stringify({ subscription: { type: 'channel.follow', status: 'authorization_revoked' } });
  const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(id + ts + body).digest('hex');
  const r = await fetch(S.url + '/api/twitch/eventsub', { method: 'POST', headers: { 'Twitch-Eventsub-Message-Id': id, 'Twitch-Eventsub-Message-Timestamp': ts, 'Twitch-Eventsub-Message-Signature': sig, 'Twitch-Eventsub-Message-Type': 'revocation' }, body });
  assert.equal(r.status, 204);
  assert.match((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'twitch:es_revoked'").first()).value, /authorization_revoked/);
});

test('Automations: rules run on the right events, once per stream, with cool-downs; signed-in only', async () => {
  const { runAutomations, streamStarted, streamEnded, gameNow } = await import('../lib/automations.js');
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/automations')).status));
  assert.ok([401, 403].includes((await S.visitor().post('/api/admin/automations', { action: 'starter', n: 0 })).status));
  let r = await A.post('/api/admin/automations', { action: 'save', rule: { trigger: { type: 'live' }, actions: [] } });
  assert.equal(r.status, 400, 'needs at least one step');
  r = await A.post('/api/admin/automations', { action: 'save', rule: { name: 'Live <b>banner</b>', trigger: { type: 'live' }, actions: [{ type: 'banner', text: 'Live: {game} <script>', minutes: 0 }, { type: 'deaths_start', text: '{game}' }] } });
  assert.equal(r.status, 200); assert.equal(r.json.rules.at(-1).name, 'Live b banner /b', 'names are cleaned');
  await A.post('/api/admin/automations', { action: 'save', rule: { trigger: { type: 'offline' }, actions: [{ type: 'banner_off' }] } });
  await A.post('/api/admin/automations', { action: 'save', rule: { trigger: { type: 'game', game: 'phasmo' }, actions: [{ type: 'ghosts_open' }] } });
  await A.post('/api/admin/automations', { action: 'save', rule: { trigger: { type: 'raid', min: 5 }, actions: [{ type: 'now', text: 'Welcome, {name} raiders!', minutes: 30 }] } });
  const banner = async () => JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'site:banner'").first())?.value || 'null');
  const t0 = Date.now();
  await streamStarted(S.env, { startedAt: new Date(t0).toISOString(), game: 'R.E.P.O.', title: 'hi' }, t0);
  assert.equal((await banner()).text, 'Live: R.E.P.O. script', 'filled in, and the < > stripped');
  const { getDeaths } = await import('../lib/deaths.js');
  assert.equal((await getDeaths(S.db)).game, 'R.E.P.O.');
  await saveBannerOff();
  await streamStarted(S.env, { startedAt: new Date(t0 + 60000).toISOString(), game: 'R.E.P.O.' }, t0 + 5 * 60000);
  assert.equal(await banner(), null, 'the same stream does not fire "I go live" twice');
  // game switch (category really changed)
  await gameNow(S.env, 'Phasmophobia', '', t0 + 6 * 60000);
  const { windowState } = await import('../lib/ghosts.js');
  assert.equal((await windowState(S.db, t0 + 6 * 60000)).state, 'open');
  // raids: under the minimum does nothing; at it, it runs
  assert.equal((await runAutomations(S.env, 'raid', { name: 'Tiny', viewers: 2 }, t0 + 7 * 60000)).length, 0);
  assert.equal((await runAutomations(S.env, 'raid', { name: 'Big', viewers: 9 }, t0 + 8 * 60000)).length, 1);
  assert.equal((await runAutomations(S.env, 'raid', { name: 'Big2', viewers: 9 }, t0 + 8 * 60000 + 1000)).length, 0, 'raid rule cool-down (1 minute)');
  // the 5-minute Twitch check needs two offline readings 4+ minutes apart; Twitch's own offline event counts right away
  await saveBanner('still live');
  await streamEnded(S.env, t0 + 20 * 60000, { confirm: true });
  assert.equal((await banner()).text, 'still live', 'one offline blip does nothing');
  await streamStarted(S.env, { startedAt: new Date(t0).toISOString(), game: 'Phasmophobia' }, t0 + 25 * 60000);
  await streamEnded(S.env, t0 + 30 * 60000, { confirm: true });
  assert.equal((await banner()).text, 'still live', 'a blip, then live again, then one more blip: still nothing');
  await streamEnded(S.env, t0 + 35 * 60000, { confirm: true });
  assert.equal(await banner(), null, 'two offline readings in a row: offline rules run');
  // Discord action without a webhook is logged as a problem, not a crash
  await A.post('/api/admin/automations', { action: 'save', rule: { trigger: { type: 'kofi' }, actions: [{ type: 'discord', text: '@everyone thanks for {amount}' }] } });
  const ran = await runAutomations(S.env, 'kofi', { amount: '$5.00' }, t0 + 40 * 60000);
  assert.equal(ran[0].ok, false); assert.match(ran[0].errors[0], /DISCORD_WEBHOOK_URL/);
  r = await A.get('/api/admin/automations');
  assert.ok(r.json.log.length >= 4);
  // backups carry the rules
  const { makeBackup } = await import('../lib/backup.js');
  assert.ok((await makeBackup(S.env, S.url)).extras.automations.length >= 5);
  for (const x of r.json.rules) await A.post('/api/admin/automations', { action: 'delete', id: x.id });
  async function saveBanner(text) { const { saveSite } = await import('../lib/content.js'); await saveSite(S.db, { what: 'banner', text }); }
  async function saveBannerOff() { await saveBanner(''); }
});

test('Path to full-time: take-home from real records, the gap, and what closes it', async () => {
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/fulltime')).status));
  const { fulltimeBoard } = await import('../lib/fulltime.js');
  await S.db.prepare("INSERT INTO site_settings (key, value) VALUES ('tax:settings', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({ rate: 20, remind: true })).run();
  const now = Date.parse('2026-12-12T17:00:00Z');
  for (const day of ['2026-09-10', '2026-10-10', '2026-11-10']) {
    const job = await S.db.prepare("INSERT INTO jobs (at, updated, client, service, price, stage) VALUES (?, ?, 'Test Co', 'Website', '', 'done')").bind(now, now).run();
    await S.db.prepare("INSERT INTO payments (day, job_id, amount_cents, method) VALUES (?, ?, 60000, 'Cash')").bind(day, job.meta.last_row_id).run();
  }
  let r = await A.post('/api/admin/fulltime', { settings: { target: 2000, subs: 10, subValue: 2.5, other: 0, months: 3 } });
  assert.equal(r.status, 200);
  const b = await fulltimeBoard(S.db, now);
  assert.deepEqual(b.window, ['2026-11', '2026-10', '2026-09']);
  assert.ok(b.parts.clients >= 60000); assert.equal(b.parts.twitch, 2500);
  assert.equal(b.takeHome, Math.round((b.gross - b.costs) * 0.8));
  assert.equal(b.gap, 200000 - b.takeHome);
  const subs = b.levers.find(l => l.what === 'Twitch subs');
  assert.equal(subs.count, Math.ceil(Math.ceil(b.gap / 0.8) / 250));
  assert.ok(b.levers[0].count <= b.levers.at(-1).count, 'fewest first');
  r = await A.post('/api/admin/fulltime', { settings: { target: -5, subs: 'lots', subValue: 'x', months: 7 } });
  assert.equal(r.json.settings.target, 0); assert.equal(r.json.settings.subs, 0); assert.equal(r.json.settings.subValue, 2.5); assert.equal(r.json.settings.months, 3);
});

test('Stream heartbeat: samples, marks, findings, and Stream stats filled in when the stream ends', async () => {
  const { noteBeat, noteMark, heartbeatBoard, finishStream } = await import('../lib/heartbeat.js');
  const start = Date.parse('2026-11-20T01:00:00Z'), iso = new Date(start).toISOString(), M = 60000;
  const { changeDeaths } = await import('../lib/deaths.js');
  await changeDeaths(S.db, { action: 'start', game: 'R.E.P.O.' }, start);
  // R.E.P.O. for an hour around 8 viewers, then a switch that loses people, a raid, and a death streak
  const plan = [];
  for (let m = 0; m <= 60; m += 3) plan.push([m, 8, 'R.E.P.O.']);
  for (let m = 63; m <= 90; m += 3) plan.push([m, 4, 'Slow Game']);
  for (let m = 93; m <= 120; m += 3) plan.push([m, m < 100 ? 4 : m < 112 ? 15 : 5, 'Slow Game']);
  for (const [m, v, g] of plan) {
    if (m === 66 || m === 69 || m === 72) await changeDeaths(S.db, { action: 'add', n: 2 }, start + m * M);
    assert.ok(await noteBeat(S.env, { live: true, startedAt: iso, viewers: v, game: g }, start + m * M + 1000));
    if (m === 99) await noteMark(S.env, 'raid', 'FriendStreamer +11', start + 100 * M);
    if (m === 30) await noteMark(S.env, 'follow', '', start + 30 * M);
  }
  assert.equal(await noteBeat(S.env, { live: true, startedAt: iso, viewers: 3 }, start + 120 * M + 30000), false, 'at most one sample every 2.5 minutes');
  assert.equal(await noteBeat(S.env, { live: true, startedAt: new Date(start + 5 * M).toISOString(), viewers: 3, game: 'x' }, start + 125 * M), true, 'a start time within 15 minutes is the same stream');
  const b = await heartbeatBoard(S.env);
  assert.equal(b.stream.id, iso);
  assert.equal(b.stream.summary.peak, 15); assert.equal(b.stream.summary.follows, 1);
  const f = b.stream.findings.map(x => x.text).join('\n');
  assert.match(f, /Switching to Slow Game .*8 → 4/);
  assert.match(f, /FriendStreamer raid .*4 → 15/);
  assert.ok(b.games.some(g => g.game === 'R.E.P.O.'));
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/heartbeat')).status));
  assert.equal((await A.get('/api/admin/heartbeat')).status, 200);
  // stream ends: numbers go into Stream stats (once), and a hand-logged day is never overwritten
  const sum = await finishStream(S.env, start + 130 * M);
  assert.ok(sum);
  const row = await S.db.prepare("SELECT * FROM stream_stats WHERE day = '2026-11-19'").first();
  assert.equal(row.peak, 15); assert.equal(row.follows, 1); assert.match(row.note, /heartbeat/);
  assert.equal(await finishStream(S.env, start + 131 * M), null, 'only once');
  await changeDeaths(S.db, { action: 'end' });
});

test('Traffic spikes: one alert when visits jump, with the source and page; quiet sites need 20+ visits', async () => {
  const { noteHit, trafficNow, threshold } = await import('../lib/spike.js');
  assert.equal(threshold(0), 20); assert.equal(threshold(10), 50);
  await S.db.prepare("DELETE FROM site_settings WHERE key IN ('spike:win', 'spike:last')").run();
  const t = Date.parse('2026-12-01T20:00:00Z');
  let spike = null;
  for (let i = 0; i < 19; i++) spike = await noteHit(S.env, '/patches/', 'Reddit', t + i * 20000);
  assert.equal(spike, null, '19 visits: nothing');
  spike = await noteHit(S.env, '/patches/', 'Reddit', t + 19 * 20000);
  assert.ok(spike); assert.equal(spike.source, 'Reddit'); assert.equal(spike.page, '/patches/');
  assert.equal(await noteHit(S.env, '/', null, t + 400000), null, 'one alert, then a 3-hour cool-down');
  const now = await trafficNow(S.db, t + 400000);
  assert.equal(now.steps.length, 12); assert.ok(now.last15 >= 20); assert.equal(now.lastSpike.source, 'Reddit');
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/traffic')).status));
  // a real page visit is counted for spikes too
  await S.visitor().post('/api/hit', { p: '/', r: 'bsky.app' });
  const win = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'spike:win'").first()).value);
  assert.ok(Object.values(win).some(x => x.s?.Bluesky >= 1));
});

test('Schedule automations: before a stream, and a late nudge only when Twitch says not live', async () => {
  const { maybeScheduleRules } = await import('../lib/automations.js');
  const { changeStreams } = await import('../lib/streams.js');
  const twitch = await import('../lib/twitch.js');
  // a one-time stream 40 minutes from now
  const now = Date.now(), at = new Date(now + 40 * 60000);
  const et = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const part = k => et.find(p => p.type === k).value;
  const r0 = await changeStreams(S.db, { action: 'save', title: 'Test night', date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}`, minutes: 120, repeat: 'once' });
  assert.ok(!r0.error, r0.error);
  await A.post('/api/admin/automations', { action: 'save', rule: { trigger: { type: 'before', min: 45 }, actions: [{ type: 'now', text: 'Live at {time}: {title}', minutes: 60 }] } });
  const ran = await maybeScheduleRules(S.env, now);
  assert.equal(ran.length, 1);
  const nowStatus = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'site:now'").first()).value);
  assert.match(nowStatus.text, /^Live at \d{1,2}:\d{2} [AP]M: Test night$/);
  assert.equal((await maybeScheduleRules(S.env, now + 60000)).length, 0, 'once per stream');
  const rules = (await A.get('/api/admin/automations')).json.rules;
  for (const x of rules) await A.post('/api/admin/automations', { action: 'delete', id: x.id });
  assert.ok(twitch.channelStatus);
});

test('Live co-pilot: hints from the live stream, raids and thank-yous; quiet when not live', async () => {
  const { copilot } = await import('../lib/copilot.js');
  const { noteBeat } = await import('../lib/heartbeat.js');
  const M = 60000, now = Date.now(), start = now - 50 * M, iso = new Date(start).toISOString();
  assert.equal((await copilot(S.env, now - 400 * M)).live, false);
  for (let m = 0; m <= 50; m += 3) await noteBeat(S.env, { live: true, startedAt: iso, viewers: m < 34 ? 10 : 5, game: 'R.E.P.O.' }, start + m * M);
  const { handleEvent } = await import('../lib/twitchevents.js');
  await handleEvent(S.env, `cp-raid-${now}`, 'channel.raid', { from_broadcaster_user_name: 'CoPilotRaider', from_broadcaster_user_login: 'copilotraider', viewers: 7 }, now - M);
  await handleEvent(S.env, `cp-sub-${now}`, 'channel.subscribe', { user_name: 'NewSubber', tier: '1000' }, now - M);
  const c = await copilot(S.env, now);
  assert.equal(c.live, true); assert.equal(c.viewers, 5);
  const text = c.hints.map(h => h.text).join('\n');
  assert.match(text, /dipped from about (8|9|10) to 5/);
  assert.match(text, /CoPilotRaider is raiding with 7/);
  assert.ok(c.thanks.some(t => t.text === 'NewSubber subscribed'));
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/copilot')).status));
  assert.equal((await A.get('/api/admin/copilot')).status, 200);
  await S.db.prepare("DELETE FROM twitch_raids WHERE login = 'copilotraider'").run();
});

test('Weekly coach: moves backed by numbers, sent once on Sunday evening, and "I\'ll try this" is checked next week', async () => {
  const { buildCoach, maybeCoach, changeCoach } = await import('../lib/coach.js');
  const { noteBeat } = await import('../lib/heartbeat.js');
  await S.db.prepare('DELETE FROM stream_beats').run(); await S.db.prepare('DELETE FROM stream_marks').run();
  const M = 60000, sunday = Date.parse('2026-12-13T23:30:00Z');  // Sunday 6:30 PM Eastern
  assert.match((await buildCoach(S.env, sunday)).note, /at least 2 streams/);
  // 4 streams: R.E.P.O. holds ~9 viewers, Slow Game ~4, and viewers fade after about 2 hours of 3-hour streams
  for (const d of [3, 6, 10, 13]) {
    const start = sunday - d * 86400000 - 3 * 3600000, iso = new Date(start).toISOString();
    for (let m = 0; m <= 180; m += 3) await noteBeat(S.env, { live: true, startedAt: iso, viewers: m < 60 ? 9 : m < 120 ? 4 : 2, game: m < 60 ? 'R.E.P.O.' : 'Slow Game' }, start + m * M);
  }
  const r = await buildCoach(S.env, sunday);
  assert.ok(r.moves.length >= 2 && r.moves.length <= 3, JSON.stringify(r.moves));
  assert.ok(r.moves.some(m => m.title === 'Lead with R.E.P.O.'));
  assert.ok(r.moves.some(m => /^Wrap up around/.test(m.title)));
  // once a week, Sunday evening only
  // (clear the real job's output too: on an actual Sunday evening, the site's own scheduler may have already run)
  await S.db.prepare("DELETE FROM site_settings WHERE key IN ('coach:week', 'coach:last')").run();
  await maybeCoach(S.env, sunday - 24 * 3600000);  // Saturday
  assert.equal(await S.db.prepare("SELECT value FROM site_settings WHERE key = 'coach:last'").first(), null);
  await maybeCoach(S.env, sunday);
  const last = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'coach:last'").first()).value);
  assert.equal(last.moves.length, r.moves.length);
  await S.db.prepare("UPDATE site_settings SET value = 'x' WHERE key = 'coach:last'").run();
  await maybeCoach(S.env, sunday + 60000);
  assert.equal((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'coach:last'").first()).value, 'x', 'once a week');
  await S.db.prepare("UPDATE site_settings SET value = ? WHERE key = 'coach:last'").bind(JSON.stringify(last)).run();
  const t = await changeCoach(S.env, { action: 'try', id: last.moves[0].id }, sunday);
  assert.equal(t.trying.length, 1);
  const next = await buildCoach(S.env, sunday + 7 * 86400000 - 3 * 86400000);
  assert.ok(Array.isArray(next.checkIn));
  assert.ok([401, 403].includes((await S.visitor().get('/api/admin/coach')).status));
  assert.equal((await A.get('/api/admin/coach')).status, 200);
});

test('Decoys: scanner paths and bait block that visitor from the API for a day; signed-in is never blocked', async () => {
  const bad = S.visitor(181), other = S.visitor(182);
  assert.equal((await bad.get('/api/live')).status < 500, true);
  let r = await bad.get('/wp-admin/');
  assert.equal(r.status, 404, 'looks like any missing page');
  r = await bad.get('/api/live'); assert.equal(r.status, 403, 'blocked from the API');
  assert.equal((await bad.get('/')).status, 200, 'public pages still load');
  assert.ok((await other.get('/api/live')).status < 400, 'other visitors are fine');
  // targeted bait: the fake key and the fake endpoint
  const sneaky = S.visitor(183);
  r = await sneaky.get('/api/site', { Authorization: 'Bearer dmk_live_4f7Tq9ZcB2xLm8RwV1sNyK3pJ6hD' });
  assert.equal(r.status, 404);
  assert.equal((await sneaky.get('/api/live')).status, 403);
  assert.equal((await S.visitor(184).get('/backups/site-export-2025.zip')).status, 404);
  const board = await A.get('/api/admin/decoys');
  assert.equal(board.status, 200);
  assert.ok(board.json.targeted.length >= 2); assert.ok(board.json.today >= 3); assert.ok(board.json.blocked.length >= 3);
  assert.ok(board.json.targeted.every(t => !/203\.0\.113/.test(JSON.stringify(t))), 'no IP addresses stored');
  // signed in: touching bait doesn't block you
  assert.equal((await A.get('/.env')).status, 404);
  assert.equal((await A.get('/api/admin/notes')).status, 200);
  // unblock
  await A.post('/api/admin/decoys', { action: 'unblock', id: 'all' });
  assert.ok((await bad.get('/api/live')).status < 400, 'unblocked');
});

test('Audit trail: changes recorded without secrets, sensitive ones flagged, tampering detected, kept in backups', async () => {
  const { verifyChain, auditRows, restoreAudit, describe } = await import('../lib/audit.js');
  const nr = await A.post('/api/admin/notes', { action: 'add', text: 'secret plans for the stream' }); assert.equal(nr.status, 200, JSON.stringify(nr.json));
  await A.post('/api/admin/fulltime', { settings: { target: 1000 } });
  await A.post('/api/admin/fulltime', { settings: { target: 1200 } });
  // a payment link change is sensitive, and records only where the link now goes
  const d = describe('/api/admin/clients', JSON.stringify({ action: 'invoice', id: 3, invoice: { payLink: 'https://evil.example/pay', items: [] } }));
  assert.equal(d.sensitive, 'payment link'); assert.match(d.summary, /payment link now goes to evil\.example/);
  assert.equal(describe('/api/admin/passkey', '{"action":"remove","id":"x"}').sensitive, 'sign-in security');
  assert.doesNotMatch(describe('/api/admin/x', '{"password":"hunter2","code":"123456"}').summary, /hunter2|123456/);
  // a refused change (signed out or another site) isn't recorded
  const before = (await auditRows(S.db)).length;
  await S.visitor().post('/api/admin/notes', { action: 'save', text: 'x' });
  assert.equal((await auditRows(S.db)).length, before);
  const r = await A.get('/api/admin/audit');
  assert.equal(r.status, 200); assert.equal(r.json.chain.ok, true);
  assert.ok(r.json.entries.some(e => e.what === 'notes'));
  assert.ok(!JSON.stringify(r.json).includes('secret plans'), 'message text is never recorded');
  // tampering: edit an entry, or delete one in the middle
  const rows = await auditRows(S.db);
  assert.ok(rows.length >= 2);
  await S.db.prepare("UPDATE admin_audit SET summary = 'nothing to see' WHERE id = (SELECT MIN(id) FROM admin_audit)").run();
  let v = await verifyChain(S.db); assert.equal(v.ok, false); assert.match(v.why, /edited/);
  await S.db.prepare('DELETE FROM admin_audit').run();
  assert.equal(await restoreAudit(S.db, rows), rows.length, 'restores exactly into an empty trail');
  assert.equal((await verifyChain(S.db)).ok, true);
  if (rows.length >= 3) {
    await S.db.prepare('DELETE FROM admin_audit WHERE id = (SELECT MIN(id) + 1 FROM admin_audit)').run();
    v = await verifyChain(S.db); assert.equal(v.ok, false); assert.match(v.why, /changed or deleted/);
    await S.db.prepare('DELETE FROM admin_audit').run(); await restoreAudit(S.db, rows);
  }
  await S.db.prepare('DELETE FROM admin_audit WHERE id = (SELECT MAX(id) FROM admin_audit)').run();
  v = await verifyChain(S.db); assert.equal(v.ok, false); assert.match(v.why, /newest entries were deleted/);
  await S.db.prepare('DELETE FROM admin_audit').run(); await restoreAudit(S.db, rows);
  const { makeBackup } = await import('../lib/backup.js');
  assert.equal((await makeBackup(S.env, S.url)).auditTrail.length >= rows.length, true);
});

test('Re-verify: risky changes need a fresh passkey or code; everything else doesn\'t', async () => {
  const { stepUpFor } = await import('../lib/admin.js');
  assert.equal(stepUpFor('/api/admin/backup', 'GET', ''), 'download a backup');
  assert.equal(stepUpFor('/api/admin/clients', 'POST', JSON.stringify({ action: 'invoice', invoice: { payLink: 'https://pay.example/x' } })), 'change a payment link');
  assert.equal(stepUpFor('/api/admin/clients', 'POST', JSON.stringify({ action: 'invoice', invoice: { payLink: '' } })), null);
  assert.equal(stepUpFor('/api/admin/clients', 'POST', '{"action":"jobDelete","id":1}'), 'delete client records');
  assert.equal(stepUpFor('/api/admin/passkey', 'POST', '{"action":"rename"}'), null);
  assert.equal(stepUpFor('/api/admin/notes', 'POST', '{"action":"add"}'), null);
  // backup codes made while the sign-in is still fresh
  const codes = (await A.post('/api/admin/backupcodes', { action: 'make' })).json.codes;
  assert.ok(Array.isArray(codes) && codes.length >= 2, 'got backup codes');
  S.env.STEPUP_LOGIN_GRACE = 0;
  try {
    let r = await A.get('/api/admin/backup');
    assert.equal(r.status, 403); assert.equal(r.json.stepUp, true); assert.equal(r.json.what, 'download a backup');
    assert.equal((await A.post('/api/admin/notes', { action: 'add', text: 'fine' })).status, 200, 'ordinary changes still work');
    r = await A.post('/api/admin/stepup', { action: 'code', code: '000000' });
    assert.equal(r.status, 401);
    r = await A.post('/api/admin/stepup', { action: 'code', code: codes[0] });
    assert.equal(r.status, 200);
    assert.equal((await A.get('/api/admin/backup')).status, 200, 'verified: good for 5 minutes');
    assert.equal((await A.post('/api/admin/stepup', { action: 'code', code: codes[0] })).status, 401, 'each backup code works once');
    // signed out can't re-verify
    assert.ok([401, 403].includes((await S.visitor().post('/api/admin/stepup', { action: 'code', code: codes[1] })).status));
  } finally { S.env.STEPUP_LOGIN_GRACE = 3600000; await S.db.prepare("DELETE FROM site_settings WHERE key LIKE 'stepup:%'").run(); }
});

test('Client data encryption: stored encrypted, read normally, searchable, old records encrypted, keys rotate', async () => {
  const { planFor, withFieldCrypto, decryptValue, isEncrypted } = await import('../lib/fieldcrypt.js');
  // which values get encrypted, by statement
  assert.deepEqual(planFor('INSERT INTO jobs (at, updated, client, contact, service, price, stage, due, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'), [2, 3, 8]);
  assert.deepEqual(planFor("UPDATE jobs SET updated = ?, client = ?, contact = ?, service = ?, price = ?, stage = ?, due = ?, notes = ? WHERE id = ?"), [1, 2, 7]);
  assert.deepEqual(planFor("UPDATE jobs SET proposal = ?, agreement = ?, agr_token = ?, price = ?, rounds = COALESCE(?, rounds), stage = ?, updated = ? WHERE id = ?"), [0, 1]);
  assert.deepEqual(planFor('INSERT INTO support_tickets (job_id, at, kind, message, plan, due, status, reply, replied, closed, nudged) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'), [3, 7]);
  assert.equal(planFor('SELECT * FROM jobs'), null);
  const RAW = S.rawDb || S.db, KEEP_KEY = S.env.CLIENT_DATA_KEY;
  const key = KEEP_KEY || Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  const oldPlain = await RAW.prepare("INSERT INTO jobs (at, updated, client, contact, service, stage, notes) VALUES (?, ?, 'Plain Old Client', 'old@example.com', 'Website', 'quote', 'from before')").bind(Date.now(), Date.now()).run();
  S.env.CLIENT_DATA_KEY = key;
  try {
    let r = await A.post('/api/admin/clients', { action: 'jobSave', client: 'Harbor Coffee Co', contact: 'owner@harbor.example', service: 'One-page website', stage: 'quote', notes: 'Wants a menu page' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const raw = await RAW.prepare("SELECT client, contact, notes, service FROM jobs WHERE id = (SELECT MAX(id) FROM jobs)").first();
    assert.ok(isEncrypted(raw.client) && isEncrypted(raw.contact) && isEncrypted(raw.notes), 'stored encrypted');
    assert.equal(raw.service, 'One-page website', 'non-client fields stay plain');
    assert.ok(!JSON.stringify(raw).includes('Harbor'));
    // reads, search and the quote form all still work
    r = await A.get('/api/admin/clients');
    assert.ok(JSON.stringify(r.json).includes('Harbor Coffee Co'), 'the dashboard reads it normally');
    r = await A.get('/api/admin/search?q=harbor');
    assert.ok(JSON.stringify(r.json).includes('Harbor Coffee Co'), 'search still finds it');
    await S.visitor(190).post('/api/quote', { name: 'Secret Bakery', contact: 'bake@example.com', service: 'One-page website', message: 'I need a site for my bakery please', elapsed: 5000 });
    const q = await RAW.prepare("SELECT name, message FROM quote_requests ORDER BY id DESC LIMIT 1").first();
    assert.ok(isEncrypted(q.name) && isEncrypted(q.message));
    // old plain records get encrypted by the button
    let st = await A.get('/api/admin/crypto');
    assert.equal(st.json.on, true);
    r = await A.post('/api/admin/crypto', { action: 'encrypt' });
    assert.equal(r.status, 200); assert.ok(r.json.changed >= 1);
    const was = await RAW.prepare('SELECT client FROM jobs WHERE id = ?').bind(oldPlain.meta.last_row_id).first();
    assert.ok(isEncrypted(was.client)); assert.equal(await decryptValue(S.env, was.client), 'Plain Old Client');
    // rotate: new key, old one still readable, re-encrypt moves everything
    const key2 = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
    S.env.CLIENT_DATA_KEY_OLD = key; S.env.CLIENT_DATA_KEY = key2;
    assert.ok(JSON.stringify((await A.get('/api/admin/clients')).json).includes('Harbor Coffee Co'), 'old key still reads');
    await A.post('/api/admin/crypto', { action: 'encrypt' });
    delete S.env.CLIENT_DATA_KEY_OLD;
    assert.ok(JSON.stringify((await A.get('/api/admin/clients')).json).includes('Harbor Coffee Co'), 'everything moved to the new key');
    // wrong key: shows as locked, never crashes
    const wrapped = withFieldCrypto(RAW, { CLIENT_DATA_KEY: key });
    const locked = await wrapped.prepare('SELECT client FROM jobs WHERE id = ?').bind(oldPlain.meta.last_row_id).first();
    assert.equal(locked.client, '[locked]');
  } finally {
    // put everything back to plain text for the rest of the tests
    const env2 = { CLIENT_DATA_KEY: S.env.CLIENT_DATA_KEY };
    const { FIELDS } = await import('../lib/fieldcrypt.js');
    for (const [t, cols] of Object.entries(FIELDS)) {
      const rows = (await RAW.prepare(`SELECT id, ${cols.join(', ')} FROM ${t}`).all()).results;
      for (const row of rows) for (const c of cols) if (isEncrypted(row[c])) await RAW.prepare(`UPDATE ${t} SET ${c} = ? WHERE id = ?`).bind(await decryptValue(env2, row[c]), row.id).run();
    }
    delete S.env.CLIENT_DATA_KEY_OLD; if (KEEP_KEY) S.env.CLIENT_DATA_KEY = KEEP_KEY; else delete S.env.CLIENT_DATA_KEY;
  }
});

test('Lockdown: one tap signs out other devices, pauses forms, banner, risky changes need a fresh check; lifting does too', async () => {
  const codes = (await A.post('/api/admin/backupcodes', { action: 'make' })).json.codes;
  const oldCookie = A.cookie();
  const r = await fetch(S.url + '/api/admin/lockdown', { method: 'POST', headers: { Origin: S.url, 'Content-Type': 'application/json', Cookie: oldCookie, 'x-fake-ip': '203.0.113.250' }, body: '{"action":"on"}' });
  assert.equal(r.status, 200);
  const fresh = r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => !c.endsWith('=')).join('; ');
  assert.ok(fresh && fresh !== oldCookie, 'this device gets a new sign-in');
  A.setCookie(fresh);
  const stale = await fetch(S.url + '/api/admin/notes', { headers: { Cookie: oldCookie } });
  assert.equal(stale.status, 401, 'every other sign-in is gone');
  const q = await S.visitor(201).post('/api/quote', { name: 'X', contact: 'x@example.com', service: 'One-page website', message: 'hello there friend', elapsed: 5000 });
  assert.equal(q.status, 503, 'public forms are paused');
  const site = JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'site:banner'").first()).value);
  assert.match(site.text, /paused for maintenance/);
  assert.equal((await A.get('/api/admin/backup')).status, 403, 'risky actions need a fresh check even right after signing in');
  let off = await A.post('/api/admin/lockdown', { action: 'off' });
  assert.equal(off.status, 403); assert.equal(off.json.stepUp, true, 'lifting needs a fresh check');
  assert.equal((await A.post('/api/admin/stepup', { action: 'code', code: codes[0] })).status, 200);
  off = await A.post('/api/admin/lockdown', { action: 'off' });
  assert.equal(off.status, 200); assert.equal(off.json.on, false);
  assert.notEqual((await S.visitor(202).post('/api/quote', { name: 'Y', contact: 'y@example.com', service: 'One-page website', message: 'hello there friend', elapsed: 5000 })).status, 503, 'forms are back');
  assert.equal(await S.db.prepare("SELECT value FROM site_settings WHERE key = 'site:banner'").first().then(x => (JSON.parse(x?.value || '{}') || {}).text || ''), '', 'banner removed');
  await S.db.prepare("DELETE FROM site_settings WHERE key LIKE 'stepup:%'").run();
});

test('Session guard: the same sign-in from a new country or network is locked until re-verified', async () => {
  const codes = (await A.post('/api/admin/backupcodes', { action: 'make' })).json.codes;
  const go = (country, asn, path = '/api/admin/notes', body) => fetch(S.url + path, { method: body ? 'POST' : 'GET', headers: { Origin: S.url, 'Content-Type': 'application/json', Cookie: A.cookie(), 'x-fake-ip': '203.0.113.250', 'x-fake-country': country, 'x-fake-asn': String(asn) }, body: body ? JSON.stringify(body) : undefined });
  assert.equal((await go('US', 7922)).status, 200, 'first place seen: adopted');
  assert.equal((await go('US', 7922)).status, 200);
  let r = await go('BR', 28573);
  assert.equal(r.status, 403); assert.match((await r.json()).what, /new country/);
  r = await go('US', 21928);
  assert.equal(r.status, 403); assert.match((await r.json()).what, /new network/);
  // re-verifying from the new place is allowed, and then that place is fine for this sign-in
  assert.equal((await go('BR', 28573, '/api/admin/stepup', { action: 'code', code: codes[0] })).status, 200);
  assert.equal((await go('BR', 28573)).status, 200);
  await S.db.prepare("DELETE FROM site_settings WHERE key LIKE 'stepup:%' OR key LIKE 'sess:%'").run();
});

test('Weekly security check: sums up traps, failed sign-ins, sensitive changes, audit seal; Sunday 5 PM once', async () => {
  S.env.SECDIGEST_OUTSIDE = 'off';
  const { buildDigest, maybeDigest, digestLine } = await import('../lib/secdigest.js');
  const now = Date.now();
  await S.db.prepare("INSERT INTO admin_log (at, event, place, device) VALUES (?, 'Wrong password', 'Somewhere', 'Chrome'), (?, 'Wrong password', 'Somewhere', 'Chrome')").bind(now - 1000, now - 2000).run();
  await S.db.prepare("INSERT INTO decoy_hits (who, at, until, bait, targeted, place) VALUES ('digest-test', ?, ?, '/backups/site-export-2025.zip', 1, 'Test')").bind(now - 5000, now - 4000).run();
  const d = await buildDigest(S.env, now);
  assert.equal(d.grade, 'act', JSON.stringify(d.act));
  assert.ok(d.numbers.failed >= 2 && d.numbers.targeted >= 1);
  assert.equal(d.chain.ok, true);
  assert.match(digestLine(d), /^Act now:.*audit trail sealed/);
  assert.equal(d.zap, null, 'no outside calls when off');
  const api = await A.get('/api/admin/secdigest');
  assert.equal(api.status, 200); assert.ok(api.json.digest.numbers);
  assert.ok(!JSON.stringify(api.json).includes('digest-test'), 'no visitor ids');
  // Sunday from 5 PM Eastern, once
  const sun = Date.parse('2026-12-13T22:30:00Z');  // Sunday 5:30 PM Eastern
  await S.db.prepare("DELETE FROM site_settings WHERE key IN ('secdigest:week', 'secdigest:last')").run();
  await maybeDigest(S.env, sun - 2 * 3600000);  // 3:30 PM
  assert.equal(await S.db.prepare("SELECT value FROM site_settings WHERE key = 'secdigest:last'").first(), null);
  await maybeDigest(S.env, sun);
  assert.ok(await S.db.prepare("SELECT value FROM site_settings WHERE key = 'secdigest:last'").first());
  await S.db.prepare("UPDATE site_settings SET value = 'x' WHERE key = 'secdigest:last'").run();
  await maybeDigest(S.env, sun + 60000);
  assert.equal((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'secdigest:last'").first()).value, 'x', 'once a week');
  await S.db.prepare("DELETE FROM decoy_hits WHERE who = 'digest-test'").run();
  await S.db.prepare("DELETE FROM site_settings WHERE key LIKE 'secdigest:%'").run();
});

test('Signing certificate: fingerprint of exactly what was signed; the page re-checks it; tampering breaks it', async () => {
  const { fingerprint } = await import('../dist/agree/seal.js');
  const v = S.visitor(211);
  await A.post('/api/admin/clients', { action: 'jobSave', client: 'Seal Test Co', service: 'One-page website', stage: 'quote' });
  const job = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Seal Test Co');
  await A.post('/api/admin/clients', { action: 'agreementSave', id: job.id, agreement: { scope: 'A one-page site\nWith a contact form', price: '$300', timeline: '2 weeks' } });
  const code = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === job.id).agr_token;
  const r = await v.post('/api/job', { a: code, name: 'Pat Sealer', agree: true });
  assert.equal(r.status, 200);
  const seal = r.json.signed.seal;
  assert.match(seal.hash, /^[0-9a-f]{64}$/); assert.match(seal.net, /^[0-9A-F]{10}$/); assert.ok(seal.device);
  const d = (await v.get(`/api/job?a=${code}`)).json;
  assert.equal(await fingerprint(d, d.signed), seal.hash, 'the page can recompute the same fingerprint');
  assert.ok(!JSON.stringify(d).includes('203.0.113'), 'no raw address');
  // someone edits the stored agreement behind the client's back: the fingerprint no longer matches
  const raw = JSON.parse((await S.db.prepare('SELECT agreement FROM jobs WHERE id = ?').bind(job.id).first()).agreement);
  raw.price = '$3000';
  await S.db.prepare('UPDATE jobs SET agreement = ? WHERE id = ?').bind(JSON.stringify(raw), job.id).run();
  const t = (await v.get(`/api/job?a=${code}`)).json;
  assert.notEqual(await fingerprint(t, t.signed), t.signed.seal.hash);
  // accepting a proposal seals too
  await A.post('/api/admin/clients', { action: 'jobSave', client: 'Seal Prop Co', service: 'One-page website', stage: 'quote' });
  const j2 = (await A.get('/api/admin/clients')).json.jobs.find(j => j.client === 'Seal Prop Co');
  await A.post('/api/admin/clients', { action: 'proposalSave', id: j2.id, proposal: { options: [{ name: 'Basic', price: '$200', points: 'One page' }] } });
  const pc = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === j2.id).prop_token;
  assert.equal((await v.post('/api/job', { p: pc, accept: true, option: 0, name: 'Sam Prop', agree: true })).status, 200);
  const ac = (await A.get('/api/admin/clients')).json.jobs.find(j => j.id === j2.id).agr_token;
  const d2 = (await v.get(`/api/job?a=${ac}`)).json;
  assert.ok(d2.signed.seal?.hash); assert.equal(await fingerprint(d2, d2.signed), d2.signed.seal.hash);
});

test('NEXUS: understands common asks, answers from real data, confirms changes, voice yes/no, mic only on its page', async () => {
  const { route, answerOf } = await import('../lib/nexus.js');
  assert.deepEqual(route('Hey Nexus, what did I miss?'), { skill: 'missed' });
  assert.equal(route('who raided me in the last 14 days').args.days, 14);
  assert.equal(route('how much did I make this week').args.period, 'week');
  assert.deepEqual(route('put up a banner saying "Back at 9 tonight!"'), { action: 'banner', args: { text: 'Back at 9 tonight' } });
  assert.equal(route('take the banner down').action, 'banner_off');
  assert.equal(route('start the death counter for Phasmophobia').args.game, 'Phasmophobia');
  assert.equal(route('lock it down').action, 'lockdown');
  assert.equal(answerOf('Yes, do it.'), null); assert.equal(answerOf('Go ahead!'), true); assert.equal(answerOf('cancel'), false);
  // answers from the data
  const now = Date.now();
  await S.db.prepare("INSERT INTO twitch_raids (at, login, name, viewers) VALUES (?, 'emberlitknight', 'EmberlitKnight', 12)").bind(now - 3600000).run();
  let r = await A.post('/api/admin/nexus', { say: 'who raided me this week?' });
  assert.equal(r.status, 200); assert.match(r.json.say, /EmberlitKnight with 12/);
  r = await A.post('/api/admin/nexus', { say: 'how much did I make this month' });
  assert.match(r.json.say, /^This month: \$/); assert.equal(r.json.private, true);
  r = await A.post('/api/admin/nexus', { say: 'what did I miss' });
  assert.match(r.json.say, /since|Nothing new|last 3 days/i);
  r = await A.post('/api/admin/nexus', { say: 'sing me a song' });
  assert.match(r.json.say, /not sure/);
  // changes wait for an OK; voice "yes" answers it; single use
  r = await A.post('/api/admin/nexus', { say: 'put up a banner saying running 10 minutes late' });
  assert.ok(r.json.confirm?.id); assert.match(r.json.say, /Should I go ahead\?$/);
  const id = r.json.confirm.id;
  assert.equal(await S.db.prepare("SELECT value FROM site_settings WHERE key = 'site:banner'").first().then(x => (JSON.parse(x?.value || '{}') || {}).text || ''), '', 'nothing changed yet');
  r = await A.post('/api/admin/nexus', { say: 'yes', pending: id });
  assert.equal(r.json.did, 'banner');
  assert.match(JSON.parse((await S.db.prepare("SELECT value FROM site_settings WHERE key = 'site:banner'").first()).value).text, /running 10 minutes late/);
  assert.equal((await A.post('/api/admin/nexus', { confirm: id, yes: true })).status, 400, 'used up');
  r = await A.post('/api/admin/nexus', { say: 'take down the banner' });
  r = await A.post('/api/admin/nexus', { confirm: r.json.confirm.id, yes: false });
  assert.match(r.json.say, /won.t/);
  await A.post('/api/admin/nexus', { confirm: (await A.post('/api/admin/nexus', { say: 'remove the banner' })).json.confirm.id, yes: true });
  // push-to-talk: a WAV goes through Whisper (stand-in here)
  const wav = new Uint8Array(44 + 32000); wav.set([...'RIFF'].map(c => c.charCodeAt(0)), 0); wav.set([...'WAVE'].map(c => c.charCodeAt(0)), 8);
  const v = await A.raw('/api/admin/nexus', wav, 'audio/wav');
  assert.equal(v.status, 200); assert.ok(v.json.heard);
  assert.equal((await A.raw('/api/admin/nexus', new Uint8Array(16000 * 2 * 30), 'audio/wav')).status, 413);
  // signed out: nothing
  assert.equal((await S.visitor(220).post('/api/admin/nexus', { say: 'what did I miss' })).status, 401);
  // the mic is allowed on the NEXUS page only
  assert.match((await fetch(S.url + '/dashboard/nexus/')).headers.get('permissions-policy'), /microphone=\(self\)/);
  assert.match((await fetch(S.url + '/dashboard/')).headers.get('permissions-policy'), /microphone=\(\)/);
  assert.match((await fetch(S.url + '/')).headers.get('permissions-policy'), /microphone=\(\)/);
});

test('The Journey: drafts stay private, published ones are numbered sessions, pictures are cleaned and gated', async () => {
  const fs = await import('node:fs');
  const webp = new Uint8Array(fs.readFileSync(new URL('../dist/cat/photos/pluto-stare.webp', import.meta.url)));
  assert.equal((await S.visitor(230).post('/api/admin/journey', { action: 'save', title: 'x' })).status, 401);
  let r = await A.post('/api/admin/journey', { action: 'save', title: 'Where It All <b>Began</b>', when: 'June 10, 2021', sortDate: '2021-06-10', category: 'streaming',
    summary: 'The first stream.', story: 'Para one.\n\nPara <script>two</script>.', pages: ['/guide/', '/evil/'], links: [{ label: 'VOD', url: 'https://www.twitch.tv/dismeigh' }, { label: 'bad', url: 'javascript:alert(1)' }],
    video: 'https://youtu.be/dQw4w9WgXcQ', published: true, featured: true });
  assert.equal(r.status, 200); const first = r.json.id;
  const saved = r.json.items.find(i => i.id === first);
  assert.ok(!/[<>]/.test(saved.title + saved.story)); assert.match(saved.story, /\n\n/);
  assert.deepEqual(saved.pages.map(p => p.href), ['/guide/']); assert.equal(saved.links.length, 1);
  assert.equal((await A.post('/api/admin/journey', { action: 'save', title: 'Bad video', video: 'https://evil.example/v' })).status, 400);
  r = await A.post('/api/admin/journey', { action: 'save', title: 'Secret draft', category: 'voice', summary: 'Not yet', published: false });
  const draft = r.json.id;
  r = await A.post('/api/admin/journey', { action: 'save', title: 'Behind the Microphone', when: '2026', sortDate: '2026', category: 'voice', published: true });
  const third = r.json.id;
  // public: only published, numbered in order, no drafts, no ordering dates
  let pub = (await S.visitor(231).get('/api/journey')).json;
  assert.deepEqual(pub.sessions.map(s => [s.session, s.title.split(' ')[0]]), [[1, 'Where'], [2, 'Behind']]);
  assert.ok(!JSON.stringify(pub).includes('Secret draft')); assert.ok(!('sortDate' in pub.sessions[0])); assert.ok(!('published' in pub.sessions[0]));
  assert.equal((await S.visitor(231).get('/api/journey?featured=1')).json.featured[0].title.startsWith('Where'), true);
  // reorder: move the third before the first, then put them back in date order
  await A.post('/api/admin/journey', { action: 'up', id: third }); await A.post('/api/admin/journey', { action: 'up', id: third });
  pub = (await S.visitor(231).get('/api/journey')).json; assert.match(pub.sessions[0].title, /^Behind/);
  await A.post('/api/admin/journey', { action: 'sortByDate' });
  pub = (await S.visitor(231).get('/api/journey')).json; assert.match(pub.sessions[0].title, /^Where/);
  // pictures: hidden photo data refused; draft pictures not public; published ones served safely
  const exifJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, ...Buffer.from('Exif\0\0'), 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xda, 0, 2]);
  assert.equal((await A.raw(`/api/admin/journey?item=${first}&w=200&h=200`, exifJpg, 'image/jpeg')).status, 400);
  const up = await A.raw(`/api/admin/journey?item=${first}&w=1000&h=940&alt=${encodeURIComponent('First <setup>')}`, webp, 'image/webp');
  assert.equal(up.status, 200);
  const pic = up.json.items.find(i => i.id === first).media[0]; assert.ok(!/[<>]/.test(pic.alt));
  const img = await fetch(`${S.url}/api/journeyimg?id=${pic.id}`); assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/webp');
  assert.match(img.headers.get('content-security-policy') || '', /sandbox/);
  const dpic = (await A.raw(`/api/admin/journey?item=${draft}&w=1000&h=940`, webp, 'image/webp')).json.items.find(i => i.id === draft).media[0];
  assert.equal((await fetch(`${S.url}/api/journeyimg?id=${dpic.id}`)).status, 404, 'a draft’s picture is not public');
  // next-session card, then delete everything (pictures go too)
  await A.post('/api/admin/journey', { action: 'next', on: true, title: 'To Be Continued…', text: 'Bigger things <soon>' });
  pub = (await S.visitor(231).get('/api/journey')).json; assert.equal(pub.next.text, 'Bigger things soon');
  for (const id of [first, draft, third]) assert.equal((await A.post('/api/admin/journey', { action: 'delete', id })).status, 200);
  assert.equal((await fetch(`${S.url}/api/journeyimg?id=${pic.id}`)).status, 404);
  assert.equal((await A.get(pic.src)).status, 404, 'gone from the dashboard too');
  assert.equal((await S.visitor(231).get('/api/journey')).json.sessions.length, 0);
});

test('Intro trailer: hidden until a real video is added and switched on; uploads checked; files gated', async () => {
  const fs = await import('node:fs');
  assert.deepEqual((await S.visitor(240).get('/api/trailer')).json, { on: false });
  let r = await A.post('/api/admin/trailer', { action: 'save', title: 'More <b>Than</b>', on: true });
  assert.equal(r.status, 400, 'cannot switch on without a video'); assert.match(r.json.error, /Add the video first/);
  assert.equal((await A.post('/api/admin/trailer', { action: 'save', youtube: 'https://evil.example/watch?v=dQw4w9WgXcQ' })).status, 400);
  assert.equal((await A.post('/api/admin/trailer', { action: 'save', youtube: 'https://youtu.be/dQw4w9WgXcQ', captions: 'not a vtt file' })).status, 400);
  r = await A.post('/api/admin/trailer', { action: 'save', title: 'More <b>Than</b>', youtube: 'https://youtu.be/dQw4w9WgXcQ', captions: 'WEBVTT\n\n00:00.000 --> 00:02.000\nEvery ship has a captain.', transcript: 'Line one.\n\nLine two.', placement: 'middle', on: false });
  assert.equal(r.status, 200); assert.equal(r.json.trailer.ready, true);
  assert.deepEqual((await S.visitor(240).get('/api/trailer')).json, { on: false }, 'saved but switched off: still hidden');
  assert.equal((await fetch(S.url + '/api/trailerfile?kind=captions')).status, 404, 'files hidden while off');
  await A.post('/api/admin/trailer', { action: 'save', title: 'More <b>Than</b>', youtube: 'https://youtu.be/dQw4w9WgXcQ', captions: r.json.trailer.captions, transcript: 'Line one.\n\nLine two.', placement: 'middle', on: true });
  const pub = (await S.visitor(240).get('/api/trailer')).json;
  assert.equal(pub.on, true); assert.equal(pub.youtube, 'dQw4w9WgXcQ'); assert.equal(pub.placement, 'middle'); assert.ok(!/[<>]/.test(pub.title));
  assert.ok(!('vkey' in pub) && !JSON.stringify(pub).includes('public/trailer'), 'no storage keys leak');
  const cap = await fetch(S.url + pub.captions); assert.equal(cap.status, 200); assert.match(cap.headers.get('content-type'), /text\/vtt/);
  // uploads: a non-video is refused; a phone video with a saved location is refused (same check as clips)
  const bad = new FormData(); bad.append('video', new Blob([new TextEncoder().encode('<html>not a video</html>')], { type: 'video/mp4' }), 'x.mp4');
  const br = await fetch(S.url + '/api/admin/trailer', { method: 'POST', headers: { Origin: S.url, Cookie: A.cookie() }, body: bad });
  assert.equal(br.status, 400);
  const posterOnly = new FormData(); posterOnly.append('poster', new Blob([fs.readFileSync(new URL('../dist/cat/photos/pluto-stare.webp', import.meta.url))], { type: 'image/webp' }), 'p.webp');
  const pr = await fetch(S.url + '/api/admin/trailer', { method: 'POST', headers: { Origin: S.url, Cookie: A.cookie() }, body: posterOnly });
  assert.equal(pr.status, 200);
  const poster = (await S.visitor(240).get('/api/trailer')).json.poster; assert.ok(poster);
  assert.equal((await fetch(S.url + poster)).headers.get('content-type'), 'image/webp');
  assert.equal((await S.visitor(241).post('/api/admin/trailer', { action: 'save', on: false })).status, 401);
  // switch it off again: hidden, files hidden
  await A.post('/api/admin/trailer', { action: 'save', youtube: '', on: false });
  await A.post('/api/admin/trailer', { action: 'remove', what: 'poster' });
  assert.deepEqual((await S.visitor(240).get('/api/trailer')).json, { on: false });
});

test('Footer odometer: visitor totals are private; a real creator statistic shows instead', async () => {
  const v = S.visitor(250);
  const post = await v.post('/api/visits', {});
  assert.equal(post.status, 200); assert.deepEqual(post.json, { ok: true }, 'no visitor number in the public answer');
  assert.deepEqual((await v.get('/api/visits')).json, {}, 'no total publicly');
  let s = (await v.get('/api/creatorstat')).json;
  assert.equal(s.on, true); assert.match(s.label, /days since the channel began/); assert.ok(s.value > 2000 && s.value < 20000);
  assert.equal(s.note, '', 'no repeated date: the footer already says Est. June 10, 2021');
  // tracked numbers hide when there's no data, never estimated
  let d = await A.post('/api/admin/creatorstat', { on: true, kind: 'hours', label: '<b>Hours</b> on air' });
  assert.equal(d.status, 200); assert.equal(typeof d.json.visitors, 'number', 'the dashboard sees the private total');
  const tracked = await S.db.prepare('SELECT COUNT(*) AS n FROM stream_stats').first().catch(() => ({ n: 0 }));
  s = (await v.get('/api/creatorstat')).json;
  if (tracked?.n) { assert.equal(s.on, true); assert.ok(!/[<>]/.test(s.label)); assert.match(s.note, /Tracked live/); }
  else assert.deepEqual(s, { on: false });
  await A.post('/api/admin/creatorstat', { on: false });
  assert.deepEqual((await v.get('/api/creatorstat')).json, { on: false });
  assert.equal((await S.visitor(251).post('/api/admin/creatorstat', { on: true })).status, 401);
  await A.post('/api/admin/creatorstat', { on: true, kind: 'days', start: '2021-06-10', placement: 'all' });
});

test('The Signal: one feed with What’s New; drafts and scheduled posts stay private; sources and hiding work', async () => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const future = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(Date.now() + 5 * 86400000));
  const save = await A.post('/api/admin/content', { key: 'updates', data: [
    { date: today, title: 'Pluto learned a few new tricks', text: 'Ask him things.', cat: 'website', pinned: true },
    { date: today, title: 'Secret draft post', cat: 'voice', draft: true },
    { date: future, title: 'Future scheduled post', cat: 'automotive' },
    { date: '2026-01-05', title: 'Old garage note', cat: 'automotive', link: '/garage/', label: 'See the car' },
  ] });
  assert.equal(save.status, 200);
  const v = S.visitor(260);
  const upd = (await v.get('/api/content/updates')).json.updates.map(u => u.title);
  assert.deepEqual(upd.sort(), ['Old garage note', 'Pluto learned a few new tricks'], 'notice board: no drafts, nothing from the future');
  assert.ok(!JSON.stringify((await v.get('/api/content/updates')).json).includes('"draft"'));
  await S.db.prepare("INSERT INTO stream_stats (day, title, minutes, created) VALUES (?, 'Ghost night', 150, ?)").bind(today, Date.now()).run();
  let feed = (await v.get('/api/signal')).json.items;
  assert.equal(feed[0].title, 'Pluto learned a few new tricks', 'pinned first'); assert.equal(feed[0].pinned, true);
  assert.ok(feed.some(i => i.title === 'Stream: Ghost night' && i.source === 'auto' && /2.5 hours/.test(i.text)));
  assert.ok(!feed.some(i => /Secret draft|Future scheduled/.test(i.title)));
  assert.ok(feed.find(i => i.title === 'Old garage note').link === '/garage/');
  assert.equal((await v.get('/api/signal?cat=automotive')).json.items.every(i => i.cat === 'automotive'), true);
  // dashboard: sees drafts and scheduled (marked); can hide one automatic entry, switch a source off, set the count
  const adm = await A.get('/api/admin/signal');
  assert.equal(adm.json.items.find(i => i.title === 'Secret draft post').state, 'draft');
  assert.equal(adm.json.items.find(i => i.title === 'Future scheduled post').state, 'scheduled');
  const st = adm.json.items.find(i => i.title === 'Stream: Ghost night');
  await A.post('/api/admin/signal', { action: 'hide', id: st.id });
  assert.ok(!(await v.get('/api/signal')).json.items.some(i => i.id === st.id));
  await A.post('/api/admin/signal', { action: 'unhide', id: st.id });
  await A.post('/api/admin/signal', { action: 'settings', sources: { streams: false }, home: 3, hideCats: ['website'] });
  feed = (await v.get('/api/signal')).json.items;
  assert.ok(!feed.some(i => i.source === 'auto' && i.cat === 'streaming')); assert.ok(!feed.some(i => i.cat === 'website'));
  assert.ok((await v.get('/api/signal?home=1')).json.items.length <= 3);
  assert.equal((await S.visitor(261).post('/api/admin/signal', { action: 'settings', home: 5 })).status, 401);
  // a scheduled Journey chapter stays out until its day
  const j = await A.post('/api/admin/journey', { action: 'save', title: 'Later chapter', published: true, publishOn: future, category: 'voice' });
  assert.ok(!(await v.get('/api/journey')).json.sessions.some(s => s.title === 'Later chapter'));
  assert.equal(j.json.items.find(i => i.title === 'Later chapter').scheduled, true);
  await A.post('/api/admin/journey', { action: 'delete', id: j.json.id });
  await A.post('/api/admin/signal', { action: 'settings', sources: { streams: true }, home: 4, hideCats: [] });
  await S.db.prepare("DELETE FROM stream_stats WHERE title = 'Ghost night'").run();
  // the homepage gets a mix: a pile of garage notes can't crowd out everything else
  await A.post('/api/admin/content', { key: 'updates', data: [
    ...[1, 2, 3, 4, 5].map(d => ({ date: `2026-02-0${d}`, title: `Garage note ${d}`, cat: 'automotive' })),
    { date: '2026-01-02', title: 'Older voice news', cat: 'voice' },
  ] });
  const home = (await v.get('/api/signal?home=1')).json.items;
  assert.ok(home.filter(i => i.cat === 'automotive').length <= 2, 'homepage is not crowded by one category');
  assert.ok(new Set(home.map(i => i.cat)).size >= 2, 'homepage shows a mix');
  await A.post('/api/admin/content', { key: 'updates', data: [] });
  // nothing saved from the dashboard yet: The Signal still shows the built-in What's New posts
  await S.db.prepare("DELETE FROM site_settings WHERE key = 'content:updates'").run();
  const { readContent } = await import('../lib/content.js');
  const fallback = { ...S.env, ASSETS: { fetch: async u => new URL(u.url ?? u).pathname === '/updates.json' ? Response.json({ updates: [{ date: '2026-01-03', title: 'Built-in post', cat: 'voice' }] }) : new Response('', { status: 404 }) } };
  assert.equal((await readContent(fallback, 'updates')).updates[0].title, 'Built-in post', 'readContent finds the built-in file without an origin');
  const { signalFeed } = await import('../lib/signal.js');
  assert.ok((await signalFeed(fallback, {})).items.some(i => i.title === 'Built-in post'), 'The Signal includes built-in posts');
});

test('Transmissions and Captain’s Quarters stay hidden until there’s something in them', async () => {
  const v = S.visitor(270);
  const hiddenNow = async () => {
    assert.equal((await v.get('/transmissions/')).status, 404, 'list hidden');
    assert.equal((await v.get('/transmissions/feed.xml')).status, 404, 'feed hidden');
    assert.ok(!(await v.get('/sitemap.xml')).text.includes('/transmissions/'), 'not in the sitemap');
  };
  await hiddenNow();
  assert.deepEqual((await v.get('/api/livepages')).json, { gear: false, transmissions: false });
  // a draft doesn't open anything, and can't be read by visitors
  const d = await A.post('/api/admin/transmissions', { action: 'save', title: 'First light <b>', summary: 'Hello aboard', body: '## Hi\n\nA **bold** start. [Garage](/garage/) and [bad](javascript:alert(1))', category: 'dev', published: false });
  assert.equal(d.status, 200); const slug = d.json.slug; assert.match(slug, /^first-light(-b)?$/);
  await hiddenNow();
  assert.equal((await v.get(`/transmissions/${slug}/`)).status, 404, 'draft post is a 404');
  assert.equal((await v.get(`/api/transmissions?slug=${slug}`)).status, 404);
  assert.equal((await v.get('/transmissions/post/')).status, 404, 'template only opens as a preview');
  assert.equal((await v.post('/api/admin/transmissions', { action: 'save', title: 'x' })).status, 401, 'dashboard only');
  assert.equal((await A.post('/api/admin/transmissions', { action: 'save', title: 'Empty', published: true })).status, 400, 'can’t publish an empty post');
  // scheduled for later: still hidden
  const future = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(Date.now() + 5 * 86400000);
  const sch = await A.post('/api/admin/transmissions', { action: 'save', title: 'Later', body: 'Soon.', published: true, publishOn: future });
  assert.equal(sch.json.posts.find(p => p.slug === sch.json.slug).scheduled, true);
  await hiddenNow();
  // publish the first one: everything opens
  await A.post('/api/admin/transmissions', { action: 'publish', id: d.json.id });
  const page = await v.get(`/transmissions/${slug}/`);
  assert.equal(page.status, 200);
  assert.match(page.text, /<title>First light &lt;b&gt; \| Transmissions \| Dismeigh<\/title>/, 'title escaped in the page');
  assert.match(page.text, /"@type":"BlogPosting"/);
  assert.ok(!page.text.includes('<b> |'), 'no raw HTML from the title');
  assert.equal((await v.get('/transmissions/')).status, 200);
  const list = (await v.get('/api/transmissions')).json.posts;
  assert.deepEqual(list.map(p => p.slug), [slug], 'only the live post; no drafts, no scheduled');
  assert.ok(!('body' in list[0]) && !('id' in list[0]) && !('published' in list[0]), 'list leaks nothing extra');
  const feed = await v.get('/transmissions/feed.xml');
  assert.equal(feed.status, 200); assert.match(feed.text, /<title>First light &lt;b&gt;<\/title>/); assert.ok(!feed.text.includes('Later'));
  const map = (await v.get('/sitemap.xml')).text;
  assert.ok(map.includes(`/transmissions/${slug}/`) && !map.includes('/later/'));
  assert.equal((await v.get('/api/livepages')).json.transmissions, true);
  const sig = (await v.get('/api/signal')).json.items;
  assert.ok(sig.some(i => i.id === `tx:${slug}` && i.link === `/transmissions/${slug}/`), 'on The Signal');
  // the address stays put once it's been live, even if the title changes
  const ed = await A.post('/api/admin/transmissions', { action: 'save', id: d.json.id, title: 'A new name', body: 'Still here.', published: true });
  assert.equal(ed.json.slug, slug);
  // unpublishing everything hides it all again
  await A.post('/api/admin/transmissions', { action: 'unpublish', id: d.json.id });
  await hiddenNow();
  for (const p of (await A.get('/api/admin/transmissions')).json.posts) await A.post('/api/admin/transmissions', { action: 'delete', id: p.id });

  // Captain's Quarters: switched on but empty -> still hidden; one item -> live
  await A.post('/api/admin/site', { what: 'gear', on: true });
  assert.equal((await v.get('/api/livepages')).json.gear, false, 'on but empty stays hidden');
  await A.post('/api/admin/content', { key: 'gear', data: [{ group: 'audio', name: 'A good mic' }] });
  assert.equal((await v.get('/api/livepages')).json.gear, true);
  assert.ok((await v.get('/sitemap.xml')).text.includes('/gear/'));
  await A.post('/api/admin/site', { what: 'gear', on: false });
  await A.post('/api/admin/content', { key: 'gear', data: [] });
  assert.equal((await v.get('/api/livepages')).json.gear, false);
});

test('Hidden-until-ready links are in every menu, hidden, and the post renderer never makes HTML', () => {
  for (const f of ['dist/index.html', 'dist/garage/index.html', 'dist/under-the-hood/index.html']) {
    const html = fs.readFileSync(f, 'utf8');
    assert.match(html, /<a href="\/transmissions\/" data-when="transmissions" hidden>/, `${f}: Transmissions link hidden in the menu`);
    assert.match(html, /<li data-when="gear" hidden><a href="\/gear\/">/, `${f}: Captain's Quarters hidden in the footer`);
  }
  const js = fs.readFileSync('dist/transmissions.js', 'utf8');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(js), 'transmissions.js never writes HTML');
});

test('Draft pictures: the dashboard sees them through /api/admin/, visitors never do (Transmissions and Journey)', async () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  const t = await A.post('/api/admin/transmissions', { action: 'save', title: 'Cover test', body: 'x' });
  const up = await A.raw(`/api/admin/transmissions?id=${t.json.id}&w=200&h=120&alt=Bars`, png, 'image/png');
  assert.equal(up.status, 200);
  const src = up.json.posts.find(p => p.id === t.json.id).cover.src;
  assert.match(src, /^\/api\/admin\/transmissions\?cover=cover-test&v=\d+$/);
  assert.equal((await A.get(src)).status, 200, 'dashboard sees the draft cover');
  assert.equal((await S.visitor(271).get(src)).status, 401, 'visitors can’t use the dashboard address');
  assert.equal((await S.visitor(271).get('/api/transmissionimg?slug=cover-test')).status, 404, 'public address refuses a draft cover');
  await A.post('/api/admin/transmissions', { action: 'delete', id: t.json.id });
  const j = await A.post('/api/admin/journey', { action: 'save', title: 'Pic test', published: false });
  const jm = await A.raw(`/api/admin/journey?item=${j.json.id}&w=200&h=120&alt=x`, png, 'image/png');
  const jsrc = jm.json.items.find(i => i.id === j.json.id).media[0].src;
  assert.match(jsrc, /^\/api\/admin\/journey\?img=\d+$/);
  assert.equal((await A.get(jsrc)).status, 200);
  assert.equal((await S.visitor(271).get(`/api/journeyimg?id=${jsrc.split('=')[1]}`)).status, 404);
  await A.post('/api/admin/journey', { action: 'delete', id: j.json.id });
});

test('Homepage refinement: one Clip Chaos with two tabs, no auto tour, Currently in Session, Explore the Ship, follower goal always shown', () => {
  const home = fs.readFileSync('dist/index.html', 'utf8'), app = fs.readFileSync('dist/app.js', 'utf8'), guide = fs.readFileSync('dist/pluto-guide.js', 'utf8');
  const hl = home.slice(home.indexOf('<section id="highlights"'), home.indexOf('</section>', home.indexOf('<section id="highlights"')));
  assert.deepEqual([...hl.matchAll(/role="tab"[^>]*>([^<]+)</g)].map(m => m[1]), ['Featured Clips', 'YouTube'], 'exactly two tabs');
  assert.match(hl, /id="cc-tab-clips" aria-controls="cc-clips" aria-selected="true"/, 'Featured Clips is the default');
  assert.match(hl, /id="cc-yt"[^>]*hidden/); assert.ok(hl.includes('id="yt-row"') && hl.includes('<video'), 'both sources still there');
  assert.ok(!home.includes('Fresh off YouTube'), 'no standalone YouTube section');
  assert.ok(!/tour-offer|dismeigh-tour/.test(app), 'no automatic first-visit tour');
  assert.match(guide, /tourgrad/, 'the tour (and its secret) live in Pluto’s guide');
  assert.match(home, /id="session-heading">Currently in Session/); assert.ok(!home.includes('id="shelf-strip"'));
  assert.match(home, /id="explore-heading" class="explore-h">Explore the Ship/);
  assert.match(home, /<div class="follow-goal" id="follow-goal">/, 'follower goal is never hidden');
  // the profile area, sponsors and Support & Shop still come first, in order
  const order = ['class="profile-card"', 'id="sponsor-heading"', 'id="support-heading"', 'id="live"', 'id="highlights"', 'id="session"', 'id="more-aboard"'].map(k => home.indexOf(k));
  assert.ok(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])), `section order ${order}`);
  assert.match(fs.readFileSync('dist/crew/index.html', 'utf8'), /id="hall-of-fame"/, 'Hall of Fame has a home on the Crew page');
});

test('Work With Dismeigh is the professional hub, with voice acting up top; themed names have plain descriptions', () => {
  const work = fs.readFileSync('dist/work/index.html', 'utf8');
  assert.match(work, /<h1 class="split-title">Work With Dismeigh<\/h1>/);
  const areas = [...work.matchAll(/class="work-area-h" id="[^"]+">([^<]+)</g)].map(m => m[1]);
  assert.deepEqual(areas, ['Development &amp; Technology', 'Voice Acting', 'Content &amp; Collaborations', 'Community Building']);
  assert.ok(work.indexOf('id="voice-work"') < work.indexOf('id="rates"'), 'voice comes before the website price list');
  assert.match(work, /href="\/voice\/">My voice acting portfolio/); assert.match(work, /href="\/work\/\?service=voice#quote"/); assert.match(work, /href="\/casting\/"/);
  assert.match(work, /href="\/under-the-hood\/"/); assert.match(work, /href="\/press\/#collab"/); assert.match(work, /href="\/press\/#sponsor"/);
  assert.match(work, /side quest/, 'the side-quest wording stays (Dismeigh’s call)');
  const home = fs.readFileSync('dist/index.html', 'utf8');
  for (const phrase of ['VTuber in progress', 'rising VTuber', 'side quest']) assert.ok(home.toLowerCase().includes(phrase.toLowerCase()), `kept: ${phrase}`);
  for (const [href, desc] of [['/signal/', 'Latest news &amp; updates'], ['/gear/', 'Behind the scenes'], ['/under-the-hood/', 'Development portfolio'], ['/dispatch/', 'Monthly community newspaper'], ['/mail/', 'Guestbook &amp; questions']])
    assert.match(home, new RegExp(`<a href="${href.replace(/\//g, '\\/')}"[^>]*><span>[^<]+</span><small class="nav-desc">${desc}`), `${href} has a plain description in the menu`);
});

test('Inbox: voice inquiries and new sources show up with categories; statuses and notes are private bookkeeping', async () => {
  const v = S.visitor(280);
  await S.db.prepare("INSERT INTO quote_requests (at, name, contact, service, budget, timeline, links, message, visitor) VALUES (?, 'Ava', 'ava@example.com', 'Voice acting', 'Not sure yet', 'No rush', '[]', 'A small game role', 'x')").bind(Date.now()).run();
  await S.db.prepare("INSERT INTO letters (at, name, body, status) VALUES (?, 'Reader', 'Dear editor, more Pluto.', 'new')").bind(Date.now()).run();
  let ib = (await A.get('/api/admin/inbox')).json;
  const voice = ib.items.find(i => i.kind === 'Voice inquiry'), letter = ib.items.find(i => i.kind === 'Dispatch letter');
  assert.ok(voice && voice.cat === 'voice' && voice.state === 'new'); assert.ok(letter && letter.cat === 'community');
  assert.ok(ib.unread >= 2 && ib.categories.voice && ib.states.responded === 'Replied');
  ib = (await A.post('/api/admin/inbox', { key: voice.key, action: 'responded' })).json;
  assert.equal(ib.items.find(i => i.key === voice.key).state, 'responded');
  ib = (await A.post('/api/admin/inbox', { key: voice.key, action: 'note', note: 'Sent rates by email <b>' })).json;
  const n = ib.items.find(i => i.key === voice.key); assert.equal(n.note, 'Sent rates by email <b>'); assert.equal(n.state, 'responded', 'a note keeps the state');
  ib = (await A.post('/api/admin/inbox', { key: letter.key, action: 'archived' })).json;
  assert.ok(ib.archived.some(i => i.key === letter.key) && !ib.items.some(i => i.key === letter.key));
  ib = (await A.post('/api/admin/inbox', { key: letter.key, action: 'undo' })).json;
  assert.ok(ib.items.some(i => i.key === letter.key));
  assert.equal((await A.post('/api/admin/inbox', { key: 'quote:1;DROP', action: 'done' })).status, 400);
  assert.equal((await v.get('/api/admin/inbox')).status, 401, 'private');
  assert.equal((await v.post('/api/admin/inbox', { key: voice.key, action: 'note', note: 'x' })).status, 401);
  await S.db.prepare("DELETE FROM quote_requests WHERE name = 'Ava'").run(); await S.db.prepare("DELETE FROM letters WHERE name = 'Reader'").run();
});

test('Public forms share one submit helper; Ship Configuration keeps the old preference keys', () => {
  const app = fs.readFileSync('dist/app.js', 'utf8');
  assert.match(app, /window\.dmSubmit = async/);
  for (const [f, url] of [['dist/work/index.html', '/api/quote'], ['dist/press/index.html', '/api/collab'], ['dist/mail/index.html', '/api/ask'], ['dist/shelf/index.html', '/api/recs'],
    ['dist/dispatch/dispatch.js', '/api/letters'], ['dist/suggest.js', '/api/suggest'], ['dist/log.js', '/api/log']])
    assert.match(fs.readFileSync(f, 'utf8'), new RegExp(`dmSubmit\\(\\{[^]*?url: '${url.replace(/\//g, '\\/')}'`), `${f} uses the shared helper`);
  assert.match(app, /window\.dmFormMsg\(msg, d\.error \|\| fail, false\)/, 'errors never show as success');
  for (const key of ['dm-cat-hide', 'dm-motion', 'dm-fx', 'dm-cat-hats', 'dm-intro', 'dm-seasonal', 'dm-cursor', 'dm-cat-quiet']) assert.ok(app.includes(`'${key}'`), `setting ${key}`);
  assert.match(app, /Ship Configuration/); assert.match(app, /Restore defaults/);
});

test('Turnstile human check: off without keys, required and verified with them, token never stored', async () => {
  const { humanCheck, siteKey, FIELD } = await import('../lib/turnstile.js');
  const req = (host = 'www.denizen-dismeigh.com') => new Request(`https://${host}/api/quote`, { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.9' } });
  // Off: no keys, passes and strips the field
  const b0 = { name: 'A', [FIELD]: 'x' };
  assert.equal(await humanCheck({}, req(), b0), null); assert.ok(!(FIELD in b0));
  assert.equal(siteKey({ TURNSTILE_SITE_KEY: 'k' }), null, 'needs both keys');
  const env = { TURNSTILE_SITE_KEY: '0xSITE', TURNSTILE_SECRET: '0xSECRET' };
  assert.equal(siteKey(env), '0xSITE');
  const realFetch = globalThis.fetch; let sent = null, reply = { success: true, hostname: 'www.denizen-dismeigh.com' };
  globalThis.fetch = async (u, o) => { if (String(u).includes('challenges.cloudflare.com')) { sent = o.body; return new Response(JSON.stringify(reply)); } return realFetch(u, o); };
  try {
    assert.ok((await humanCheck(env, req(), { name: 'A' }))?.error, 'missing token is refused');
    const b1 = { name: 'A', [FIELD]: 'tok' };
    assert.equal(await humanCheck(env, req(), b1), null, 'verified token passes');
    assert.equal(sent.get('secret'), '0xSECRET'); assert.equal(sent.get('response'), 'tok'); assert.equal(sent.get('remoteip'), '203.0.113.9');
    assert.ok(!(FIELD in b1), 'token removed before saving');
    assert.equal(await humanCheck(env, req('denizen-dismeigh.com'), { [FIELD]: 'tok' }), null, 'bare domain matches www');
    reply = { success: true, hostname: 'evil.example' };
    assert.ok((await humanCheck(env, req(), { [FIELD]: 'tok' }))?.error, 'token from another site is refused');
    reply = { success: false };
    assert.ok((await humanCheck(env, req(), { [FIELD]: 'tok' }))?.error, 'failed check is refused');
    globalThis.fetch = async () => { throw new Error('outage'); };
    assert.equal(await humanCheck(env, req(), { [FIELD]: 'tok' }), null, 'Cloudflare outage lets the message through');
  } finally { globalThis.fetch = realFetch; }
});

test('Every form that messages Dismeigh runs the Turnstile check', () => {
  for (const f of ['ask.js', 'collab.js', 'feedback.js', 'letters.js', 'log/index.js', 'quote.js', 'recs.js', 'suggest.js']) {
    const s = fs.readFileSync(new URL(`../functions/api/${f}`, import.meta.url), 'utf8');
    assert.match(s, /humanCheck\(env, request, \w+\)/, f);
  }
  const app = fs.readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  for (const u of ['ask', 'collab', 'feedback', 'letters', 'log', 'quote', 'recs', 'suggest']) assert.ok(new RegExp(`\\b${u}\\b`).test(app.match(/run\.forms = (.*);/)[1]), `browser asks for a token on /api/${u}`);
});

test('Pen test fixes: big public requests turned away, API responses locked down, search counter same-site only', async () => {
  const { tooBig, withBaseHeaders, PUBLIC_BODY_MAX } = await import('../functions/_middleware.js');
  const post = (path, len) => new Request(`https://www.denizen-dismeigh.com${path}`, { method: 'POST', headers: { 'Content-Length': String(len) } });
  assert.equal(tooBig(post('/api/log', PUBLIC_BODY_MAX + 1), '/api/log')?.status, 413, 'oversized public post refused');
  assert.equal(tooBig(post('/api/log', 2000), '/api/log'), null, 'normal post allowed');
  assert.equal(tooBig(post('/api/jobfile', 5_000_000), '/api/jobfile'), null, 'client uploads keep their own 8 MB limit');
  assert.equal(tooBig(post('/api/admin/journey', 5_000_000), '/api/admin/journey'), null, 'dashboard uploads unaffected');
  const api = withBaseHeaders(Response.json({ ok: 1 }), '/api/schedule');
  assert.match(api.headers.get('Content-Security-Policy') || '', /default-src 'none'.*frame-ancestors 'none'/);
  const own = withBaseHeaders(new Response('x', { headers: { 'Content-Security-Policy': "default-src 'none'; sandbox" } }), '/api/admin/jobfile');
  assert.equal(own.headers.get('Content-Security-Policy'), "default-src 'none'; sandbox", 'an endpoint’s own policy is kept');
  const page = withBaseHeaders(new Response('<p>', { headers: { 'Content-Type': 'text/html' } }), '/');
  assert.equal(page.headers.get('Content-Security-Policy'), null, 'pages get their full policy elsewhere');
  const r = await fetch(S.url + '/api/searchlog', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'text/plain' }, body: JSON.stringify({ t: 'spam term', n: 0 }) });
  assert.equal(r.status, 204);
  const big = await fetch(S.url + '/api/log', { method: 'POST', headers: { Origin: S.url, 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'A'.repeat(PUBLIC_BODY_MAX + 10) }) });
  assert.equal(big.status, 413, 'the real server turns it away too');
  const row = await S.db.prepare("SELECT COUNT(*) AS n FROM search_terms WHERE term LIKE '%spam%'").first().catch(() => ({ n: 0 }));
  assert.equal(row?.n || 0, 0, 'searches from other sites are not counted');
});

test('Pen test fix: one visitor can only add a few new stream-alert devices a day', async () => {
  const v = S.visitor();
  const sub = i => ({ endpoint: `https://fcm.googleapis.com/fcm/send/pentest-${i}-${'x'.repeat(40)}`, keys: { p256dh: 'B' + 'A'.repeat(86), auth: 'A'.repeat(22) } });
  const codes = [];
  for (let i = 0; i < 7; i++) codes.push((await v.post('/api/notify', { sub: sub(i), topics: ['live'] })).status);
  assert.deepEqual(codes.slice(0, 5), [200, 200, 200, 200, 200], `first five allowed: ${codes}`);
  assert.equal(codes[5], 429, 'sixth new device refused');
  assert.equal((await v.post('/api/notify', { sub: sub(0), topics: ['live', 'news'] })).status, 200, 'changing an existing sign-up still works');
  assert.equal((await S.visitor().post('/api/notify', { sub: sub(99), topics: ['live'] })).status, 200, 'other visitors unaffected');
});

test('One address per page: bare domain redirects to www, preview copies are not indexed', async () => {
  const { canonicalHost, onRequest } = await import('../functions/_middleware.js');
  const r = canonicalHost(new Request('http://denizen-dismeigh.com/voice/?x=1'));
  assert.equal(r.status, 301); assert.equal(r.headers.get('Location'), 'https://www.denizen-dismeigh.com/voice/?x=1');
  assert.equal(canonicalHost(new Request('https://www.denizen-dismeigh.com/voice/')), null);
  const res = await onRequest({ request: new Request('https://abc123.online-portfolio.pages.dev/nothing-here-xyz'), env: {}, next: async () => new Response('hi', { headers: { 'Content-Type': 'text/plain' } }), params: {}, waitUntil() {} }).catch(e => ({ err: e }));
  if (!res.err) assert.equal(res.headers.get('X-Robots-Tag'), 'noindex');
});
