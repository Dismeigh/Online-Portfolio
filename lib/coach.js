// Weekly stream coach (dashboard, Streams tab): every Sunday evening, reads the last 4 weeks of stream heartbeats
// (lib/heartbeat.js) and Stream stats and turns them into up to 3 concrete moves for next week, each backed by your own
// numbers. Tap "I'll try this" on a move and next Sunday's report checks how it went.
// Stored: site_settings 'coach:last' (the latest report), 'coach:trying' (moves you picked), 'coach:week' (claim).
// Numbers only; nothing about viewers.
import { fadePoint } from './copilot.js';
const DAY = 86400000, WEEK = 7 * DAY;
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const json = (v, d) => { try { return (v ? JSON.parse(v) : d) ?? d; } catch { return d; } };
const one = n => Math.round(n * 10) / 10;
const avg = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const mins = ms => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`; };
const parts = t => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'long', hour: 'numeric', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(t).map(p => [p.type, p.value]));
const dayOf = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);

// Per stream: its samples, length, average, follows and follows per hour by game
async function streamsSince(db, since) {
  const { beatTables } = await import('./heartbeat.js'); await beatTables(db);
  const rows = (await db.prepare('SELECT stream, at, viewers, game FROM stream_beats WHERE at > ? ORDER BY stream, at').bind(since).all()).results || [];
  const marks = (await db.prepare("SELECT stream, at, kind FROM stream_marks WHERE at > ? AND kind IN ('follow', 'raid')").bind(since).all()).results || [];
  const by = new Map(); for (const r of rows) { if (!by.has(r.stream)) by.set(r.stream, []); by.get(r.stream).push(r); }
  return [...by.entries()].filter(([, b]) => b.length >= 4).map(([id, b]) => {
    const start = Date.parse(id), end = b.at(-1).at, games = {};
    for (let i = 0; i < b.length; i++) { const g = b[i].game || 'Unknown', dt = i + 1 < b.length ? Math.min(b[i + 1].at - b[i].at, 10 * 60000) : 0; const x = games[g] || (games[g] = { ms: 0, v: [], follows: 0 }); x.ms += dt; x.v.push(b[i].viewers); }
    const fl = marks.filter(m => m.stream === id && m.kind === 'follow');
    for (const f of fl) { const at = b.filter(x => x.at <= f.at).at(-1) || b[0]; const g = at.game || 'Unknown'; games[g].follows++; }
    return { id, start, minutes: Math.round((end - start) / 60000), avg: avg(b.map(x => x.viewers)), follows: fl.length, opener: b[0].game || '', games, beats: b,
      weekday: parts(start).weekday, raids: marks.filter(m => m.stream === id && m.kind === 'raid').length };
  });
}
export async function buildCoach(env, now = Date.now()) {
  const db = env.ARCADE, all = await streamsSince(db, now - 28 * DAY);
  const week = all.filter(s => s.start > now - WEEK), before = all.filter(s => s.start <= now - WEEK);
  const sum = list => ({ streams: list.length, hours: one(list.reduce((a, s) => a + s.minutes, 0) / 60), avg: list.length ? one(avg(list.map(s => s.avg))) : null, follows: list.reduce((a, s) => a + s.follows, 0) });
  const report = { at: now, week: sum(week), before: before.length ? { ...sum(before), weeks: 3 } : null, moves: [], checkIn: [] };
  if (all.length < 2) { report.note = 'Not enough streams yet. The coach needs at least 2 streams from the last 4 weeks (with the stream heartbeat running) to spot patterns.'; return report; }
  const moves = [];
  // By game across the 4 weeks (only games with an hour or more)
  const games = {};
  for (const s of all) for (const [g, x] of Object.entries(s.games)) { const y = games[g] || (games[g] = { ms: 0, v: [], follows: 0, streams: 0 }); y.ms += x.ms; y.v.push(...x.v); y.follows += x.follows; y.streams++; }
  const G = Object.entries(games).filter(([, x]) => x.ms >= 3600000).map(([g, x]) => ({ game: g, avg: avg(x.v), fph: x.follows / (x.ms / 3600000), hours: x.ms / 3600000, streams: x.streams }));
  if (G.length >= 2) {
    const best = [...G].sort((a, b) => b.avg - a.avg), top = best[0], rest = avg(best.slice(1).map(g => g.avg));
    if (top.avg >= rest * 1.2 && top.avg - rest >= 1) moves.push({ id: `lead-${top.game}`, score: top.avg / rest, title: `Lead with ${top.game}`, why: `It holds ${one(top.avg)} viewers on average over ${one(top.hours)} hours, vs ${one(rest)} for your other games.`, tryText: `Open your next streams with ${top.game}, and save newer games for later in the night.` });
    const ff = [...G].sort((a, b) => b.fph - a.fph);
    if (ff[0].fph >= 0.5 && ff[0].fph >= 1.5 * (ff[1]?.fph || 0) && ff[0].game !== top.game) moves.push({ id: `follow-${ff[0].game}`, score: 1.4, title: `${ff[0].game} wins you followers`, why: `${one(ff[0].fph)} follows an hour, vs ${one(ff[1]?.fph || 0)} for ${ff[1]?.game || 'the rest'}.`, tryText: `Give ${ff[0].game} a regular slot this week.` });
  }
  // How long streams should run: where viewers usually fade, vs how long you stream
  const fade = fadePoint(all.slice(-6).map(s => s.beats));
  const typical = avg(all.map(s => s.minutes));
  if (fade && typical && typical * 60000 > fade.at + 25 * 60000) moves.push({ id: 'length', score: 1.3, title: `Wrap up around ${mins(fade.at + 10 * 60000)}`, why: `In ${fade.of} recent streams viewers started drifting off around ${mins(fade.at)}, but you usually stream ${mins(typical * 60000)}.`, tryText: `End on a high: plan your best bit for the last 20 minutes, then raid someone.` });
  // Best night (needs at least 2 streams on it)
  const nights = {};
  for (const s of all) (nights[s.weekday] || (nights[s.weekday] = [])).push(s.avg);
  const N = Object.entries(nights).filter(([, v]) => v.length >= 2).map(([d, v]) => ({ day: d, avg: avg(v), n: v.length })).sort((a, b) => b.avg - a.avg);
  if (N.length >= 2 && N[0].avg >= N[1].avg * 1.25) moves.push({ id: `night-${N[0].day}`, score: N[0].avg / N[1].avg, title: `${N[0].day} is your night`, why: `${one(N[0].avg)} average viewers over ${N[0].n} ${N[0].day} streams, vs ${one(N[1].avg)} on ${N[1].day}s.`, tryText: `Keep ${N[0].day} on the schedule, and put your best stream of the week there.` });
  // Openings: streams whose first 30 minutes are slow
  const slow = all.filter(s => { const first = s.beats.filter(b => b.at < s.start + 30 * 60000).map(b => b.viewers); return first.length >= 3 && avg(first) < s.avg * 0.7; });
  if (slow.length >= Math.max(2, all.length / 2)) moves.push({ id: 'opening', score: 1.2, title: 'Make the first 30 minutes count', why: `In ${slow.length} of ${all.length} streams the first half hour had far fewer viewers than the rest.`, tryText: 'Turn on the "Starting soon" automation, and start with something quick and fun while people arrive.' });
  report.moves = moves.sort((a, b) => b.score - a.score).slice(0, 3).map(({ score, ...m }) => m);
  if (!report.moves.length) report.note = 'No clear patterns yet. Your streams are pretty even; keep streaming and the coach will find something.';
  // How last week's picks went: this week's numbers vs the weeks before
  const trying = json(await getS(db, 'coach:trying'), []).filter(t => t.since > now - 3 * WEEK);
  if (trying.length && week.length && before.length) {
    const a = sum(week), b = sum(before), fphA = a.hours ? a.follows / a.hours : 0, fphB = b.hours ? b.follows / b.hours : 0;
    report.checkIn = trying.map(t => ({ title: t.title, text: `Since you tried it: ${a.avg} average viewers (was ${b.avg}), ${one(fphA)} follows an hour (was ${one(fphB)}).` }));
  }
  return report;
}
const bodyOf = r => (r.moves.length ? r.moves.map((m, i) => `${i + 1}. ${m.title}`).join(' · ') : r.note || 'Your weekly coach report is ready.');
// Sunday from 6 PM Eastern, once a week; driven by the once-a-minute check (lib/scheduled.js)
export async function maybeCoach(env, now = Date.now()) {
  try {
    const db = env.ARCADE; if (!db) return;
    const p = parts(now); if (p.weekday !== 'Sunday' || Number(p.hour) < 18) return;
    if ((await getS(db, 'coach:off')) === '1') return;
    const wk = dayOf(now);
    await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('coach:week', '')").run();
    const claim = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'coach:week' AND value != ?").bind(wk, wk).run();
    if (!claim.meta?.changes) return;
    const r = await buildCoach(env, now);
    await putS(db, 'coach:last', JSON.stringify(r));
    if (!(await getS(db, 'coach:kindadded'))) {  // first report: switch this alert on for every device that gets alerts
      await putS(db, 'coach:kindadded', '1');
      const subs = (await db.prepare('SELECT endpoint, kinds FROM push_subs').all().catch(() => ({ results: [] }))).results || [];
      for (const s of subs) { const k = json(s.kinds, []); if (!k.includes('coach')) await db.prepare('UPDATE push_subs SET kinds = ? WHERE endpoint = ?').bind(JSON.stringify([...k, 'coach']), s.endpoint).run(); }
    }
    const { alert } = await import('./push.js');
    await alert(env, 'coach', { title: 'Your weekly stream coach', body: bodyOf(r), tab: 'streams' });
  } catch {}
}
export async function coachBoard(env, { fresh = false } = {}, now = Date.now()) {
  const db = env.ARCADE;
  let r = json(await getS(db, 'coach:last'), null);
  if (fresh || !r) { r = await buildCoach(env, now); await putS(db, 'coach:last', JSON.stringify(r)); }
  return { report: r, trying: json(await getS(db, 'coach:trying'), []), off: (await getS(db, 'coach:off')) === '1' };
}
export async function changeCoach(env, b, now = Date.now()) {
  const db = env.ARCADE, list = json(await getS(db, 'coach:trying'), []);
  if (b?.action === 'try') {
    const m = (json(await getS(db, 'coach:last'), {})?.moves || []).find(x => x.id === String(b.id)); if (!m) return { error: 'That suggestion is gone. Refresh the report.' };
    if (!list.some(t => t.id === m.id)) list.push({ id: m.id, title: m.title, since: now });
    await putS(db, 'coach:trying', JSON.stringify(list.slice(-6)));
  } else if (b?.action === 'untry') await putS(db, 'coach:trying', JSON.stringify(list.filter(t => t.id !== String(b.id))));
  else if (b?.action === 'off') await putS(db, 'coach:off', b.off ? '1' : '0');
  else return { error: 'Unknown action.' };
  return coachBoard(env, {}, now);
}
