// "Just got here?" panel (home page, while live) and the weekly Discord digest (dashboard). Both only use things
// already public on the site: games and titles from Twitch, the Your Choice result, ghost tracker results, clips on the
// home page, new follows/subs as Pluto's diary shows them, and the schedule. Viewer counts stay private.
import { ghostTables, windowState } from './ghosts.js';
import { totTables } from './thisorthat.js';
import { streamDays } from './shipcat.js';
import { ownSchedule } from './streams.js';
const ET = 'America/New_York';
const dayOf = t => new Intl.DateTimeFormat('en-CA', { timeZone: ET }).format(t);
const json = (v, d) => { try { return JSON.parse(v) ?? d; } catch { return d; } };

async function ghostsBetween(db, from, to) {
  await ghostTables(db);
  const rows = (await db.prepare('SELECT id, at, ghost, guess, chat_top FROM ghost_rounds WHERE at >= ? AND at < ? ORDER BY at').bind(from, to).all()).results;
  if (!rows.length) return null;
  const guessed = rows.filter(r => r.guess), chat = rows.filter(r => r.chat_top);
  return { hunts: rows.length, guessed: guessed.length, right: guessed.filter(r => r.guess === r.ghost).length, chat: chat.length, chatRight: chat.filter(r => r.chat_top === r.ghost).length, last: rows.at(-1).ghost, ids: rows.map(r => r.id) };
}

// While live: tonight so far
export async function catchup(env, now = Date.now()) {
  const db = env.ARCADE, today = dayOf(now);
  const info = json((await db.prepare("SELECT value FROM site_settings WHERE key = 'cat:streaminfo'").first())?.value, {})[today] || {};
  const out = { games: Array.isArray(info.games) ? info.games.slice(0, 3) : [], choice: null, ghosts: null, guessing: false };
  try { await totTables(db); const c = await db.prepare("SELECT winner FROM tot_polls WHERE status = 'done' AND winner != '' AND stream_date = ? ORDER BY ended DESC LIMIT 1").bind(today).first(); if (c) out.choice = c.winner; } catch {}
  try {
    // Hunts since the start of today's stream (or the last 12 hours)
    const g = await ghostsBetween(db, now - 12 * 3600000, now);
    if (g) { delete g.ids; out.ghosts = g; }
    const w = await windowState(db, now); out.guessing = w.state === 'open';
  } catch {}
  return out;
}

// The past week, as a ready-to-paste Discord post (Discord allows 2,000 characters per message)
export async function digest(env, now = Date.now()) {
  const db = env.ARCADE, weekAgo = now - 7 * 86400000, from = dayOf(weekAgo), today = dayOf(now);
  const days = await streamDays(db);
  const streamed = Object.entries(days).filter(([d]) => d > from && d <= today).sort(([a], [b]) => a.localeCompare(b));
  const dayName = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const games = [...new Set(streamed.flatMap(([, s]) => s.games || []))];
  const follows = streamed.reduce((n, [, s]) => n + (s.follows || 0), 0), subs = streamed.reduce((n, [, s]) => n + (s.subs || 0), 0);
  let choices = [];
  try { await totTables(db); choices = (await db.prepare("SELECT winner, stream_date FROM tot_polls WHERE status = 'done' AND winner != '' AND ended >= ? ORDER BY ended").bind(weekAgo).all()).results; } catch {}
  let ghosts = null, top = null;
  try {
    ghosts = await ghostsBetween(db, weekAgo, now);
    if (ghosts) {
      const marks = ghosts.ids.map(() => '?').join(',');
      const hidden = new Set(json((await db.prepare("SELECT value FROM site_settings WHERE key = 'ghost:hidden'").first())?.value, []));
      const t = (await db.prepare(`SELECT g.login, MAX(g.name) AS name, SUM(g.ghost = r.ghost) AS right FROM ghost_guesses g JOIN ghost_rounds r ON r.id = g.round WHERE g.round IN (${marks}) GROUP BY g.login ORDER BY right DESC LIMIT 5`).bind(...ghosts.ids).all()).results;
      top = t.find(x => x.right > 0 && !hidden.has(x.login)) || null;
    }
  } catch {}
  let clip = null;
  try { clip = await db.prepare('SELECT slot, label FROM clip_slots WHERE at >= ? ORDER BY at DESC LIMIT 1').bind(weekAgo).first(); } catch {}
  let next = [];
  try { next = ((await ownSchedule(env, { now }))?.upcoming || []).filter(e => Date.parse(e.start) < now + 7 * 86400000).slice(0, 7); } catch {}
  let vote = null;
  try { vote = await db.prepare("SELECT id, prompt FROM tot_polls WHERE status = 'set' AND started <= ? AND closes > ? ORDER BY closes LIMIT 1").bind(now, now).first(); } catch {}

  const site = 'https://denizen-dismeigh.com';
  const when = t => new Date(t).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: ET }).replace(':00', '');
  const L = ['**🚀 This week on the ship**', ''];
  if (streamed.length) {
    L.push(`**Streams:** ${streamed.length} · ${streamed.map(([d, s]) => `${dayName(d)}${(s.games || []).length ? ` (${s.games.join(', ')})` : ''}`).join(' · ')}`);
    if (follows || subs) L.push(`**New crew:** ${[follows ? `+${follows} follow${follows === 1 ? '' : 's'}` : '', subs ? `${subs} new sub${subs === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}. Welcome aboard!`);
  } else L.push('No streams this week. Back soon!');
  for (const c of choices) L.push(`**Your Choice:** chat picked **${c.winner}**${c.stream_date ? ` for ${dayName(c.stream_date)}` : ''}`);
  if (ghosts) L.push(`**Ghost tracker:** ${ghosts.hunts} hunt${ghosts.hunts === 1 ? '' : 's'}${ghosts.guessed ? `, Dismeigh called ${ghosts.right} of ${ghosts.guessed}` : ''}${ghosts.chat ? `, chat called ${ghosts.chatRight} of ${ghosts.chat}` : ''}${top ? `. Top guesser: **${top.name}** (${top.right} right)` : ''}. ${site}/ghosts/`);
  if (clip) L.push(`**New clip:** ${clip.label || 'fresh from stream'} ${site}/#clip-${clip.slot}`);
  if (vote) L.push(`**Vote now:** ${vote.prompt} ${site}/vote/?q=${vote.id}`);
  L.push('', '**📅 Coming up**');
  L.push(...(next.length ? next.map(e => `• ${when(e.start)} ET: ${e.title}`) : ['Schedule coming soon.']));
  L.push('', `Full schedule: ${site}/#schedule`);
  let text = L.join('\n');
  if (text.length > 1990) text = `${text.slice(0, 1985)}…`;
  return { text, week: { from, to: today }, streams: streamed.length, games };
}

// One stream, as a ready-to-paste Discord post ("Tonight on the ship"): how long each game was played, new crew, the
// Your Choice result, ghost hunts, deaths, Game library links and the next stream. Same public-only rule as the digest.
const etStart = d => {  // midnight Eastern time at the start of day d (handles daylight saving)
  const guess = Date.parse(`${d}T05:00:00Z`), hh = Number(new Intl.DateTimeFormat('en-US', { timeZone: ET, hour: 'numeric', hourCycle: 'h23' }).format(guess));
  return guess - hh * 3600000;
};
// One night's facts (public ones only), for the recap post and Pluto's comic strip
export async function nightFacts(env, day, now = Date.now(), cache = null) {
  const db = env.ARCADE, today = dayOf(now);
  const { readGameTime, minutesByDay } = await import('./gametime.js');
  if (cache && !cache.days) { cache.days = await streamDays(db); cache.mbd = minutesByDay(await readGameTime(db), cache.days); }
  const days = cache?.days || await streamDays(db);
  const mbd = cache?.mbd || minutesByDay(await readGameTime(db), days);  // days the site timed count as stream days too
  const streamed = [...new Set([...Object.keys(days), ...Object.keys(mbd)])].filter(d => d <= today).sort().reverse();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(day || '')) && streamed.includes(day) ? day : streamed[0];
  if (!d) return { day: null, streamed };
  const s = days[d] || {}, from = etStart(d) + 5 * 3600000, to = from + 86400000;  // 5 AM to 5 AM, so late streams stay in one night
  const per = mbd[d] || {};
  const games = Object.keys(per).length ? Object.entries(per).sort((a, b) => b[1] - a[1]) : (s.games || []).map(g => [g, 0]);
  let choice = null; try { await totTables(db); choice = await db.prepare("SELECT winner FROM tot_polls WHERE status = 'done' AND winner != '' AND stream_date = ? ORDER BY ended DESC LIMIT 1").bind(d).first(); } catch {}
  let ghosts = null; try { ghosts = await ghostsBetween(db, from, to); if (ghosts) delete ghosts.ids; } catch {}
  let deaths = 0;
  try {
    const x = json((await db.prepare("SELECT value FROM site_settings WHERE key = 'deaths'").first())?.value, {}) || {};
    for (const r of x.runs || []) if (r.ended >= from && r.ended < to) deaths += r.count || 0;
    if (x.game && x.updated >= from && x.updated < to) deaths += x.count || 0;
  } catch {}
  return { day: d, streamed, nightNo: [...streamed].reverse().indexOf(d) + 1, games: games.map(([g, m]) => ({ game: g, minutes: Math.round(m) })), title: s.title || '', follows: s.follows || 0, subs: s.subs || 0, choice: choice?.winner || '', ghosts, deaths };
}

export async function recap(env, day, now = Date.now(), origin = 'https://www.denizen-dismeigh.com') {
  const db = env.ARCADE, today = dayOf(now), F = await nightFacts(env, day, now);
  const list = F.streamed.slice(0, 14), d = F.day;
  if (!d) return { text: '', day: null, days: list };
  const s = { title: F.title, follows: F.follows, subs: F.subs }, games = F.games.map(g => [g.game, g.minutes]);
  const hm = m => { m = Math.round(m); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };
  const choice = F.choice ? { winner: F.choice } : null, ghosts = F.ghosts, deaths = F.deaths;
  let links = []; try { const { gameLinks } = await import('./games.js'); links = (await gameLinks(env, origin)).links; } catch {}
  let next = null; try { next = ((await ownSchedule(env, { now }))?.upcoming || []).find(e => Date.parse(e.start) > now) || null; } catch {}
  const site = 'https://denizen-dismeigh.com', key = g => String(g || '').toLowerCase().normalize('NFKD').replace(/^the\s+/, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
  const when = t => new Date(t).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET }).replace(':00', '');
  const dayName = new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const L = [`**🌙 ${d === today ? 'Tonight' : d === dayOf(now - 86400000) ? 'Last night' : dayName} on the ship**${d === today || d === dayOf(now - 86400000) ? ` (${dayName})` : ''}`, ''];
  if (games.length) L.push(`🎮 ${games.map(([g, m]) => (m ? `${hm(m)} of **${g}**` : `**${g}**`)).join(' + ')}`);
  else if (s.title) L.push(`🎮 ${s.title}`);
  if (s.follows || s.subs) L.push(`🆕 New crew: ${[s.follows ? `+${s.follows} follow${s.follows === 1 ? '' : 's'}` : '', s.subs ? `${s.subs} new sub${s.subs === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}. Welcome aboard!`);
  if (choice) L.push(`🗳️ Chat picked **${choice.winner}** in Your Choice`);
  if (ghosts) L.push(`👻 ${ghosts.hunts} ghost hunt${ghosts.hunts === 1 ? '' : 's'}${ghosts.guessed ? `, Dismeigh called ${ghosts.right} of ${ghosts.guessed}` : ''}${ghosts.chat ? `, chat called ${ghosts.chatRight} of ${ghosts.chat}` : ''}`);
  if (deaths) L.push(`💀 Deaths: ${deaths}`);
  const pages = games.map(([g]) => links.find(l => l.key === key(g))).filter(Boolean);
  for (const p of pages.slice(0, 2)) L.push(`📚 Everything ${p.name} on the ship: ${site}/games/${p.slug}/`);
  L.push('', next ? `📅 Next stream: ${when(next.start)} ET · ${next.title}` : '📅 Next stream: schedule coming soon.', `Thanks for hanging out! ${site}`);
  let text = L.join('\n'); if (text.length > 1990) text = `${text.slice(0, 1985)}…`;
  return { text, day: d, days: list };
}
