// Game library (/games/): a page for every game Dismeigh has streamed, once it has at least 6 hours in total (stream
// time plus off-stream hours Dismeigh adds by hand). Everything else comes from what the site already keeps: game time
// on stream (lib/gametime.js, or logged Stream stats), Shelf verdicts, the Game backlog, the Quote Board, channel
// lore, Your Choice results, the death counter and the stream schedule.
// Dashboard settings (Content tab, Game library) live in 'games:prefs': { off: { key: { name, minutes } },
// hidden: [key], merge: { key: intoKey }, notes: { key: text }, stats: { key: [{ label, value }] } }. Backed up.
export const MAX_STATS = 8;
import { streamDays } from './shipcat.js';
import { readGameTime, minutesByDay } from './gametime.js';
import { readContent } from './content.js';
import { totTables } from './thisorthat.js';
import { getDeaths } from './deaths.js';
import { ghostTables, ghostStats } from './ghosts.js';
import { clipTables, clipGames, allClips } from './clipslots.js';
export const MIN_MINUTES = 6 * 60;
const PREFS = 'games:prefs';
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const gameKey = s => String(s || '').toLowerCase().normalize('NFKD').replace(/^the\s+/, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
export const slugOf = s => String(s || '').toLowerCase().normalize('NFKD').replace(/\./g, '').replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'game';
const json = (v, d) => { try { return JSON.parse(v); } catch { return d; } };
// Your own stat lines for a game ("Courier level: 42"), shown on its page
export const cleanStats = list => (Array.isArray(list) ? list : []).map(x => ({ label: text(x?.label, 40), value: text(x?.value, 60) })).filter(x => x.label && x.value).slice(0, MAX_STATS);

export async function getPrefs(db) {
  const p = json((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(PREFS).first().catch(() => null))?.value, null) || {};
  return { off: p.off && typeof p.off === 'object' ? p.off : {}, hidden: Array.isArray(p.hidden) ? p.hidden : [], merge: p.merge && typeof p.merge === 'object' ? p.merge : {}, notes: p.notes && typeof p.notes === 'object' ? p.notes : {}, stats: p.stats && typeof p.stats === 'object' ? p.stats : {} };
}
export const cleanPrefs = p => {
  const k = v => gameKey(v).slice(0, 60), out = { off: {}, hidden: [], merge: {}, notes: {}, stats: {} };
  for (const [key, v] of Object.entries(p?.off || {}).slice(0, 300)) { const m = Math.round(Number(v?.minutes)); if (k(key) && m > 0) out.off[k(key)] = { name: text(v?.name, 60) || key, minutes: Math.min(m, 600000) }; }
  out.hidden = [...new Set((Array.isArray(p?.hidden) ? p.hidden : []).map(k).filter(Boolean))].slice(0, 300);
  for (const [a, b] of Object.entries(p?.merge || {}).slice(0, 300)) if (k(a) && k(b) && k(a) !== k(b)) out.merge[k(a)] = k(b);
  for (const [a, t] of Object.entries(p?.notes || {}).slice(0, 300)) if (k(a) && text(t, 200)) out.notes[k(a)] = text(t, 200);
  for (const [a, list] of Object.entries(p?.stats || {}).slice(0, 300)) { const l = cleanStats(list); if (k(a) && l.length) out.stats[k(a)] = l; }
  return out;
};
const savePrefs = (db, p) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(PREFS, JSON.stringify(cleanPrefs(p))).run();

// Every game ever streamed (eligible or not), with its numbers. `full` adds the per-game details.
export async function allGames(env, { full = false, origin } = {}) {
  const db = env.ARCADE, prefs = await getPrefs(db);
  const root = key => { let k = key, n = 0; while (prefs.merge[k] && n++ < 5) k = prefs.merge[k]; return k; };
  const days = await streamDays(db).catch(() => ({})), mbd = minutesByDay(await readGameTime(db), days);
  const G = new Map();
  const at = name => { const k = root(gameKey(name)); if (!k) return null; if (!G.has(k)) G.set(k, { key: k, names: new Map(), minutes: 0, days: new Set(), nights: [] }); const g = G.get(k); g.names.set(name, (g.names.get(name) || 0) + 1); return g; };
  for (const [d, x] of Object.entries(days)) for (const name of x.games || []) { const g = at(name); g.days.add(d); }
  for (const [d, per] of Object.entries(mbd)) for (const [name, m] of Object.entries(per)) { const g = at(name); g.days.add(d); g.minutes += m; }
  for (const g of G.values()) {
    g.name = [...g.names].sort((a, b) => b[1] - a[1])[0][0];
    g.streams = g.days.size; const ds = [...g.days].sort(); g.first = ds[0] || ''; g.last = ds.at(-1) || '';
    g.nights = ds.map(d => ({ day: d, minutes: Math.round(Object.entries(mbd[d] || {}).filter(([n]) => root(gameKey(n)) === g.key).reduce((s, [, m]) => s + m, 0)) })).reverse();
    const top = g.nights.reduce((a, n) => (n.minutes > (a?.minutes || 0) ? n : a), null); g.longest = top ? { day: top.day, minutes: top.minutes } : null;
    g.minutes = Math.round(g.minutes); g.off = Math.round(prefs.off[g.key]?.minutes || 0); g.total = g.minutes + g.off;
    g.hidden = prefs.hidden.includes(g.key); g.note = prefs.notes[g.key] || ''; g.stats = prefs.stats[g.key] || [];
    g.slug = slugOf(g.name); g.eligible = g.streams > 0 && g.total >= MIN_MINUTES && !g.hidden;
  }
  // Off-stream hours for games not streamed yet (they wait until the first stream)
  const waiting = Object.entries(prefs.off).filter(([k]) => !G.has(root(k))).map(([k, v]) => ({ key: k, name: v.name, minutes: 0, off: v.minutes, total: v.minutes, streams: 0, eligible: false, hidden: prefs.hidden.includes(k), note: prefs.notes[k] || '', stats: prefs.stats[k] || [], slug: slugOf(v.name), nights: [] }));
  // Shelf verdicts and the backlog, matched by name
  let verdicts = [], backlog = [];
  try { verdicts = (await readContent(env, 'verdicts', origin))?.verdicts || []; } catch {}
  try { backlog = (await readContent(env, 'backlog', origin))?.backlog || []; } catch {}
  for (const g of G.values()) {
    const v = verdicts.find(x => root(gameKey(x.game)) === g.key); g.verdict = v ? { score: v.score, take: v.take, pluto: !!v.pluto } : null;
    const b = backlog.find(x => root(gameKey(x.game)) === g.key); g.backlog = b ? { status: b.status, note: b.note } : null;
  }
  if (full) {
    let tags = {}, clips = [];
    try { await clipTables(db); tags = await clipGames(db); clips = await allClips(db); } catch {}
    for (const g of G.values()) g.clips = clips.filter(c => tags[String(c.slot)] && root(gameKey(tags[String(c.slot)])) === g.key);
    let quotes = [], lore = [], polls = [], deaths = null;
    try { quotes = (await readContent(env, 'quotes', origin))?.quotes || []; } catch {}
    try { lore = (await readContent(env, 'lore', origin))?.entries || []; } catch {}
    try { await totTables(db); polls = (await db.prepare("SELECT options, counts, winner, ended FROM tot_polls WHERE status = 'done' AND winner != '' ORDER BY ended DESC").all()).results || []; } catch {}
    try { deaths = await getDeaths(db); } catch {}
    for (const g of G.values()) {
      g.quotes = quotes.filter(q => root(gameKey(q.game)) === g.key).slice(0, 12).map(q => ({ text: q.text, context: q.context }));
      g.lore = lore.filter(e => root(gameKey(e.game)) === g.key).slice(0, 8).map(e => ({ term: e.term, what: e.what }));
      g.choices = polls.filter(p => root(gameKey(p.winner)) === g.key).map(p => { const o = json(p.options, []), c = json(p.counts, []), t = c.reduce((a, b) => a + (Number(b) || 0), 0), i = o.indexOf(p.winner); return { ended: p.ended, pct: t && i >= 0 ? Math.round(c[i] / t * 100) : null, against: o.filter(x => x !== p.winner).slice(0, 3) }; });
      const runs = [...(deaths?.runs || []), ...(deaths?.game ? [{ game: deaths.game, count: deaths.count, since: deaths.since, live: true }] : [])].filter(r => root(gameKey(r.game)) === g.key);
      g.deaths = runs.length ? { total: runs.reduce((n, r) => n + (r.count || 0), 0), worst: Math.max(...runs.map(r => r.count || 0)), runs: runs.length } : null;
    }
  }
  return { games: [...G.values()], waiting, prefs };
}
// Rank badges across the games that have pages: most played, most voted by chat, deadliest, longest single stream
const BADGES = [
  ['most-played', 'Most played', g => g.total],
  ['chat-favorite', 'Most voted by chat', g => g.choices?.length || 0],
  ['deadliest', 'Deadliest game', g => g.deaths?.total || 0],
  ['marathon', 'Longest stream', g => g.longest?.minutes || 0],
];
function rankBadges(list) {
  for (const g of list) g.badges = [];
  if (list.length < 2) return;  // a badge means something only when there's competition
  for (const [id, label, f] of BADGES) {
    const best = list.reduce((a, g) => (f(g) > (a ? f(a) : 0) ? g : a), null);
    if (best && f(best) > 0) best.badges.push({ id, label });
  }
}
// Game-specific extras, by game: Phasmophobia gets the Ghost tracker's numbers
const EXTRAS = {
  phasmophobia: async db => {
    await ghostTables(db); const st = await ghostStats(db); if (!st.total) return null;
    const top = st.ghosts[0], champ = st.board[0];
    return { title: 'Ghost desk', link: '/ghosts/', linkText: 'The full Ghost tracker', items: [
      ['Ghost hunts', st.total], ...(st.guessed ? [['Captain called it right', `${st.accuracy}%`], ['Best calling streak', st.best]] : []),
      ...(top ? [['Most common ghost', `${top.ghost} (${top.seen})`]] : []),
      ...(st.vs.rounds ? [['Captain vs chat', `${st.vs.dismeigh} to ${st.vs.chat}`]] : []),
      ...(champ?.right ? [['Top guesser in chat', `${champ.name} (${champ.right} right)`]] : []),
    ] };
  },
};
const card = g => ({ badges: g.badges || [], slug: g.slug, name: g.name, hours: +(g.total / 60).toFixed(1), streamHours: +(g.minutes / 60).toFixed(1), offHours: +(g.off / 60).toFixed(1), streams: g.streams, first: g.first, last: g.last, verdict: g.verdict?.score || 0, status: g.backlog?.status || '', choiceWins: g.choiceWins || 0, clipCount: g.clips?.length || 0 });

// The library page: eligible games only
export async function gameLibrary(env, origin) {
  const { games } = await allGames(env, { full: true, origin });
  const list = games.filter(g => g.eligible);
  for (const g of list) g.choiceWins = g.choices?.length || 0;
  rankBadges(list);
  const slugs = new Set(); for (const g of list) { let s = g.slug, n = 2; while (slugs.has(s)) s = `${g.slug}-${n++}`; g.slug = s; slugs.add(s); }
  return { min: MIN_MINUTES / 60, games: list.sort((a, b) => b.total - a.total).map(card) };
}
// One game's page (null when there's no such page)
export async function gamePage(env, slug, origin) {
  const { games } = await allGames(env, { full: true, origin });
  const list = games.filter(g => g.eligible), slugs = new Set();
  for (const g of list.sort((a, b) => b.total - a.total)) { let s = g.slug, n = 2; while (slugs.has(s)) s = `${g.slug}-${n++}`; g.slug = s; slugs.add(s); }
  rankBadges(list);
  const g = list.find(x => x.slug === slug); if (!g) return null;
  let extras = null; try { extras = EXTRAS[g.key] ? await EXTRAS[g.key](env.ARCADE) : null; } catch {}
  return { ...card(g), clips: g.clips || [], longest: g.longest, extras, stats: g.stats, choiceWins: g.choices.length, note: g.note, verdict: g.verdict, backlog: g.backlog, nights: g.nights.slice(0, 60), quotes: g.quotes, lore: g.lore, choices: g.choices, deaths: g.deaths };
}
// Names that have a page, for linking game names around the site
export async function gameLinks(env, origin) {
  const { games } = await gameLibrary(env, origin);
  return { links: games.map(g => ({ key: gameKey(g.name), slug: g.slug, name: g.name })) };
}

// Dashboard
export async function adminGames(env, origin) {
  const { games, waiting, prefs } = await allGames(env, { origin });
  const row = g => ({ key: g.key, name: g.name, streams: g.streams, streamHours: +(g.minutes / 60).toFixed(1), offHours: +(g.off / 60).toFixed(1), hours: +(g.total / 60).toFixed(1), hidden: g.hidden, note: g.note, stats: g.stats || [], page: g.eligible, slug: g.slug, last: g.last || '' });
  return { min: MIN_MINUTES / 60, games: [...games.map(row), ...waiting.map(row)].sort((a, b) => (b.last || '').localeCompare(a.last || '') || b.hours - a.hours), merged: prefs.merge };
}
export async function changeGames(env, b) {
  const db = env.ARCADE, p = await getPrefs(db), key = gameKey(b?.key || b?.name).slice(0, 60);
  if (!key) return { error: 'Pick a game.' };
  if (b.action === 'addHours' || b.action === 'setHours') {
    const h = Number(b.hours); if (!Number.isFinite(h) || (b.action === 'addHours' && (h <= 0 || h > 200)) || (b.action === 'setHours' && (h < 0 || h > 10000))) return { error: 'Hours should be a number like 2 or 1.5.' };
    const cur = p.off[key]?.minutes || 0, minutes = Math.round(b.action === 'addHours' ? cur + h * 60 : h * 60);
    if (minutes > 0) p.off[key] = { name: text(b.name, 60) || p.off[key]?.name || key, minutes }; else delete p.off[key];
  } else if (b.action === 'hide') { if (!p.hidden.includes(key)) p.hidden.push(key); }
  else if (b.action === 'show') p.hidden = p.hidden.filter(k => k !== key);
  else if (b.action === 'stats') { const l = cleanStats(b.stats); if (l.length) p.stats[key] = l; else delete p.stats[key]; }
  else if (b.action === 'note') { const t = text(b.note, 200); if (t) p.notes[key] = t; else delete p.notes[key]; }
  else if (b.action === 'merge') { const into = gameKey(b.into).slice(0, 60); if (!into || into === key) return { error: 'Pick the game it should join.' }; if (p.merge[into] === key) delete p.merge[into]; p.merge[key] = into; }
  else if (b.action === 'unmerge') delete p.merge[key];
  else return { error: 'Unknown action.' };
  await savePrefs(db, p);
  return { ok: true };
}
