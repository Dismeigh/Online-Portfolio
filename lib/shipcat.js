// The ship's cat and its diary. The cat keeps one diary page a day, starting December 1, 2026 (day 1).
// Each page is made up from the date (a seeded shuffle of lines), so everyone sees the same page and a day's page
// never changes, plus real stream days: a stream logged in the dashboard, or the day the site saw Dismeigh go live.
// Nothing about visitors is used or stored.
export const DIARY_START = '2026-12-01';
const DAY = 86400000;
const dayOf = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const dayNum = d => Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${DIARY_START}T12:00:00Z`)) / DAY) + 1;
const shift = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// Seeded random numbers: the same date always gives the same page
function rng(seed) {
  let h = 2166136261; for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const MORNING = [
  'Woke up on the captain’s headset again. It’s warm. That’s the whole reason.',
  'Spent the morning guarding the warm spot on top of the PC.',
  'Patrolled the cargo hold. All boxes accounted for. Sat in three of them.',
  'Watched the stars go by from the cockpit window for an hour.',
  'Knocked a pen off the desk. Then another. Science needs repeat tests.',
  'Found a sunbeam on the bridge and refused to leave it.',
  'Woke up at 4 AM and ran laps of the deck for no reason at all.',
  'Inspected the engine room. Too loud. Left in protest.',
  'Walked across the keyboard during an important email. Typed “gggggggg.” Very proud.',
  'Supervised the coffee machine. It made the scary noise again.',
  'Stared at an empty corner for twenty minutes. Something was there. Probably.',
  'Slept in the laundry pile. It was the clean pile. It isn’t anymore.',
  'Took the captain’s chair the second it was empty.',
  'Chased the red dot all over the galley. Didn’t catch it. One day.',
  'Sat in the exact middle of the hallway so everyone had to step over me.',
  'Did my morning stretches on the captain’s face. They were awake after that.',
  'Climbed to the top of the bookshelf to remind everyone who’s in charge.',
  'Ate breakfast, then told everyone I hadn’t eaten breakfast.',
  'Spent the morning tucked in a hoodie someone left on the couch.',
  'Watched the fish screensaver very closely. Still no fish.',
];
const MIDDAY = [
  'The captain played a horror game and jumped. I didn’t jump. I was already under the couch.',
  'Someone left a box out. It is my box now.',
  'Heard the arcade machine beeping. Pretended not to care. Cared a lot.',
  'Tried to drink from the captain’s cup. Got caught. Worth it.',
  'Batted the mic cable until it was declared off-limits.',
  'Watched a bird through the porthole. We’re in space. I have questions.',
  'The car started up in the garage and I left the room at top speed.',
  'Napped next to the speaker during Xssy’s music. Great for naps, actually.',
  'Got stuck behind the monitor. Got unstuck. We will not be discussing it.',
  'Found a bottle cap. Hockey season has begun.',
  'Sat on the notes for the next stream. They are my notes now.',
  'Watched the captain fix a website late at night. Helped by sitting on the mouse.',
  'Found the crew’s snack stash. Didn’t get into it. Yet.',
  'Heard the doorbell. Defended the whole ship from the delivery driver.',
  'Sniffed every new thing in the cargo hold. One smelled like adventure. One smelled like a shoe.',
  'Practiced my meow by the voice booth. The captain says I have range.',
  'Knocked a controller under the couch. Someone lost a match. Unrelated.',
  'Sat in the window for the whole afternoon, judging the asteroids.',
  'Tried to help with the Discord server. Pressed a key. A role named “aaaa” appeared.',
  'Followed the captain from room to room. They didn’t go anywhere interesting.',
  'Found a crumpled receipt and played soccer with it for an hour.',
  'Got brushed. Pretended to hate it. Didn’t hate it.',
  'Sat inside a paper bag and waited for someone to notice. Nobody noticed. Stayed anyway.',
  'Watched a cooking show over the captain’s shoulder. Mostly for the fish parts.',
];
const NIGHT = [
  'Napped for six hours. Excellent day.',
  'Ended the night curled up on the warm router.',
  'Went to bed in the captain’s spot. They can sleep somewhere else.',
  'Rated today: four fish out of five.',
  'Purred at nobody in particular. Good night.',
  'Fell asleep in the middle of a stretch.',
  'Kneaded a blanket for twenty minutes before lying down.',
  'Watched the stars until my eyes closed. Tomorrow: more boxes.',
  'Zoomed down the hallway at midnight so the crew would know I’m still here.',
  'Napped in the sink. It fit perfectly.',
  'Dreamed about fish. Big ones.',
  'Did one last lap of the ship, then called it a night.',
  'Sat on the warm laptop until it went to sleep. Then I did too.',
  'Fell asleep in a sunbeam that was no longer there.',
];
// Stream days: the cat was there
const STREAM = [
  'The captain went live tonight. I kept them company from the warm spot behind the monitor.',
  'Stream night. Chat was loud, so I supervised from the top of the PC.',
  'The captain was live for a while. I walked across the desk so chat could see me. Twice.',
  'Napped through the whole stream. Somebody has to stay calm around here.',
  'Stream night. I sat just out of frame, where all the best cats sit.',
  'The captain streamed and yelled at a game. I yelled back. We won.',
  'Stream night. I guarded the snacks while the captain talked to chat.',
  'The captain went live and the room got bright and noisy. I watched from under the desk like a professional.',
];
// Stream recaps: when the site knows what was played (from Twitch when Dismeigh went live), Pluto writes about it.
// # = the game. Titles are Dismeigh's own stream titles, quoted as-is (cleaned, short).
const RECAP_GAME = [
  'The captain played # tonight. I watched from the warm spot and judged every move.',
  'It was # night on the ship. I don’t understand #. I understand naps.',
  'The captain played #. Chat kept yelling advice. I kept my advice to myself.',
  'Tonight’s game: #. I tried to help by sitting on the keyboard. I was removed.',
  'The captain played # for chat. I played “sit on the warm router” for myself.',
  'The captain spent the stream on #. I spent it on the windowsill. We both had a good time.',
];
const RECAP_CHAT = [
  'No game tonight. The captain just talked to chat for a while. I was the main topic, I assume.',
  'The captain hung out and chatted with the crew. I listened in from the top of the PC.',
];
const RECAP_TITLE = ['The stream was called “#”. I didn’t pick the name, but I approve.', 'Tonight’s stream: “#”. My review: more cat next time.'];
const cleanTitle = t => String(t || '').replace(/https?:\/\/\S+/gi, '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70).replace(/[\s,;:–—-]+$/, '');
const cleanGame = g => String(g || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50);
function recapBit(day, st) {
  const games = (st.games || []).map(cleanGame).filter(Boolean), title = cleanTitle(st.title), r = rng(`ship-cat:recap:${day}`);
  if (!games.length && !title) return '';
  const real = games.filter(g => !/^just chatting$/i.test(g));
  let line = real.length ? RECAP_GAME[Math.floor(r() * RECAP_GAME.length)].replaceAll('#', real.length > 1 ? `${real.slice(0, -1).join(', ')} and ${real.at(-1)}` : real[0])
    : games.length ? RECAP_CHAT[Math.floor(r() * RECAP_CHAT.length)] : '';
  if (title && (!line || r() < 0.45)) line = `${line} ${RECAP_TITLE[Math.floor(r() * RECAP_TITLE.length)].replace('#', title)}`.trim();
  return line;
}
// Extra lines that only show up at certain times of year (mixed in with the rest)
const SEASON = [
  [(m, d) => m === 12 && d < 25, ['Knocked an ornament off the tree. It’s tradition now.', 'Found the wrapping paper. It crinkles. Life is good.', 'Sat under the tree like a present. Nobody unwrapped me.']],
  [m => m === 10, ['Saw a pumpkin. Hissed at it. It didn’t hiss back. Suspicious.', 'Practiced being a spooky black cat. I’m gray and white. It didn’t work.']],
  [m => m === 11, ['The ship smells like turkey. I am being very patient. Very.']],
  [m => m === 2, ['Someone left a box of chocolates out. I’m not allowed. I know. I’m looking anyway.']],
  [m => m >= 6 && m <= 8, ['Too hot to move. Became a puddle on the cool floor.', 'Found the one spot in front of the fan and claimed it.']],
];
// Special days get their own page
const SPECIAL = {
  [DIARY_START]: 'Found a warm spot under the console and decided this ship is mine now. Met the captain. They seem fine. Starting a diary to keep an eye on this crew.',
  '12-25': 'Christmas. Got a new toy mouse and ignored it. Played with the box it came in all day. Best Christmas ever.',
  '12-31': 'Last night of the year. Everyone stayed up late and made loud noises at midnight. I stayed under the bed. Happy New Year anyway.',
  '01-01': 'New year, same cat. Resolution: more naps.',
  '10-31': 'Halloween. Wore a tiny hat for about four seconds. Then I wore it no more.',
  '04-12': 'It’s the captain’s birthday. Gave them my best gift: sitting on their lap all day so they couldn’t get up.',
  '06-10': 'The captain’s channel has a birthday today. Kept them company on stream and only walked across the keyboard twice.',
};

// Each list is dealt like a shuffled deck: no line comes back until every line in that list has been used
function deal(list, name, k) {
  const n = list.length, cycle = Math.floor(k / n), r = rng(`ship-cat:${name}:${cycle}`), order = [...list.keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return list[order[k % n]];
}
function streamBit(day, k, st) {
  const r = rng(`ship-cat:stream:${day}`), line = recapBit(day, st) || deal(STREAM, 'stream', st.nth ?? k);
  const extra = st.subs > 0 ? (st.subs === 1 ? 'Someone subscribed and the captain did a little happy dance. I pretended not to see.' : `${st.subs} people subscribed. The captain was very loud about it. I moved rooms.`)
    : st.follows > 0 ? (st.follows === 1 ? 'A new crew member came aboard. I’ll inspect them later.' : `${st.follows} new crew members came aboard. I’ll need to sniff all of them.`)
    : st.minutes >= 180 ? 'It went on for hours. I took three naps.' : '';
  return extra && r() < 0.85 ? `${line} ${extra}` : line;
}
// The cat came aboard on Dec 1, 2026: every Dec 1 after that is its birthday
export const yearsAboard = day => Number(day.slice(0, 4)) - Number(DIARY_START.slice(0, 4));
export const isCatBirthday = day => day.slice(5) === DIARY_START.slice(5) && yearsAboard(day) > 0;
const BIRTHDAY = [
  'My birthday! # aboard this ship. The captain gave me a party hat. I wore it for almost a minute. Best day of the year.',
  'It’s my birthday. # on the ship now. I celebrated by sitting in every box on board, one after another.',
  'Birthday! # aboard. Got extra treats and a new box. I’m keeping both.',
];
export function diaryPage(day, st = null) {
  const special = isCatBirthday(day) ? BIRTHDAY[(yearsAboard(day) - 1) % BIRTHDAY.length].replace('#', `${yearsAboard(day)} year${yearsAboard(day) === 1 ? '' : 's'}`)
    : SPECIAL[day] || SPECIAL[day.slice(5)];
  if (special) return st ? `${special} ${streamBit(day, Math.max(0, dayNum(day) - 1), st)}` : special;
  const r = rng(`ship-cat:${day}`), [y, m, d] = day.split('-').map(Number), k = Math.max(0, dayNum(day) - 1);
  const extra = SEASON.filter(([when]) => when(m, d, y)).flatMap(([, lines]) => lines);
  // Most days have a morning, a middle and a night; some days are just two lines
  const mid = extra.length && r() < 0.4 ? extra[Math.floor(r() * extra.length)] : deal(MIDDAY, 'midday', k);
  if (st) return `${deal(MORNING, 'morning', k)} ${streamBit(day, k, st)} ${deal(NIGHT, 'night', k)}`;
  return r() < 0.2 ? `${deal(MORNING, 'morning', k)} ${deal(NIGHT, 'night', k)}` : `${deal(MORNING, 'morning', k)} ${mid} ${deal(NIGHT, 'night', k)}`;
}
// A small pixel doodle for the page (drawn on the diary page), picked from what the page talks about
const DOODLES = [
  ['cake', /birthday/i], ['tree', /christmas|ornament|tree|wrapping/i], ['pumpkin', /pumpkin|halloween/i], ['stream', /stream|live|chat|subscribed|crew members? came|played/i],
  ['box', /\bbox(es)?\b/i], ['sun', /sunbeam|sun\b/i], ['fish', /fish/i], ['bird', /bird/i], ['car', /\bcar\b|engine/i], ['cup', /\bcup\b|coffee/i],
  ['keys', /keyboard|\bpc\b|laptop|monitor|mouse|router|email|website|discord/i], ['stars', /stars|asteroid/i], ['nap', /nap|asleep|sleep|bed\b/i],
];
export const doodleFor = text => (DOODLES.find(([, re]) => re.test(text)) || [''])[0];
// Today's page plus the ones before it (newest first, back to day 1, up to `limit` pages).
// `streams`: { 'YYYY-MM-DD': { minutes, follows, subs } } for days Dismeigh streamed (see streamDays)
export function catDiary(now = Date.now(), limit = 60, streams = {}) {
  const t = dayOf(now), entries = [], days = [];
  for (let d = t, i = 0; d >= DIARY_START && i < limit; d = shift(d, -1), i++) days.push(d);
  // Stream lines are dealt in stream order (the 1st stream day gets the 1st card, and so on), so they don't repeat early
  const order = Object.keys(streams).filter(d => d >= DIARY_START).sort();
  for (const d of days) {
    const text = diaryPage(d, streams[d] ? { ...streams[d], nth: order.indexOf(d) } : null);
    entries.push({ day: d, n: dayNum(d), text, doodle: doodleFor(text), ...(streams[d] ? { stream: true } : {}), ...(isCatBirthday(d) ? { birthday: yearsAboard(d) } : {}) });
  }
  return { today: entries[0] || null, entries };
}
export function catToday(now = Date.now(), streams = {}) { return catDiary(now, 1, streams).today; }

// ---- Real stream days ----
// Days the site saw Dismeigh go live (kept as a short list in site_settings, last 400 days), merged with streams
// logged in the dashboard (Streams tab, Stream stats), which also give the length, new follows and subs.
const LIVE_KEY = 'cat:live', INFO_KEY = 'cat:streaminfo';
// What was streamed that day: the games (up to 3, in order) and the first stream title, from Twitch. Kept 400 days.
export async function noteStreamInfo(db, info, now = Date.now()) {
  try {
    const d = dayOf(now), game = cleanGame(info?.game), title = cleanTitle(info?.title);
    if (!game && !title) return;
    let all = {}; try { all = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(INFO_KEY).first())?.value || '{}') || {}; } catch {}
    const cur = all[d] || { games: [], title: '' }, before = JSON.stringify(cur);
    if (game && !cur.games.includes(game) && cur.games.length < 3) cur.games.push(game);
    if (title && !cur.title) cur.title = title;
    if (JSON.stringify(cur) === before) return;
    all[d] = cur; const cut = dayOf(now - 400 * DAY);
    for (const k of Object.keys(all)) if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || k < cut) delete all[k];
    await db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(INFO_KEY, JSON.stringify(all)).run();
  } catch {}
}
export async function markLiveDay(db, now = Date.now(), info = null) {
  if (info) await noteStreamInfo(db, info, now);
  try {
    const d = dayOf(now);
    let list = []; try { list = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(LIVE_KEY).first())?.value || '[]'); } catch {}
    if (!Array.isArray(list)) list = [];
    if (list.includes(d)) return;
    list = [...list, d].filter(x => x >= dayOf(now - 400 * DAY)).slice(-400);
    await db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(LIVE_KEY, JSON.stringify(list)).run();
  } catch {}
}
export async function streamDays(db) {
  const out = {};
  if (!db) return out;
  try {
    const list = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(LIVE_KEY).first())?.value || '[]');
    if (Array.isArray(list)) for (const d of list) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d >= DIARY_START) out[d] = { minutes: 0, follows: 0, subs: 0 };
  } catch {}
  try {
    const rows = (await db.prepare('SELECT day, SUM(COALESCE(minutes, 0)) AS minutes, SUM(COALESCE(follows, 0)) AS follows, SUM(COALESCE(subs, 0)) AS subs FROM stream_stats WHERE day >= ? GROUP BY day').bind(DIARY_START).all()).results || [];
    for (const r of rows) if (/^\d{4}-\d{2}-\d{2}$/.test(r.day)) out[r.day] = { minutes: r.minutes || 0, follows: r.follows || 0, subs: r.subs || 0 };
  } catch {}
  try {  // real follower and sub counts from live Twitch events (lib/twitchevents.js), when they're higher than what was logged
    const counts = JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'twitch:counts'").first())?.value || '{}') || {};
    for (const [d, c] of Object.entries(counts)) if (out[d] && c) out[d] = { ...out[d], follows: Math.max(out[d].follows || 0, c.follows || 0), subs: Math.max(out[d].subs || 0, c.subs || 0) };
  } catch {}
  try {  // games and titles (Twitch, when the site saw the stream), falling back to the title logged in Stream stats
    const info = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(INFO_KEY).first())?.value || '{}') || {};
    const logged = (await db.prepare("SELECT day, MIN(title) AS title FROM stream_stats WHERE day >= ? AND title <> '' GROUP BY day").bind(DIARY_START).all()).results || [];
    for (const r of logged) if (out[r.day] && !info[r.day]?.title) info[r.day] = { ...(info[r.day] || { games: [] }), title: r.title };
    for (const [d, v] of Object.entries(info)) if (out[d] && v) out[d] = { ...out[d], games: Array.isArray(v.games) ? v.games.slice(0, 3) : [], title: v.title || '' };
  } catch {}
  return out;
}
