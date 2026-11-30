// Weekly content goals (dashboard only): targets for streams, Shorts, notice board posts and Ask answers, with progress
// filled in from what the site already knows. Weeks run Monday to Sunday, Eastern. Each finished week is recorded
// once (hit or missed) for the streak. Nothing about visitors is involved.
import { ownSchedule } from './streams.js';
import { fetchFeed } from '../functions/api/youtube.js';
import { readContent } from './content.js';
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
export const GOAL_KINDS = { streams: 'Streams', shorts: 'Shorts on YouTube', posts: 'Notice board posts', answers: 'Ask answers' };
export const cleanGoals = b => Object.fromEntries(Object.keys(GOAL_KINDS).map(k => [k, Math.min(30, Math.max(0, Math.round(Number(b?.[k]) || 0)))]));
// Monday 00:00 Eastern for the week containing `t`, as ms
export function weekStart(t = Date.now()) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', timeZoneName: 'shortOffset' });
  const p = Object.fromEntries(f.formatToParts(t).map(x => [x.type, x.value]));
  const back = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday);
  const off = (p.timeZoneName.match(/GMT([+-]\d+)/) || [, '-5'])[1];
  const mid = Date.parse(`${p.year}-${p.month}-${p.day}T00:00:00${off.startsWith('-') ? '-' : '+'}${String(Math.abs(off)).padStart(2, '0')}:00`);
  return mid - back * 86400000;
}
const wkey = t => new Date(weekStart(t) + 12 * 3600000).toISOString().slice(0, 10);
async function counts(env, origin, from, to) {
  const db = env.ARCADE, out = { streams: 0, shorts: 0, posts: 0, answers: 0 };
  try {
    // Streams on the schedule this week that have finished (or are live now). Last week: ask for that week's schedule.
    const s = await ownSchedule(env, { now: Math.min(Date.now(), to - 1) });
    out.streams = (s.week?.events || []).filter(e => !e.allDay && (e.done || e.live) && Date.parse(e.start) >= from && Date.parse(e.start) < to).length;
  } catch {}
  try { out.shorts = (await fetchFeed(15)).filter(v => v.short && Date.parse(v.published) >= from && Date.parse(v.published) < to).length; } catch {}
  try { const { updates } = await readContent(env, 'updates', origin); out.posts = (updates || []).filter(u => { const t = Date.parse(`${u.date}T12:00:00Z`); return t >= from && t < to; }).length; } catch {}
  try { out.answers = (await db.prepare('SELECT COUNT(*) AS n FROM questions WHERE answered_at >= ? AND answered_at < ?').bind(from, to).first())?.n || 0; } catch {}
  return out;
}
const hit = (goals, c) => Object.entries(goals).every(([k, n]) => !n || c[k] >= n);
export async function goalBoard(env, origin, now = Date.now()) {
  const db = env.ARCADE;
  let goals = {}; try { goals = cleanGoals(JSON.parse(await getS(db, 'goals:weekly') || '{}')); } catch { goals = cleanGoals({}); }
  const set = Object.values(goals).some(Boolean);
  const from = weekStart(now), to = from + 7 * 86400000;
  const progress = set ? await counts(env, origin, from, to) : null;
  let history = {}; try { history = JSON.parse(await getS(db, 'goals:history') || '{}') || {}; } catch {}
  // Record last week once (only if goals were set then)
  const lastKey = wkey(from - 86400000);
  if (set && !(lastKey in history) && history._since && history._since <= from - 7 * 86400000 + 1) {
    history[lastKey] = hit(goals, await counts(env, origin, from - 7 * 86400000, from)) ? 1 : 0;
  }
  if (set && !history._since) history._since = from;  // goals started this week: no past weeks to judge
  const keys = Object.keys(history).filter(k => k !== '_since').sort().slice(-60);
  history = Object.fromEntries([['_since', history._since], ...keys.map(k => [k, history[k]])]);
  await putS(db, 'goals:history', JSON.stringify(history));
  let streak = 0; for (const k of [...keys].reverse()) { if (history[k]) streak++; else break; }
  const best = keys.reduce((m, k, i, a) => { let r = 0; for (let j = i; j < a.length && history[a[j]]; j++) r++; return Math.max(m, r); }, 0);
  return { goals, set, progress, done: set ? hit(goals, progress) : false, streak, best, weeks: keys.length, weekOf: new Date(from + 12 * 3600000).toISOString().slice(0, 10), kinds: GOAL_KINDS };
}
export async function saveGoals(db, b) { await putS(db, 'goals:weekly', JSON.stringify(cleanGoals(b))); }
