import { feedCat } from './shipcat.js';
// Stream stats log (dashboard, Streams tab): numbers from Twitch's stream summary, typed or pasted in after a stream.
// Private: only the dashboard reads this.
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) && Number.isFinite(Date.parse(`${v}T12:00:00Z`));
const n = (v, max) => { if (v === '' || v == null) return null; const x = Number(String(v).replace(/,/g, '')); return Number.isFinite(x) && x >= 0 ? Math.min(max, Math.round(x * 10) / 10) : null; };
export const FIELDS = ['avg', 'peak', 'follows', 'subs', 'chatters', 'views'];

let ready = false;
export async function statTables(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS stream_stats (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
    minutes INTEGER, avg REAL, peak INTEGER, follows INTEGER, chatters INTEGER, views INTEGER, note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL)`).run();
  await db.prepare('ALTER TABLE stream_stats ADD COLUMN subs INTEGER').run().catch(() => {});  // new subscribers (incl. gifted) that stream
  ready = true;
}
export async function statBoard(db) {
  return { stats: (await db.prepare('SELECT * FROM stream_stats ORDER BY day DESC, id DESC LIMIT 400').all()).results };
}
export async function changeStats(db, b) {
  if (b?.action === 'save') {
    if (!isDate(b.day)) return { error: 'Pick the stream date.' };
    const row = { avg: n(b.avg, 1e6), peak: n(b.peak, 1e7), follows: n(b.follows, 1e6), subs: n(b.subs, 1e6), chatters: n(b.chatters, 1e6), views: n(b.views, 1e8), minutes: n(b.minutes, 2880) };
    if (FIELDS.every(k => row[k] === null)) return { error: 'Add at least one number (like average viewers).' };
    const id = Math.round(Number(b.id)) || 0;
    const vals = [b.day, text(b.title, 80), row.minutes, row.avg, row.peak, row.follows, row.subs, row.chatters, row.views, text(b.note, 300)];
    // New records: beats every other logged stream (needs at least one other stream to compare with). Subs also
    // celebrate the very first one. On an edit, only a number that went up counts, so fixing a typo doesn't celebrate.
    const others = await db.prepare('SELECT COUNT(*) AS c, MAX(peak) AS peak, MAX(avg) AS avg, MAX(follows) AS follows, MAX(subs) AS subs, SUM(subs) AS allsubs FROM stream_stats WHERE id != ?').bind(id).first();
    const before = id ? await db.prepare('SELECT peak, avg, follows, subs FROM stream_stats WHERE id = ?').bind(id).first() : null;
    if (id && !before) return { error: 'That stream isn\u2019t in the log anymore.' };
    const grew = k => row[k] != null && (!before || row[k] > (before[k] ?? -1));
    const records = [];
    if (grew('subs') && row.subs > 0 && !(others?.allsubs > 0) && !(before?.subs > 0)) records.push({ kind: 'firstsub', value: row.subs, before: 0 });
    else if (others?.c && grew('subs') && row.subs > (others.subs ?? 0) && row.subs > 0) records.push({ kind: 'subs', value: row.subs, before: others.subs ?? 0 });
    if (others?.c) for (const k of ['peak', 'avg', 'follows']) if (grew(k) && row[k] > (others[k] ?? -1)) records.push({ kind: k, value: row[k], before: others[k] ?? 0 });
    if (id) await db.prepare('UPDATE stream_stats SET day = ?, title = ?, minutes = ?, avg = ?, peak = ?, follows = ?, subs = ?, chatters = ?, views = ?, note = ? WHERE id = ?').bind(...vals, id).run();
    else {
      if (((await db.prepare('SELECT COUNT(*) AS c FROM stream_stats').first())?.c || 0) >= 2000) return { error: 'The log is full (2,000 streams). Delete some old ones.' };
      await db.prepare('INSERT INTO stream_stats (day, title, minutes, avg, peak, follows, subs, chatters, views, note, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(...vals, Date.now()).run();
      await feedCat(db, 'stream', Date.now());  // each logged stream feeds the ship's cat
    }
    return { ok: true, records };
  }
  if (b?.action === 'delete') { await db.prepare('DELETE FROM stream_stats WHERE id = ?').bind(Math.round(Number(b.id)) || 0).run(); return { ok: true }; }
  return { error: 'Unknown action.' };
}

// Best time to stream: average viewers by weekday and by start time. Start times come from the stream calendar
// (the scheduled stream on that day), so this only counts logged streams that were on the schedule.
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function bestTimes(rows, sched = []) {
  const et = ms => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', hourCycle: 'h23' }).formatToParts(ms).map(p => [p.type, p.value]));
  const startOn = new Map();
  for (const st of sched) { const p = et(st.start), d = `${p.year}-${p.month}-${p.day}`; if (!startOn.has(d)) startOn.set(d, Number(p.hour)); }
  const byDay = new Map(), byHour = new Map();
  const add = (m, k, v) => { const x = m.get(k) || { n: 0, sum: 0 }; x.n++; x.sum += v; m.set(k, x); };
  for (const r of rows) {
    if (r.avg == null) continue;
    add(byDay, new Date(`${r.day}T12:00:00Z`).getUTCDay(), r.avg);
    const h = startOn.get(r.day); if (h != null) add(byHour, h, r.avg);
  }
  const hourName = h => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
  const out = (m, name) => [...m].map(([k, x]) => ({ key: k, label: name(k), n: x.n, avg: Math.round(x.sum / x.n * 10) / 10 })).sort((a, b) => b.avg - a.avg);
  const days = out(byDay, k => DAYS[k]), hours = out(byHour, hourName);
  const pick = list => list.find(x => x.n >= 2) || null;
  const bestDay = pick(days), worst = [...days].reverse().find(x => x.n >= 2 && x !== bestDay) || null;
  // "Fridays average 2x your Tuesdays": only when both days have 2+ streams and the gap is real (25%+)
  const versus = bestDay && worst && worst.avg > 0 && bestDay.avg >= worst.avg * 1.25 ? { label: worst.label, avg: worst.avg, times: Math.round(bestDay.avg / worst.avg * 10) / 10 } : null;
  return { days, hours, bestDay, bestHour: pick(hours), versus, counted: rows.filter(r => r.avg != null).length };
}
