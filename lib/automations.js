// Automations (dashboard, Site tab): "when this happens, do that" rules that run on their own.
// Triggers come from live Twitch events (lib/twitchevents.js) and Ko-fi (lib/kofi.js); actions reuse what the site already
// does (banner, Right now status, site look, death counter, ghost guessing, phone alert) plus an optional Discord post
// (DISCORD_WEBHOOK_URL, a Discord channel webhook Dismeigh adds in Cloudflare).
// Stored: site_settings 'auto:rules' (backed up), 'auto:log' (last 40 runs, not backed up), 'auto:last' (per-rule last run).
// Safety: every rule has a cool-down so one burst can't fire it again and again, at most 30 runs an hour overall, and
// text from Twitch (names, games) is cleaned before it goes anywhere; Discord posts can't ping @everyone or roles.
import { saveSite } from './content.js';
import { changeDeaths } from './deaths.js';
import { changeGhosts } from './ghosts.js';
import { SEASONS } from './content.js';
const KEY = 'auto:rules', LOG = 'auto:log', LAST = 'auto:last', MAX_RULES = 30, HOUR = 3600000;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const json = (v, d) => { try { const x = v ? JSON.parse(v) : d; return x ?? d; } catch { return d; } };

// What can start a rule. "cool" = minutes before the same rule can run again from this trigger.
export const TRIGGERS = {
  live: { name: 'I go live', cool: 120, words: ['game', 'title'] },
  offline: { name: 'I go offline', cool: 120, words: [] },
  game: { name: 'I switch to a game', cool: 10, words: ['game', 'title'], param: 'game' },
  raid: { name: 'A raid lands', cool: 1, words: ['name', 'viewers'], param: 'min' },
  follows: { name: 'Follows today reach a number', cool: 0, words: ['count'], param: 'min' },
  sub: { name: 'Someone subs, resubs or gifts', cool: 0, words: ['name'] },
  cheer: { name: 'A cheer lands', cool: 0, words: ['name', 'bits'], param: 'min' },
  reward: { name: 'A channel point reward is redeemed', cool: 0, words: ['name', 'reward'], param: 'reward' },
  kofi: { name: 'Ko-fi support comes in', cool: 0, words: ['amount'] },
  spike: { name: 'Site traffic suddenly spikes', cool: 180, words: ['count', 'source', 'page'] },
  before: { name: 'Before a scheduled stream', cool: 0, words: ['time', 'title'], param: 'min' },
  late: { name: 'I\u2019m not live yet after my start time', cool: 0, words: ['time', 'title'], param: 'min' },
};
// What a rule can do. "fields" are what the dashboard asks for; {words} in text get filled in from the event.
export const ACTIONS = {
  banner: { name: 'Put up a site banner', fields: ['text', 'link', 'minutes'] },
  banner_off: { name: 'Take the site banner down', fields: [] },
  now: { name: 'Set the Right now status', fields: ['text', 'minutes'] },
  now_off: { name: 'Clear the Right now status', fields: [] },
  look: { name: 'Change the site look', fields: ['mode'] },
  deaths_start: { name: 'Start the death counter', fields: ['text'] },
  deaths_end: { name: 'End the death counter run', fields: [] },
  ghosts_open: { name: 'Open ghost guessing', fields: [] },
  push: { name: 'Send me a phone alert', fields: ['text'] },
  discord: { name: 'Post in Discord', fields: ['text'] },
  late_mark: { name: 'Mark tonight\u2019s stream as running late', fields: ['lateby'] },
};
const LATE_STEPS = [10, 15, 20, 30, 45, 60, 90, 120];
const cleanAction = a => {
  const k = ACTIONS[a?.type]; if (!k) return null;
  const out = { type: a.type };
  if (k.fields.includes('text')) out.text = text(a.text, a.type === 'discord' ? 400 : 140);
  if (k.fields.includes('link')) { const l = text(a.link, 200); out.link = /^\/[^/]/.test(l) || /^https:\/\//i.test(l) ? l : ''; }
  if (k.fields.includes('minutes')) out.minutes = num(a.minutes, 0, 60 * 24 * 7, 0);
  if (k.fields.includes('lateby')) { const n = num(a.lateby, 0, 120, 15); out.lateby = LATE_STEPS.reduce((b, x) => (Math.abs(x - n) < Math.abs(b - n) ? x : b), 15); }
  if (k.fields.includes('mode')) out.mode = ['auto', 'off', ...SEASONS].includes(a.mode) ? a.mode : 'auto';
  if (['banner', 'now', 'push', 'discord'].includes(a.type) && !out.text) return null;
  return out;
};
export function cleanRules(list) {
  return (Array.isArray(list) ? list : []).slice(0, MAX_RULES).map(r => {
    const t = TRIGGERS[r?.trigger?.type]; if (!t) return null;
    const trigger = { type: r.trigger.type };
    if (t.param === 'game') trigger.game = text(r.trigger.game, 60);
    if (t.param === 'reward') trigger.reward = text(r.trigger.reward, 60);
    if (t.param === 'min') trigger.min = num(r.trigger.min, 0, 1e6, 0);
    if (r.trigger.type === 'before') trigger.min = num(r.trigger.min, 5, 24 * 60, 30) || 30;
    if (r.trigger.type === 'late') trigger.min = num(r.trigger.min, 1, 180, 10) || 10;
    if (t.param === 'game' && !trigger.game) return null;
    if (r.trigger.type === 'follows' && !trigger.min) return null;
    const actions = (Array.isArray(r.actions) ? r.actions : []).slice(0, 5).map(cleanAction).filter(Boolean);
    if (!actions.length) return null;
    return { id: num(r.id, 1, 9e15, Date.now()), on: r.on !== false, name: text(r.name, 60), trigger, actions };
  }).filter(Boolean);
}
export async function getRules(db) { return cleanRules(json(await getS(db, KEY), [])); }

// Ready-made rules for the dashboard's "Add a starter" buttons
export const STARTERS = [
  { name: 'Live banner', trigger: { type: 'live' }, actions: [{ type: 'banner', text: 'Live now: {game}. Come hang out!', link: 'https://www.twitch.tv/dismeigh', minutes: 0 }] },
  { name: 'Banner down when I end', trigger: { type: 'offline' }, actions: [{ type: 'banner_off' }, { type: 'now_off' }] },
  { name: 'Death counter follows the game', trigger: { type: 'live' }, actions: [{ type: 'deaths_start', text: '{game}' }] },
  { name: 'Phasmophobia: open ghost guessing', trigger: { type: 'game', game: 'Phasmophobia' }, actions: [{ type: 'ghosts_open' }] },
  { name: 'Big raid alert', trigger: { type: 'raid', min: 5 }, actions: [{ type: 'push', text: '{name} raided with {viewers}!' }, { type: 'now', text: 'Welcome, {name} raiders!', minutes: 30 }] },
  { name: 'Going-live Discord post', trigger: { type: 'live' }, actions: [{ type: 'discord', text: 'Dismeigh is live with {game}! https://www.twitch.tv/dismeigh' }] },
  { name: 'Starting soon (30 min before)', trigger: { type: 'before', min: 30 }, actions: [{ type: 'now', text: 'Live at {time}: {title}', minutes: 45 }, { type: 'discord', text: 'Starting in 30 minutes: {title} at {time}! https://www.twitch.tv/dismeigh' }] },
  { name: 'Late nudge (10 min after start)', trigger: { type: 'late', min: 10 }, actions: [{ type: 'push', text: 'It\u2019s {time} + 10 and you\u2019re not live. Running late?' }] },
  { name: 'Traffic spike banner', trigger: { type: 'spike' }, actions: [{ type: 'push', text: 'Spike from {source} on {page}. Say hi!' }] },
];

// Fill {words} from the event, cleaned (names and games come from Twitch)
const fill = (t, ctx) => String(t || '').replace(/\{(\w+)\}/g, (m, w) => (ctx[w] !== undefined && ctx[w] !== null ? text(ctx[w], 80) : ''));
function matches(rule, type, ctx) {
  const t = rule.trigger; if (!rule.on || t.type !== type) return false;
  if (type === 'game') return !!ctx.game && String(ctx.game).toLowerCase().includes(t.game.toLowerCase());
  if (type === 'reward') return !t.reward || String(ctx.reward || '').toLowerCase().includes(t.reward.toLowerCase());
  if (type === 'follows') return ctx.count === t.min;
  if (type === 'before' || type === 'late') return ctx.ruleId === rule.id;  // the schedule check picks the rule  // exactly when today's follows reach the number
  if (['raid', 'cheer'].includes(type)) return Number(type === 'raid' ? ctx.viewers : ctx.bits) >= (t.min || 0);
  return true;
}
async function discordPost(env, msg) {
  const url = String(env.DISCORD_WEBHOOK_URL || '');
  if (!/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/.test(url)) throw new Error('Add DISCORD_WEBHOOK_URL in Cloudflare first.');
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: msg.slice(0, 1900), allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Discord said no (${r.status}).`);
}
export async function doAction(env, a, ctx, now) {
  const db = env.ARCADE, until = a.minutes ? now + a.minutes * 60000 : null;
  switch (a.type) {
    case 'banner': return saveSite(db, { what: 'banner', text: fill(a.text, ctx), link: a.link, until });
    case 'banner_off': return saveSite(db, { what: 'banner', text: '' });
    case 'now': return saveSite(db, { what: 'now', text: fill(a.text, ctx), until });
    case 'now_off': return saveSite(db, { what: 'now', text: '' });
    case 'look': return saveSite(db, { what: 'look', mode: a.mode });
    case 'deaths_start': { const g = fill(a.text || '{game}', ctx) || ctx.game; if (!g) throw new Error('No game to start the counter with.'); return changeDeaths(db, { action: 'start', game: g }, now); }
    case 'deaths_end': return changeDeaths(db, { action: 'end' }, now);
    case 'ghosts_open': return changeGhosts(db, { action: 'open' }, now);
    case 'push': { const { alert } = await import('./push.js'); return alert(env, 'auto', { title: 'Automation', body: fill(a.text, ctx), tab: 'site' }); }
    case 'discord': return discordPost(env, fill(a.text, ctx));
    case 'late_mark': {
      if (!ctx.streamId || !ctx.date) throw new Error('Only works from a scheduled stream.');
      const { changeStreams } = await import('./streams.js');
      return changeStreams(db, { action: 'late', id: ctx.streamId, date: ctx.date, minutes: a.lateby, note: '' });
    }
  }
}
// Run every rule that matches. Called from the event handlers; never throws.
export async function runAutomations(env, type, ctx = {}, now = Date.now()) {
  try {
    const db = env.ARCADE; if (!db || !TRIGGERS[type]) return [];
    const rules = (await getRules(db)).filter(r => matches(r, type, ctx)); if (!rules.length) return [];
    const last = json(await getS(db, LAST), {}), log = json(await getS(db, LOG), []);
    const recent = log.filter(l => l.at > now - HOUR).length;
    const ran = [];
    for (const r of rules) {
      const cool = TRIGGERS[type].cool * 60000;
      if (cool && last[r.id] && now - last[r.id] < cool) continue;
      if (recent + ran.length >= 30) break;  // runaway guard
      last[r.id] = now;
      await putS(db, LAST, JSON.stringify(last));  // claim before running, so a duplicate event can't run it twice
      const errors = [];
      for (const a of r.actions) { try { const out = await doAction(env, a, ctx, now); if (out?.error) errors.push(`${ACTIONS[a.type].name}: ${out.error}`); } catch (e) { errors.push(`${ACTIONS[a.type].name}: ${text(e?.message || 'didn’t work', 120)}`); } }
      ran.push({ at: now, id: r.id, name: r.name || TRIGGERS[type].name, trigger: type, ok: !errors.length, errors });
    }
    if (ran.length) await putS(db, LOG, JSON.stringify([...ran, ...log].slice(0, 40)));
    for (const k of Object.keys(last)) if (now - last[k] > 30 * 86400000) delete last[k];
    return ran;
  } catch { return []; }
}
// Stream start, end and game switches, from either live Twitch events or the site's 5-minute Twitch check. Each stream
// fires "I go live" once (matched by its start time), "I go offline" once, and "I switch to a game" when the category changes.
export async function streamStarted(env, { startedAt, game, title } = {}, now = Date.now()) {
  const db = env.ARCADE, start = Date.parse(startedAt || '') || now, prev = Number(await getS(db, 'auto:stream')) || 0;
  await db.prepare("DELETE FROM site_settings WHERE key = 'auto:offseen'").run();  // seen live again: any offline blip is forgotten
  if (prev && Math.abs(prev - start) < 15 * 60000) return gameNow(env, game, title, now);
  await putS(db, 'auto:stream', String(start));
  await runAutomations(env, 'live', { game, title }, now);
  return gameNow(env, game, title, now);
}
export async function streamEnded(env, now = Date.now(), { confirm = false } = {}) {
  const db = env.ARCADE; if (!(await getS(db, 'auto:stream'))) return;
  if (confirm) {  // the 5-minute check: only believe "offline" when it's seen twice in a row, 4+ minutes apart (Twitch's API can blip)
    const first = Number(await getS(db, 'auto:offseen')) || 0;
    if (!first || now - first > 20 * 60000) { await putS(db, 'auto:offseen', String(now)); return; }
    if (now - first < 4 * 60000) return;
  }
  await db.prepare("DELETE FROM site_settings WHERE key IN ('auto:stream', 'auto:game', 'auto:offseen')").run();
  await (await import('./heartbeat.js')).finishStream(env, now);  // stream heartbeat: fill in Stream stats
  await runAutomations(env, 'offline', {}, now);
}
export async function gameNow(env, game, title, now = Date.now()) {
  game = text(game, 80); if (!game) return;
  const db = env.ARCADE, prev = await getS(db, 'auto:game');
  if (prev === game) return;
  await putS(db, 'auto:game', game);
  await runAutomations(env, 'game', { game, title }, now);
}
// Schedule-based rules ("Before a scheduled stream", "I'm not live yet after my start time"), checked every minute from
// the scheduled-changes tick. Each rule runs once per scheduled stream.
export async function maybeScheduleRules(env, now = Date.now()) {
  try {
    const db = env.ARCADE, rules = (await getRules(db)).filter(r => r.on && ['before', 'late'].includes(r.trigger.type));
    if (!rules.length) return [];
    const { ownSchedule } = await import('./streams.js');
    const sched = await ownSchedule(env, { now, max: 6 });
    const fired = json(await getS(db, 'auto:schedfired'), {}), ran = [];
    for (const ev of sched.upcoming || []) {
      const start = Date.parse(ev.start); if (!Number.isFinite(start) || ev.allDay) continue;
      const m = /^stream-(\d+)@/.exec(ev.id || ''), date = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(start);
      const ctx = { time: new Date(start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }), title: ev.title, streamId: m ? Number(m[1]) : null, date };
      for (const r of rules) {
        const key = `${r.id}|${ev.start}`; if (fired[key]) continue;
        let due = false;
        if (r.trigger.type === 'before') due = now >= start - r.trigger.min * 60000 && now < start + 5 * 60000;
        else if (now >= start + r.trigger.min * 60000 && now < start + 3 * 3600000 && !ev.late) {
          const { channelStatus } = await import('./twitch.js');
          const st = await channelStatus(env).catch(() => null);
          due = st ? !st.live : false;  // only when Twitch says not live (no answer = don't guess)
          if (st?.live) { fired[key] = now; continue; }  // live: this one is settled
        }
        if (!due) continue;
        fired[key] = now; await putS(db, 'auto:schedfired', JSON.stringify(fired));  // claim before running
        ran.push(...await runAutomations(env, r.trigger.type, { ...ctx, ruleId: r.id }, now));
      }
    }
    for (const k of Object.keys(fired)) if (now - fired[k] > 3 * 86400000) delete fired[k];
    await putS(db, 'auto:schedfired', JSON.stringify(fired));
    return ran;
  } catch { return []; }
}
// Dashboard
export async function autoBoard(env) {
  const db = env.ARCADE;
  return { rules: await getRules(db), log: json(await getS(db, LOG), []).slice(0, 20), triggers: Object.fromEntries(Object.entries(TRIGGERS).map(([k, v]) => [k, { name: v.name, words: v.words, param: v.param || null }])),
    actions: Object.fromEntries(Object.entries(ACTIONS).map(([k, v]) => [k, { name: v.name, fields: v.fields }])), starters: STARTERS, seasons: SEASONS,
    discord: !!env.DISCORD_WEBHOOK_URL, twitch: !!(await getS(db, 'twitch:es')) };
}
export async function changeAutomations(env, b) {
  const db = env.ARCADE; let rules = await getRules(db);
  if (b?.action === 'save') {
    const [r] = cleanRules([{ ...b.rule, id: b.rule?.id || Date.now() }]);
    if (!r) return { error: 'Pick what starts it and at least one thing to do (with its text filled in).' };
    const i = rules.findIndex(x => x.id === r.id);
    if (i < 0 && rules.length >= MAX_RULES) return { error: `That’s ${MAX_RULES} automations. Remove one first.` };
    if (i < 0) rules.push(r); else rules[i] = r;
    if (r.actions.some(a => a.type === 'push') && !(await getS(db, 'auto:pushadded'))) {  // first phone-alert rule: turn on that alert kind once
      await putS(db, 'auto:pushadded', '1');
      const subs = (await db.prepare('SELECT endpoint, kinds FROM push_subs').all().catch(() => ({ results: [] }))).results || [];
      for (const s of subs) { const k = json(s.kinds, []); if (!k.includes('auto')) await db.prepare('UPDATE push_subs SET kinds = ? WHERE endpoint = ?').bind(JSON.stringify([...k, 'auto']), s.endpoint).run(); }
    }
  } else if (b?.action === 'starter') {
    const s = STARTERS[num(b.n, 0, STARTERS.length - 1, 0)];
    if (rules.length >= MAX_RULES) return { error: `That’s ${MAX_RULES} automations. Remove one first.` };
    rules.push(cleanRules([{ ...s, id: Date.now() }])[0]);
  } else if (b?.action === 'toggle') { const r = rules.find(x => x.id === Number(b.id)); if (r) r.on = !!b.on; }
  else if (b?.action === 'delete') rules = rules.filter(x => x.id !== Number(b.id));
  else if (b?.action === 'try') {  // run one rule now with sample values, ignoring its trigger and cool-down
    const r = rules.find(x => x.id === Number(b.id)); if (!r) return { error: 'That automation is gone.' };
    const sample = { game: 'Test Game', title: 'Test stream', name: 'TestViewer', viewers: 12, bits: 100, reward: 'Give Pluto a treat', count: r.trigger.min || 5, amount: '$5.00', time: '8:00 PM', source: 'Reddit', page: '/' };
    const errors = [];
    for (const a of r.actions) { try { const out = await doAction(env, a, sample, Date.now()); if (out?.error) errors.push(out.error); } catch (e) { errors.push(text(e?.message, 120)); } }
    return { ...(await autoBoard(env)), tried: errors.length ? `Ran with problems: ${errors.join(' · ')}` : 'Ran it once with test values. Check the site.' };
  } else return { error: 'Unknown action.' };
  await putS(db, KEY, JSON.stringify(rules));
  return autoBoard(env);
}
