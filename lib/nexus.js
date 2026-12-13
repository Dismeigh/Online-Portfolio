// NEXUS (/dashboard/nexus/): talk to the dashboard. "Hey Nexus, what did I miss?", "who raided me this week?",
// "put up a banner saying I'm running late". Push-to-talk on the computer: the browser records a short clip, Workers AI
// (Whisper) turns it into words, and NEXUS answers from the dashboard's own data. Typing works too.
//
// How it stays trustworthy:
//  - Answers are built from the real numbers by code, never made up by an AI. The AI is only used to understand
//    a question the simple rules below didn't recognise, and it can only pick from the list of skills here.
//  - Anything that changes something (banners, the death counter, Lockdown) is shown first and waits for your OK.
//    Those go through the same code as the buttons, and the usual Face ID / code rules still apply.
//  - Private answers (money, clients, security) are marked so the page won't read them aloud while you're live.
//  - Nothing you say is kept: the audio and the words are thrown away after the answer. Only 'nexus:seen' (when you
//    last asked "what did I miss") and short-lived 'nexus:pend:*' confirmations are saved.
const DAY = 86400000;
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const json = (v, d) => { try { return (v ? JSON.parse(v) : d) ?? d; } catch { return d; } };
const all = async (db, sql, ...b) => ((await db.prepare(sql).bind(...b).all().catch(() => ({ results: [] }))).results || []);
const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const usd = c => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
const list = xs => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const mins = m => (m >= 60 ? `${Math.floor(m / 60)} hour${m >= 120 ? 's' : ''}${m % 60 ? ` ${m % 60} minutes` : ''}` : `${m} minutes`);
const etDay = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const when = t => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'long', hour: 'numeric', minute: '2-digit' });
const ago = (t, now) => { const m = Math.round((now - t) / 60000); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
export const clip = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// ---------- what NEXUS can look up ----------
async function liveNow(db, now) {
  const b = await db.prepare('SELECT stream, at, viewers, game FROM stream_beats ORDER BY at DESC LIMIT 1').first().catch(() => null);
  return b && now - b.at < 12 * 60000 ? { viewers: b.viewers, game: b.game, started: Date.parse(b.stream) } : null;
}
const SKILLS = {
  async live({ db, now }) {
    const l = await liveNow(db, now);
    if (!l) return { say: 'You’re offline right now.' };
    const m = Number.isFinite(l.started) ? Math.round((now - l.started) / 60000) : null;
    return { say: `You’re live${l.game ? ` in ${l.game}` : ''} with ${s(l.viewers, 'viewer')}${m != null ? `, ${mins(m)} in` : ''}.` };
  },
  async missed({ db, now }) {
    const seen = Number(await getS(db, 'nexus:seen')) || 0, since = Math.max(seen, now - 3 * DAY);
    const ev = await all(db, "SELECT type, name FROM twitch_events WHERE at > ? AND type <> 'pending' ORDER BY id", since);
    const by = t => ev.filter(e => e.type === t);
    const bits = [];
    const f = by('follow').length; if (f) bits.push(s(f, 'new follower'));
    const subs = [...by('sub'), ...by('resub'), ...by('gift')]; if (subs.length) bits.push(`${s(subs.length, 'sub')} (${list([...new Set(subs.map(x => x.name))].slice(0, 3))})`);
    const raids = by('raid'); if (raids.length) bits.push(`${s(raids.length, 'raid')} from ${list([...new Set(raids.map(x => x.name))].slice(0, 3))}`);
    const ch = by('cheer').length; if (ch) bits.push(s(ch, 'cheer'));
    const tips = await all(db, 'SELECT amount_cents FROM kofi_payments WHERE at > ?', since);
    if (tips.length) bits.push(`${s(tips.length, 'Ko-fi tip')} worth ${usd(tips.reduce((a, t) => a + t.amount_cents, 0))}`);
    const q = await all(db, 'SELECT id FROM quote_requests WHERE at > ?', since); if (q.length) bits.push(s(q.length, 'new quote request'));
    const tk = await all(db, "SELECT id FROM support_tickets WHERE at > ? AND status = 'open'", since); if (tk.length) bits.push(s(tk.length, 'new support request'));
    const trap = await all(db, 'SELECT id FROM decoy_hits WHERE at > ? AND targeted = 1', since); if (trap.length) bits.push(`${s(trap.length, 'hit')} on your security traps`);
    await putS(db, 'nexus:seen', String(now));
    const span = seen && seen > now - 3 * DAY ? `since you last asked ${ago(seen, now)}` : 'in the last 3 days';
    return { say: bits.length ? `${span[0].toUpperCase()}${span.slice(1)}: ${list(bits)}.` : `Nothing new ${span}.`, private: bits.some(b => /quote|support|Ko-fi|traps/.test(b)) };
  },
  async raids({ db, now, args }) {
    const days = Math.min(90, Math.max(1, Number(args?.days) || 7));
    const r = await all(db, 'SELECT at, name, viewers FROM twitch_raids WHERE at > ? ORDER BY at DESC LIMIT 20', now - days * DAY);
    if (!r.length) return { say: `No raids in the last ${s(days, 'day')}.` };
    return { say: `${s(r.length, 'raid')} in the last ${s(days, 'day')}: ${list(r.slice(0, 5).map(x => `${x.name} with ${x.viewers} (${ago(x.at, now)})`))}.` };
  },
  async laststream({ db }) {
    const x = await db.prepare('SELECT day, title, minutes, avg, peak, follows FROM stream_stats ORDER BY day DESC, id DESC LIMIT 1').first().catch(() => null);
    if (!x) return { say: 'I don’t have any finished streams saved yet.' };
    const bits = [x.minutes && mins(x.minutes), x.avg != null && `${Math.round(x.avg * 10) / 10} average viewers`, x.peak != null && `a peak of ${x.peak}`, x.follows != null && s(x.follows, 'new follower')].filter(Boolean);
    return { say: `Your last stream${x.title ? `, “${clip(x.title, 60)}”,` : ''} on ${new Date(`${x.day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })}: ${list(bits) || 'no numbers saved'}.` };
  },
  async money({ db, now, args }) {
    const period = ['today', 'week', 'month', 'year'].includes(args?.period) ? args.period : 'month';
    const today = etDay(now), from = period === 'today' ? today : period === 'week' ? etDay(now - 6 * DAY) : period === 'month' ? `${today.slice(0, 7)}-01` : `${today.slice(0, 4)}-01-01`;
    const fromMs = Date.parse(`${from}T05:00:00Z`);
    const kofi = (await all(db, 'SELECT amount_cents FROM kofi_payments WHERE at >= ?', fromMs)).reduce((a, r) => a + r.amount_cents, 0);
    const paid = (await all(db, 'SELECT amount_cents FROM payments WHERE day >= ?', from)).reduce((a, r) => a + r.amount_cents, 0);
    const spent = (await all(db, 'SELECT amount_cents FROM expenses WHERE day >= ?', from)).reduce((a, r) => a + r.amount_cents, 0);
    const label = { today: 'Today', week: 'In the last 7 days', month: 'This month', year: 'This year' }[period];
    return { say: `${label}: ${usd(kofi)} from Ko-fi and ${usd(paid)} from clients, ${usd(spent)} spent. That’s ${usd(kofi + paid - spent)} after costs.`, private: true };
  },
  async clients({ db, now }) {
    const jobs = await all(db, "SELECT client, stage, due FROM jobs WHERE stage IN ('booked', 'deposit', 'progress')");
    const today = etDay(now), soon = etDay(now + 7 * DAY);
    const late = jobs.filter(j => j.due && j.due < today), due = jobs.filter(j => j.due && j.due >= today && j.due <= soon);
    const q = (await all(db, "SELECT id FROM quote_requests WHERE status = 'new'")).length;
    const tk = (await all(db, "SELECT id FROM support_tickets WHERE status = 'open'")).length;
    const bits = [s(jobs.length, 'active job')];
    if (late.length) bits.push(`${late.length} past due (${list(late.slice(0, 3).map(j => clip(j.client, 40)))})`);
    if (due.length) bits.push(`${due.length} due this week (${list(due.slice(0, 3).map(j => clip(j.client, 40)))})`);
    if (q) bits.push(s(q, 'unanswered quote request'));
    if (tk) bits.push(s(tk, 'open support request'));
    return { say: `${list(bits)}.`, private: true };
  },
  async next({ env, now }) {
    try {
      const { ownSchedule } = await import('./streams.js');
      const n = (await ownSchedule(env, { now, max: 1 })).next;
      if (!n) return { say: 'Nothing is on the schedule yet.' };
      return { say: n.live ? `“${clip(n.title, 60)}” is on right now.` : `Next up: “${clip(n.title, 60)}”, ${when(Date.parse(n.start))}.` };
    } catch { return { say: 'I couldn’t read the schedule just now.' }; }
  },
  async security({ env, db }) {
    const { lockdownState } = await import('./lockdown.js');
    const { verifyChain } = await import('./audit.js');
    const lock = await lockdownState(db, true).catch(() => ({})), chain = await verifyChain(db).catch(() => ({ ok: false }));
    const d = json(await getS(db, 'secdigest:last'), null);
    const grade = d ? { clear: 'all clear', look: 'worth a look', act: 'needs action' }[d.grade] : null;
    return { say: `${lock.on ? 'Lockdown is ON. ' : ''}The audit trail is ${chain.ok ? 'sealed' : 'BROKEN'}.${grade ? ` Last weekly check: ${grade}${d.act?.[0] ? `. ${d.act[0]}` : ''}.` : ''}`, private: true };
  },
  async coach({ db }) {
    const r = json(await getS(db, 'coach:last'), null), m = r?.moves?.[0];
    return { say: m ? `This week’s top move: ${clip(m.title, 80)}. ${clip(m.why || m.detail || '', 200)}`.trim() : 'No coach report yet. It comes out Sunday evening.' };
  },
  async deaths({ db }) {
    const { getDeaths } = await import('./deaths.js'); const d = await getDeaths(db);
    return { say: d.game ? `${s(d.count, 'death')} in ${d.game} so far.` : 'The death counter isn’t running.' };
  },
  async help() {
    return { say: 'Ask me what you missed, if you’re live, who raided you, how the last stream went, money this month, clients, the next stream, security, the coach’s tip or the death count. I can also put up or take down the site banner, start or stop the death counter, and turn on Lockdown. I’ll always ask before changing anything.' };
  },
};
// ---------- what NEXUS can change (always confirmed first) ----------
const ACTIONS = {
  banner: { sum: a => `Put up the site banner: “${a.text}”`, ok: a => a.text.length >= 2, run: async (env, a) => (await import('./automations.js')).doAction(env, { type: 'banner', text: a.text, minutes: 480 }, {}, Date.now()), done: 'Banner’s up.' },
  banner_off: { sum: () => 'Take down the site banner', run: async env => (await import('./automations.js')).doAction(env, { type: 'banner_off' }, {}, Date.now()), done: 'Banner’s down.' },
  deaths_start: { sum: a => `Start the death counter for ${a.game}`, ok: a => a.game.length >= 2, run: async (env, a) => (await import('./deaths.js')).changeDeaths(env.ARCADE, { action: 'start', game: a.game }), done: 'Counter’s running. Good luck.' },
  deaths_end: { sum: () => 'Stop the death counter', run: async env => (await import('./deaths.js')).changeDeaths(env.ARCADE, { action: 'end' }), done: 'Counter stopped.' },
  lockdown: { sum: () => 'Turn on Lockdown: sign out every other device and pause the public forms', run: async (env, a, request) => (await import('./lockdown.js')).lockdownOn(env, request), done: 'Lockdown is on. Every other device is signed out.' },
};

// ---------- understanding what was said ----------
const strip = t => t.replace(/^\s*(hey|ok|okay|yo)?[\s,]*nexus[\s,.!?]*/i, '').trim();
export function route(said) {
  const t = strip(clip(said, 300)), l = t.toLowerCase();
  if (!l) return null;
  const quoted = (re) => { const m = t.match(re); return m ? clip(m[1].replace(/^["“']|["”'.!]+$/g, ''), 140) : ''; };
  // changes first, so "take down the banner" isn't read as a question
  if (/\b(lock ?down|lock (it|everything) down)\b/.test(l) && !/\b(lift|turn off|end|stop)\b/.test(l)) return { action: 'lockdown', args: {} };
  if (/\bbanner\b/.test(l) && /\b(take|pull|bring)\b.*\bdown\b|\b(remove|clear|hide|turn off|get rid|delete)\b/.test(l)) return { action: 'banner_off', args: {} };
  if (/\bbanner\b/.test(l) && /\b(put up|set|post|show|add|make)\b/.test(l)) return { action: 'banner', args: { text: quoted(/\b(?:saying|that says|says|reading|with|:)\s+(.+)$/i) } };
  if (/\b(death|deaths)\b.*\b(counter|count)\b|\bcounter\b/.test(l) && /\b(stop|end|finish)\b/.test(l)) return { action: 'deaths_end', args: {} };
  if (/\b(death|deaths)\b.*\b(counter|count)\b|\bcounter\b/.test(l) && /\b(start|begin)\b/.test(l)) return { action: 'deaths_start', args: { game: quoted(/\bfor\s+(.+)$/i) } };
  // questions
  if (/\b(miss|missed|catch me up|anything new|what'?s new|update me)\b/.test(l)) return { skill: 'missed' };
  if (/\braid/.test(l)) { const d = l.match(/(\d+)\s*days?/); return { skill: 'raids', args: { days: d ? Number(d[1]) : /month/.test(l) ? 30 : /today/.test(l) ? 1 : 7 } }; }
  if (/\b(last|previous|yesterday'?s?)\b.*\bstream\b|\bhow did .*stream/.test(l)) return { skill: 'laststream' };
  if (/\b(am i live|are we live|live right now|how many viewers|viewers right now|viewer count)\b/.test(l)) return { skill: 'live' };
  if (/\b(money|earn|earned|made|make|income|revenue|tips|spent|profit)\b/.test(l)) return { skill: 'money', args: { period: /\btoday\b/.test(l) ? 'today' : /\bweek\b/.test(l) ? 'week' : /\byear\b/.test(l) ? 'year' : 'month' } };
  if (/\b(client|clients|jobs?|quotes?|projects?|support)\b/.test(l)) return { skill: 'clients' };
  if (/\b(next stream|when do i stream|schedule|stream next|streaming next)\b/.test(l)) return { skill: 'next' };
  if (/\b(security|safe|hacked|audit|lockdown status)\b/.test(l)) return { skill: 'security' };
  if (/\b(coach|tip for|advice|what should i try)\b/.test(l)) return { skill: 'coach' };
  if (/\b(death|deaths|died)\b/.test(l)) return { skill: 'deaths' };
  if (/\b(help|what can you do)\b/.test(l)) return { skill: 'help' };
  return null;
}
// When the rules miss: the AI may only answer with one name from these lists (and a short text for banners / games)
async function aiRoute(env, said) {
  if (!env.AI || typeof env.AI.run !== 'function') return null;
  const names = [...Object.keys(SKILLS), ...Object.keys(ACTIONS)];
  const prompt = [
    { role: 'system', content: `You route requests for a streamer's dashboard assistant. Reply with JSON only, like {"name":"money","period":"month"}. name must be one of: ${names.join(', ')}. Extra fields allowed: period (today|week|month|year) for money, days (number) for raids, text (banner wording) for banner, game for deaths_start. If nothing fits, reply {"name":"none"}.` },
    { role: 'user', content: clip(said, 300) },
  ];
  let out; try { out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', { messages: prompt, max_tokens: 60, temperature: 0 }); } catch { return null; }
  const m = String(out?.response || '').match(/\{[^{}]*\}/); if (!m) return null;
  const j = json(m[0], {}); if (!names.includes(j.name)) return null;
  if (ACTIONS[j.name]) return { action: j.name, args: { text: clip(j.text, 140), game: clip(j.game, 60) } };
  return { skill: j.name, args: { period: j.period, days: j.days } };
}

// ---------- the conversation ----------
const tok = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
export async function ask(env, said, now = Date.now()) {
  const db = env.ARCADE, heard = clip(said, 300);
  if (!heard) return { say: 'I didn’t catch that.' };
  const r = route(heard) || await aiRoute(env, heard);
  const live = !!(await liveNow(db, now));
  if (!r) return { heard, say: 'I’m not sure how to help with that yet. Say “help” to hear what I can do.', live };
  if (r.action) {
    const a = ACTIONS[r.action], args = { text: clip(r.args?.text, 140), game: clip(r.args?.game, 60) };
    if (a.ok && !a.ok(args)) return { heard, say: r.action === 'banner' ? 'What should the banner say? Try “put up a banner saying back at 9”.' : 'Which game? Try “start the death counter for Phasmophobia”.', live };
    const id = tok();
    await putS(db, `nexus:pend:${id}`, JSON.stringify({ action: r.action, args, exp: now + 2 * 60000 }));
    if (Math.random() < 0.2) await db.prepare("DELETE FROM site_settings WHERE key LIKE 'nexus:pend:%' AND json_valid(value) AND json_extract(value, '$.exp') < ?").bind(now).run().catch(() => {});
    return { heard, say: `${a.sum(args)}. Should I go ahead?`, confirm: { id, what: a.sum(args) }, live };
  }
  const out = await SKILLS[r.skill]({ env, db, now, args: r.args || {} });
  return { heard, ...out, live };
}
export async function confirm(env, request, id, yes, now = Date.now()) {
  const db = env.ARCADE;
  if (!/^[0-9a-f]{24}$/.test(String(id || ''))) return { error: 'That request expired. Ask again.' };
  const key = `nexus:pend:${id}`, row = await getS(db, key);
  const del = await db.prepare('DELETE FROM site_settings WHERE key = ?').bind(key).run();  // single use
  const p = json(row, null);
  if (!p || !del.meta?.changes || p.exp < now) return { error: 'That request expired. Ask again.' };
  if (!yes) return { say: 'Okay, I won’t.' };
  const a = ACTIONS[p.action]; if (!a) return { error: 'That request expired. Ask again.' };
  const res = await a.run(env, p.args, request);
  if (res?.error) return { error: res.error };
  return { say: a.done, cookie: res?.cookie || null, did: p.action };
}
export function answerOf(said) {
  const l = strip(clip(said, 80)).toLowerCase().replace(/[.!?,]/g, '').trim();
  if (/^(yes|yeah|yep|yup|sure|ok|okay|do it|go ahead|go for it|confirm|confirmed|affirmative|please do|yes please)$/.test(l)) return true;
  if (/^(no|nope|nah|cancel|stop|don'?t|never ?mind|abort|negative)$/.test(l)) return false;
  return null;
}
