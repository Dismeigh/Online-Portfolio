// Scheduled changes (dashboard, Site tab): switch things on or off by themselves at a set time, like a weekend
// banner, maintenance mode for an evening, or a giveaway that opens Friday at 6 PM.
// Runs on the first site visit (or dashboard look) after the time, so it's usually within a minute or two; if nobody
// at all visits, it waits for the next one. Banners use the banner's own queue (site:banner_queue), so they show up
// in the Site banner card too. Everything else: site_settings 'schedule:queue' (backed up), finished ones kept 14 days.
import { saveSite, siteSettings } from './content.js';
import { saveMaintenance } from './maintenance.js';
import { getBooking, saveBooking } from './care.js';
import { changeGiveaway, giveawayTables } from './giveaways.js';
const KEY = 'schedule:queue', DAY = 86400000, KEEP_DONE = 14 * DAY, MAX = 40;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const para = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, '').trim().slice(0, n);
const time = v => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? n : null; };

// What can be scheduled: how to clean its details, what it's called in the list, and what it does when it's time
export const KINDS = {
  banner: { name: 'Site banner on' },  // handled by the banner queue
  now: { name: 'Right now status', clean: d => ({ text: text(d.text, 100), until: time(d.until) }), ok: d => d.text, say: d => `“${d.text}”`,
    run: (env, d) => saveSite(env.ARCADE, { what: 'now', text: d.text, until: d.until }) },
  now_off: { name: 'Right now status off', clean: () => ({}), ok: () => true, say: () => '', run: env => saveSite(env.ARCADE, { what: 'now', text: '' }) },
  maint_on: { name: 'Maintenance mode on', clean: d => ({ note: text(d.note, 160), until: time(d.until) }), ok: () => true, say: d => d.note,
    run: (env, d) => saveMaintenance(env.ARCADE, { on: true, note: d.note, until: d.until }) },
  maint_off: { name: 'Maintenance mode off', clean: () => ({}), ok: () => true, say: () => '', run: env => saveMaintenance(env.ARCADE, { on: false, note: '' }) },
  look: { name: 'Site look', clean: d => ({ mode: text(d.mode, 20), until: time(d.until) }), ok: d => d.mode, say: d => d.mode === 'auto' ? 'back to automatic' : d.mode,
    run: (env, d) => saveSite(env.ARCADE, { what: 'look', mode: d.mode, until: d.until }) },
  booking_on: { name: '“Now booking” on', clean: () => ({}), ok: () => true, say: () => '', run: async env => saveBooking(env.ARCADE, { ...(await getBooking(env.ARCADE)), on: true }) },
  booking_off: { name: '“Now booking” off', clean: () => ({}), ok: () => true, say: () => '', run: async env => saveBooking(env.ARCADE, { ...(await getBooking(env.ARCADE)), on: false }) },
  giveaway: { name: 'Giveaway opens', clean: d => ({ title: text(d.title, 80), prize: text(d.prize, 120), rules: para(d.rules, 800), endsAt: time(d.endsAt) }), ok: d => d.title && d.prize && d.endsAt, say: d => `${d.title} (${d.prize})`,
    run: async (env, d) => { await giveawayTables(env.ARCADE); const r = await changeGiveaway(env.ARCADE, { action: 'create', title: d.title, prize: d.prize, rules: d.rules, endsAt: new Date(d.endsAt).toISOString() }); if (r.error) throw new Error(r.error); return r; } },
};

async function read(db) { try { const v = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(KEY).first())?.value || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
const write = (db, q) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(KEY, JSON.stringify(q)).run();
async function bannerQueue(db) { try { const v = JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'site:banner_queue'").first())?.value || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }

export function cleanQueue(list) {
  return (Array.isArray(list) ? list : []).slice(0, MAX).map(x => {
    const k = KINDS[x?.kind]; if (!k || x.kind === 'banner' || !time(x.at)) return null;
    const data = k.clean(x.data || {}); if (!k.ok(data)) return null;
    return { id: time(x.id) || time(x.at), at: time(x.at), kind: x.kind, data, done: !!x.done, ranAt: x.ranAt ? time(x.ranAt) : null, error: x.error ? text(x.error, 160) : null };
  }).filter(Boolean);
}
// Dashboard list: what's coming (banners included) and what ran recently
export async function scheduleBoard(env, now = Date.now()) {
  await runDue(env, now);  // anything already due runs first, so the list is current
  const q = await read(env.ARCADE), banners = await bannerQueue(env.ARCADE);
  const item = x => ({ id: x.id, at: new Date(x.at).toISOString(), kind: x.kind, name: KINDS[x.kind].name, detail: KINDS[x.kind].say(x.data), until: x.data.until ? new Date(x.data.until).toISOString() : null, done: x.done, ranAt: x.ranAt ? new Date(x.ranAt).toISOString() : null, error: x.error });
  const coming = [...q.filter(x => !x.done).map(item), ...banners.map(b => ({ id: `b${b.id}`, at: new Date(b.from).toISOString(), kind: 'banner', name: KINDS.banner.name, detail: `“${b.text}”`, until: b.until ? new Date(b.until).toISOString() : null, done: false }))].sort((a, b) => a.at.localeCompare(b.at));
  return { coming, recent: q.filter(x => x.done).sort((a, b) => b.ranAt - a.ranAt).slice(0, 10).map(item) };
}
export async function addScheduled(env, b, now = Date.now()) {
  const at = time(b?.at), k = KINDS[b?.kind];
  if (!k) return { error: 'Pick what should change.' };
  if (!at || at <= now + 30000 || at > now + 90 * DAY) return { error: 'Pick a time in the next 90 days.' };
  if (b.kind === 'banner') {
    const r = await saveSite(env.ARCADE, { what: 'schedule', text: b.data?.text, link: b.data?.link, from: at, until: b.data?.until });
    return r.error ? r : { ok: true };
  }
  const data = k.clean(b.data || {});
  if (!k.ok(data)) return { error: b.kind === 'giveaway' ? 'Give the giveaway a title, a prize and an end time.' : 'Fill in what it should say.' };
  if (data.until && data.until <= at) return { error: 'The end time has to be after the start time.' };
  if (b.kind === 'giveaway' && data.endsAt <= at) return { error: 'The giveaway has to end after it opens.' };
  const q = await read(env.ARCADE);
  if (q.filter(x => !x.done).length >= MAX - 10) return { error: 'That’s a lot scheduled already. Remove some first.' };
  q.push({ id: now, at, kind: b.kind, data, done: false });
  await write(env.ARCADE, q);
  return { ok: true };
}
export async function cancelScheduled(env, id) {
  if (/^b\d+$/.test(String(id))) { await saveSite(env.ARCADE, { what: 'unschedule', id: Number(String(id).slice(1)) }); return { ok: true }; }
  const q = await read(env.ARCADE), n = Math.round(Number(id));
  await write(env.ARCADE, q.filter(x => x.id !== n || x.done));
  return { ok: true };
}
// Run everything that's due. Returns what ran (for one phone alert).
export async function runDue(env, now = Date.now()) {
  const db = env.ARCADE, q = await read(db);
  const due = q.filter(x => !x.done && x.at <= now).sort((a, b) => a.at - b.at);
  const ran = [];
  if (due.length) {
    // claim them first (done = true) so two visits at the same moment can't both run them
    for (const x of due) { x.done = true; x.ranAt = now; }
    await write(db, q.filter(x => !x.done || x.ranAt > now - KEEP_DONE));
    for (const x of due) {
      try { await KINDS[x.kind].run(env, x.data); ran.push({ name: KINDS[x.kind].name, detail: KINDS[x.kind].say(x.data) }); }
      catch (e) { x.error = text(e?.message || 'It didn’t work.', 160); ran.push({ name: KINDS[x.kind].name, detail: `didn’t work: ${x.error}`, failed: true }); }
    }
    await write(db, q.filter(x => !x.done || x.ranAt > now - KEEP_DONE));
  }
  // banners: the banner's own queue switches on when the site settings are next read; read them so it happens now
  const banners = await bannerQueue(db);
  if (banners.some(b => b.from <= now)) {
    await siteSettings(db);
    const left = new Set((await bannerQueue(db)).map(b => b.id)), went = banners.filter(b => !left.has(b.id));  // only ones that really switched on
    if (went.length) ran.push({ name: KINDS.banner.name, detail: `\u201c${went.at(-1).text}\u201d` });
  }
  return ran;
}
// Called from /api/hit on every visit: checks at most once a minute (claimed, so two visits can't both run it)
export async function maybeRunScheduled(env, now = Date.now()) {
  try {
    const db = env.ARCADE; if (!db) return;
    const slot = String(Math.floor(now / 60000));
    await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('schedule:tick', '')").run();
    const claim = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'schedule:tick' AND value != ?").bind(slot, slot).run();
    if (!claim.meta?.changes) return;
    const ran = await runDue(env, now);
    await (await import('./automations.js')).maybeScheduleRules(env, now);  // automations tied to the stream schedule
    await (await import('./coach.js')).maybeCoach(env, now);  // weekly stream coach (Sunday evening)
    await (await import('./secdigest.js')).maybeDigest(env, now);  // weekly security digest (Sunday 5 PM)
    if (ran.length) {
      const { alert } = await import('./push.js');
      await alert(env, 'quote', { title: ran.length === 1 ? `Scheduled: ${ran[0].name}${ran[0].failed ? ' didn’t work' : ''}` : `${ran.length} scheduled changes ran`, body: ran.map(r => `${r.name}${r.detail ? `: ${r.detail}` : ''}`).slice(0, 4).join(' · '), tab: 'site' });
    }
  } catch {}
}
