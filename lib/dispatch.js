// The Dismeigh Dispatch: a monthly newspaper page (/dispatch/) written from the site's own records for that month (Eastern
// time): streams, games and new crew (as Pluto's diary shows them), Your Choice results, ghost hunts (a small box), the death count,
// the Clip of the Month winner (never its vote counts, which are private) and What's new posts. Dismeigh can add an
// editor's note per issue (dispatch:notes). The current month shows as an "early edition" until it ends.
import { streamDays, DIARY_START } from './shipcat.js';
import { ghostTables } from './ghosts.js';
import { totTables } from './thisorthat.js';
import { getDeaths } from './deaths.js';
import { winners } from './clipvote.js';
import { ownSchedule } from './streams.js';
import { lettersFor } from './letters.js';
import { readContent } from './content.js';
import { photoFor, dispatchPhotos } from './dispatchphoto.js';
const ET = 'America/New_York';
const FIRST = DIARY_START.slice(0, 7);  // the first issue
const json = (v, d) => { try { return JSON.parse(v) ?? d; } catch { return d; } };
const get = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const put = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const monthOf = t => new Intl.DateTimeFormat('en-CA', { timeZone: ET }).format(t).slice(0, 7);
const nextMonth = m => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
const etMidnight = d => { const g = Date.parse(`${d}T00:00:00Z`); const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: ET, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(g)).map(x => [x.type, x.value])); return g - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - g); };
const monthName = m => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const issueNo = m => { const [a, b] = FIRST.split('-').map(Number), [y, mo] = m.split('-').map(Number); return (y - a) * 12 + (mo - b) + 1; };
const pick = (list, seed) => { let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0; return list[h % list.length]; };

export function months(now = Date.now()) {
  const out = []; for (let m = FIRST, cur = monthOf(now); m <= cur; m = nextMonth(m)) out.push(m);
  return out.reverse();
}
export async function notes(db) { const v = json(await get(db, 'dispatch:notes'), {}); return v && typeof v === 'object' ? v : {}; }
export async function setNote(db, month, note, now = Date.now()) {
  if (!months(now).includes(month)) return { error: 'Pick one of the issues.' };
  const all = await notes(db), t = String(note ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, 600);
  if (t) all[month] = t; else delete all[month];
  await put(db, 'dispatch:notes', JSON.stringify(all)); return { ok: true };
}

const HOROSCOPE = [
  'The stars say: a warm laptop will be left unattended. Seize it.',
  'Mercury is in the food bowl. Demand breakfast twice.',
  'A box will arrive this month. It is yours. The thing inside is not important.',
  'Beware of baths. The planets are not aligned in your favor.',
  'Your lucky spot is the exact middle of the keyboard during a stream.',
  'Romance is in the air, and it smells like tuna.',
  'A red dot will appear. You will not catch it. You will try anyway.',
  'Big changes ahead: the captain will move your favorite blanket. Stay strong.',
];
const CLASSIFIEDS = [
  'WANTED: one (1) sunbeam, south-facing, available 2 to 4 PM. Contact Pluto.',
  'FOR SALE: one spaceship, lightly used. Engine makes a noise. The cat stays. Non-negotiable.',
  'NOTICE: whoever keeps eating the captain’s snacks, Pluto has seen everything.',
  'HELP WANTED: chat backseaters. Experience required. Pay: vibes.',
  'WANTED: fuel money. Will accept compliments, exposure and cat treats.',
  'LOST: one bounty, last seen leaving at full speed. If found, do not approach.',
  'FREE: advice from chat. Value questionable.',
];

// Word search: up to 10 words from the month (games, Your Choice winners, the Crew) plus ship words, hidden in a 12 x 12
// grid. Words run left to right, top to bottom, or diagonally, and never touch each other. The same month always makes
// the same puzzle.
// Ship words: a fixed shuffle of this list is read 10 at a time, one slice per issue, so two months in a row never
// share a ship word (the whole list comes around again every 6 issues).
const SHIP_WORDS = ['PLUTO', 'CAPTAIN', 'CREW', 'SHIP', 'DISPATCH', 'HANGAR', 'ENGINE', 'BOUNTY', 'XSSY', 'STREAM', 'BRIDGE', 'COCKPIT',
  'ROCKET', 'ORBIT', 'COMET', 'GALAXY', 'NEBULA', 'ASTEROID', 'THRUSTER', 'AIRLOCK', 'CARGO', 'RADAR', 'SIGNAL', 'ANTENNA',
  'COMPASS', 'STARMAP', 'WARP', 'LAUNCH', 'LANDING', 'FUEL', 'WRENCH', 'TURBO', 'GEARBOX', 'SPACESUIT', 'HELMET', 'VISOR',
  'METEOR', 'ECLIPSE', 'SATELLITE', 'TELESCOPE', 'GRAVITY', 'ROVER', 'SHUTTLE', 'CRATER', 'STARDUST', 'JUKEBOX', 'SAXOPHONE', 'JAZZ',
  'TRUMPET', 'VINYL', 'NOODLES', 'COFFEE', 'SNACKS', 'CATNIP', 'WHISKERS', 'NAPTIME', 'LASER', 'PILOT', 'NAVIGATOR', 'MECHANIC'];
const SHIP_ORDER = (() => { let h = 7; const a = [...SHIP_WORDS]; for (let i = a.length - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; })();
export const shipWordsFor = m => { const start = ((issueNo(m) - 1) * 10) % SHIP_ORDER.length; return Array.from({ length: 10 }, (_, i) => SHIP_ORDER[(start + i) % SHIP_ORDER.length]); };
const prevMonth = m => { const [y, mo] = m.split('-').map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };
const toWord = s => {
  const parts = String(s || '').toUpperCase().normalize('NFKD').replace(/[^A-Z ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const whole = parts.join('');
  if (whole.length >= 3 && whole.length <= 11) return whole;
  return parts.filter(p => p.length >= 4 && p.length <= 11 && !['THE', 'AND', 'EDITION'].includes(p)).sort((a, b) => b.length - a.length)[0] || '';
};
export function wordSearch(seed, candidates, extra = [], size = 12) {
  let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const rnd = () => { h = (h + 0x6D2B79F5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const DIRS = [[0, 1], [1, 0], [1, 1], [-1, 1]];
  const fit = w => w.length >= 3 && w.length <= size - 1;
  const first = [...new Set(candidates.map(toWord).filter(fit))].slice(0, 6), lead = first.length;
  const words = [...new Set([...first, ...extra.map(toWord).filter(fit)])].slice(0, 16);
  // Words never touch: each new letter needs an empty ring of cells around it (no shared letters, no side-by-side
  // words), so found words don't blur into one block. A word that can't fit is left out.
  // A few layouts are tried and the one that fits the most words wins.
  let best = null;
  for (let pass = 0; pass < 8 && !(best && best.placed.length >= 10); pass++) {
    const grid = Array.from({ length: size }, () => Array(size).fill('')), owner = Array.from({ length: size }, () => Array(size).fill(-1)), placed = [];
    const clear = (r, c) => { for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (y >= 0 && y < size && x >= 0 && x < size && owner[y][x] !== -1) return false; return true; };
    // The month's own words go in before the ship words; longest first within each group
    for (const w of [...words].sort((a, b) => ((words.indexOf(a) < lead) === (words.indexOf(b) < lead) ? b.length - a.length : words.indexOf(a) < lead ? -1 : 1))) {
      if (placed.length >= 10) break;
      for (let tries = 0; tries < 400; tries++) {
        const [dr, dc] = DIRS[Math.floor(rnd() * DIRS.length)], r = Math.floor(rnd() * size), c = Math.floor(rnd() * size);
        const er = r + dr * (w.length - 1), ec = c + dc * (w.length - 1);
        if (er < 0 || er >= size || ec >= size) continue;
        if (![...w].every((_, i) => clear(r + dr * i, c + dc * i))) continue;
        [...w].forEach((ch, i) => { grid[r + dr * i][c + dc * i] = ch; owner[r + dr * i][c + dc * i] = placed.length; });
        placed.push({ w, r, c, dr, dc }); break;
      }
    }
    if (!best || placed.length > best.placed.length) best = { grid, placed };
  }
  const { grid, placed } = best;
  placed.sort((a, b) => words.indexOf(a.w) - words.indexOf(b.w));  // the list keeps its order (month words first)
  const AZ = 'ABCDEFGHIJKLMNOPRSTUWY';
  return { size, rows: grid.map(row => row.map(ch => ch || AZ[Math.floor(rnd() * AZ.length)]).join('')), words: placed };
}

// The front page headline: the month's biggest story. It stays about the ship and the crew, not any one game.
export function headlineFor(month, s, choices, early) {
  const mon = monthName(month).split(' ')[0], top = s.games[0]?.game;
  let head, deck;
  if (choices?.[0]) { const c = choices[0]; head = `${c.winner} wins Your Choice${c.pct >= 60 ? ' in a landslide' : ''}`; deck = c.pct ? `Chat handed it ${c.pct}% of the vote. The other games are said to be taking it hard.` : 'Chat has spoken.'; }
  else if (s.follows >= 5) { head = `${s.follows} new crew come aboard`; deck = `The ship logged ${s.count} stream${s.count === 1 ? '' : 's'} in ${mon}. Pluto has been told to be nice to the new crew.`; }
  else if (s.count) { head = `Captain logs ${s.count} stream${s.count === 1 ? '' : 's'} in ${mon}`; deck = top ? `${top} led the month. Pluto supervised from a safe distance.` : 'Pluto supervised from a safe distance.'; }
  else { head = early ? 'Presses warming up' : 'A quiet month on the ship'; deck = 'Pluto reports nothing to report. He was asleep.'; }
  return { head, deck };
}

// Covers for the back issues wall: each issue's number, month, headline and front-page photo, worked out together
// (one read of the stream diary, the Your Choice results and the photos for all months)
export async function issueCovers(env, now = Date.now()) {
  const db = env.ARCADE, list = months(now), cur = monthOf(now);
  const days = Object.entries(await streamDays(db).catch(() => ({})));
  let polls = [];
  try { await totTables(db); polls = (await db.prepare("SELECT options, counts, winner, ended FROM tot_polls WHERE status = 'done' AND winner != '' ORDER BY ended").all()).results; } catch {}
  let photos = {}; try { photos = await dispatchPhotos(db); } catch {}
  return list.map(m => {
    const start = etMidnight(`${m}-01`), end = etMidnight(`${nextMonth(m)}-01`), md = days.filter(([d]) => d.startsWith(m));
    const games = new Map(); for (const [, x] of md) for (const g of x.games || []) games.set(g, (games.get(g) || 0) + 1);
    const s = { count: md.length, follows: md.reduce((n, [, x]) => n + (x.follows || 0), 0), games: [...games].sort((a, b) => b[1] - a[1]).map(([game]) => ({ game })) };
    const choices = polls.filter(p => p.ended >= start && p.ended < end).map(p => { const o = json(p.options, []), c = json(p.counts, []), t = c.reduce((a, b) => a + b, 0), i = o.indexOf(p.winner); return { winner: p.winner, pct: t && i >= 0 ? Math.round(c[i] / t * 100) : null }; });
    const ph = photos[m];
    return { month: m, name: monthName(m), issue: issueNo(m), early: m === cur, headline: headlineFor(m, s, choices, m === cur).head, photo: ph ? `/api/dispatchphoto?m=${m}&v=${ph.at}` : '' };
  });
}

export async function dispatchIssue(env, month, now = Date.now(), origin = 'https://www.denizen-dismeigh.com') {
  const db = env.ARCADE, list = months(now);
  if (!list.includes(month)) month = list.find(m => m < monthOf(now)) || list[0];
  const start = etMidnight(`${month}-01`), end = etMidnight(`${nextMonth(month)}-01`), early = month === monthOf(now);
  const out = { month, name: monthName(month), issue: issueNo(month), early, months: list, note: (await notes(db))[month] || '' };

  try { out.photo = await photoFor(db, month); } catch {}
  try { out.covers = await issueCovers(env, now); } catch { out.covers = []; }
  // Streams
  const days = Object.entries(await streamDays(db)).filter(([d]) => d.startsWith(month));
  const games = new Map(); for (const [, s] of days) for (const g of s.games || []) games.set(g, (games.get(g) || 0) + 1);
  out.streams = { count: days.length, minutes: days.reduce((n, [, s]) => n + (s.minutes || 0), 0), follows: days.reduce((n, [, s]) => n + (s.follows || 0), 0), subs: days.reduce((n, [, s]) => n + (s.subs || 0), 0),
    games: [...games].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([game, n]) => ({ game, n })) };

  // Ghost desk
  try {
    await ghostTables(db);
    const rows = (await db.prepare('SELECT id, ghost, guess, chat_top FROM ghost_rounds WHERE at >= ? AND at < ?').bind(start, end).all()).results;
    if (rows.length) {
      const guessed = rows.filter(r => r.guess), right = guessed.filter(r => r.guess === r.ghost).length;
      const both = rows.filter(r => r.guess && r.chat_top), vsMe = both.filter(r => r.guess === r.ghost).length, vsChat = both.filter(r => r.chat_top === r.ghost).length;
      const seen = new Map(); for (const r of rows) seen.set(r.ghost, (seen.get(r.ghost) || 0) + 1);
      const mix = new Map(); for (const r of guessed) if (r.guess !== r.ghost) { const k = `${r.ghost}|${r.guess}`; mix.set(k, (mix.get(k) || 0) + 1); }
      const hidden = new Set(json(await get(db, 'ghost:hidden'), []));
      const ids = rows.map(r => r.id), marks = ids.map(() => '?').join(',');
      const top = (await db.prepare(`SELECT g.login, MAX(g.name) AS name, SUM(g.ghost = r.ghost) AS right, COUNT(*) AS total FROM ghost_guesses g JOIN ghost_rounds r ON r.id = g.round WHERE g.round IN (${marks}) GROUP BY g.login ORDER BY right DESC, total ASC LIMIT 10`).bind(...ids).all()).results.find(x => x.right > 0 && !hidden.has(x.login));
      const m0 = [...mix].sort((a, b) => b[1] - a[1])[0];
      out.ghosts = { hunts: rows.length, guessed: guessed.length, right, vs: both.length ? { me: vsMe, chat: vsChat } : null,
        common: [...seen].sort((a, b) => b[1] - a[1])[0][0], mixup: m0 ? { ghost: m0[0].split('|')[0], as: m0[0].split('|')[1], n: m0[1] } : null, champ: top ? { name: top.name, right: top.right, total: top.total } : null };
    }
  } catch {}

  // Your Choice
  try {
    await totTables(db);
    out.choices = (await db.prepare("SELECT prompt, options, counts, winner, stream_date FROM tot_polls WHERE status = 'done' AND winner != '' AND ended >= ? AND ended < ? ORDER BY ended").bind(start, end).all()).results.map(p => {
      const opts = json(p.options, []), c = json(p.counts, []), t = c.reduce((a, b) => a + b, 0), i = opts.indexOf(p.winner);
      return { prompt: p.prompt, winner: p.winner, pct: t && i >= 0 ? Math.round(c[i] / t * 100) : null, options: opts.length, date: p.stream_date };
    });
  } catch { out.choices = []; }

  // Casualty report: death-counter runs that ended this month (plus the current run if it started this month)
  try {
    const d = await getDeaths(db);
    const runs = [...(d.runs || []).filter(r => r.ended >= start && r.ended < end), ...(d.game && d.since >= start && d.since < end ? [{ game: d.game, count: d.count }] : [])];
    if (runs.length) { const worst = runs.reduce((a, b) => (b.count > a.count ? b : a)); out.deaths = { total: runs.reduce((n, r) => n + (r.count || 0), 0), worst: { game: worst.game, count: worst.count } }; }
  } catch {}

  // Clip of the Month winner (the clip number on the home page only; vote counts stay private)
  try { const w = (await winners(db)).find(x => x.month === month); if (w) out.clip = { n: w.clip }; } catch {}

  // Letters to the editor (approved ones only)
  out.letters = await lettersFor(db, month);

  // What's new posts from the month
  try {
    const r = await env.ASSETS.fetch(new URL('/updates.json', origin));
    if (r.ok) out.news = ((await r.json())?.updates || []).filter(u => String(u.date || '').startsWith(month)).slice(0, 4).map(u => ({ title: String(u.title || '').slice(0, 80), text: (t => (t.length > 140 ? `${t.slice(0, 137).replace(/\s+\S*$/, '').replace(/[\s.,;:!]+$/, '')}\u2026` : t))(String(u.text || '')), link: /^\/[\w\-/#?=]*$/.test(u.link || '') ? u.link : '' }));
  } catch {}

  // Coming up (only in the newest issue)
  if (month === list[0] || month === list[1]) {
    try { out.next = ((await ownSchedule(env, { now }))?.upcoming || []).slice(0, 4).map(e => ({ start: e.start, title: e.title })); } catch {}
  }

  const s = out.streams;
  const { head, deck } = headlineFor(month, s, out.choices, early);
  out.headline = head; out.deck = deck;
  // Words from the month: its games and Your Choice winners, minus any that were also last month's (so the same game
  // two months running doesn't show up twice in a row), plus one crew member, taking turns month by month
  const pm = prevMonth(month), pStart = etMidnight(`${pm}-01`);
  let lastMonth = new Set();
  try {
    for (const [d, x] of Object.entries(await streamDays(db))) if (d.startsWith(pm)) for (const g of x.games || []) lastMonth.add(toWord(g));
    await totTables(db);
    for (const p of (await db.prepare("SELECT winner FROM tot_polls WHERE status = 'done' AND winner != '' AND ended >= ? AND ended < ?").bind(pStart, start).all()).results || []) lastMonth.add(toWord(p.winner));
  } catch {}
  let crewName = [];
  try { const crew = ((await readContent(env, 'crew', origin))?.crew || []).map(c => c?.name).filter(c => toWord(c)); if (crew.length >= 2) crewName = [crew[(issueNo(month) - 1) % crew.length]]; } catch {}
  const monthWords = [...s.games.map(g => g.game), ...(out.choices || []).map(c => c.winner)].filter(w => toWord(w) && !lastMonth.has(toWord(w)));
  out.puzzle = wordSearch(`ws${month}`, [...new Set([...monthWords.slice(0, 5), ...crewName])], shipWordsFor(month));
  out.horoscope = pick(HOROSCOPE, `h${month}`); out.classified = pick(CLASSIFIEDS, `c${month}`);
  return out;
}
