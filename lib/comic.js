// Pluto's comic strip (Pluto's Diary page): after each stream, a 3-panel pixel comic about it, written in Pluto's voice
// from the night's public facts (lib/catchup.js nightFacts): games and how long, deaths, Your Choice, ghost hunts and
// new crew. The funniest thing that happened picks the story; the same night always gets the same strip. Dismeigh can
// reword any caption or speech bubble, or hide a strip, from the dashboard (site_settings 'comic:edits', backed up).
import { nightFacts } from './catchup.js';
const EDITS = 'comic:edits';
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const json = (v, d) => { try { return JSON.parse(v); } catch { return d; } };
const hm = m => (m >= 60 ? `${Math.round(m / 6) / 10} hours`.replace('.0 ', ' ').replace(/^1 hours/, '1 hour') : `${m} minutes`);
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
const pick = (list, seed) => list[hash(seed) % list.length];
// The console screen's colors, by game
const TINTS = [['#c98a4a', '#8a5a34'], ['#3d7a5a', '#1f4a36'], ['#4a6fa8', '#2a4572'], ['#8a4aa8', '#552a72'], ['#a84a4a', '#722a2a'], ['#3f8f8c', '#225a58']];
const tintFor = g => { const k = String(g || '').toLowerCase(); if (/fallout|vegas|mojave|desert/.test(k)) return TINTS[0]; if (/phasmo|ghost|horror|lethal/.test(k)) return TINTS[1]; if (/repo|r\.e\.p\.o/.test(k)) return TINTS[5]; return TINTS[hash(k) % TINTS.length]; };

// Story builders: each returns 3 panels, or null if the night doesn't fit it. The first that fits wins.
const STORIES = [
  // A deadly night
  (f, seed, g) => f.deaths >= 10 && [
    { scene: 'console', pose: 'sit', caption: g ? `The captain played ${g}${f.games[0]?.minutes ? ` for ${hm(f.games[0].minutes)}` : ''}.` : 'The captain was on the air tonight.' },
    { scene: 'console', pose: 'swatReady', screen: `YOU DIED ×${f.deaths}`, bubble: pick([`${f.deaths} deaths. I counted on my paws. Twice.`, `He died ${f.deaths} times. I only have nine lives and I'm still ahead.`, `${f.deaths} deaths. Chat called it "content."`], seed + 'd1') },
    { scene: 'window', pose: 'sleep', caption: pick(['I napped through most of them.', 'I stopped watching around death six.', 'I left to find a quieter room.'], seed + 'd2'), bubble: pick(['10/10 stream. Would nap again.', 'Wake me when he wins.', 'Same time tomorrow, I guess.'], seed + 'd3') },
  ],
  // Ghost hunts
  (f, seed) => f.ghosts?.hunts && [
    { scene: 'console', pose: 'sit', caption: pick(['Ghost night on the ship.', 'The captain went ghost hunting again.', 'Spooky business on the ship tonight.'], seed + 'g0') },
    { scene: 'console', pose: 'swatReady', screen: `${f.ghosts.hunts} HUNT${f.ghosts.hunts === 1 ? '' : 'S'}`, bubble: f.ghosts.guessed ? `He called ${f.ghosts.right} of ${f.ghosts.guessed}.${f.ghosts.chat ? ` Chat called ${f.ghosts.chatRight}.` : ''}` : 'Nobody guessed. Cowards.' },
    { scene: 'deck', pose: 'tail', caption: pick(['I could have told them. Cats see ghosts.', 'The ghost and I have an understanding.', 'I was the scariest thing on the ship. As usual.'], seed + 'g1') },
  ],
  // Chat picked the game
  (f, seed) => f.choice && [
    { scene: 'console', pose: 'sit', caption: `Chat voted. ${f.choice} won.` },
    { scene: 'console', pose: 'yawn', bubble: pick(['The captain had no say. I respect that.', 'Democracy is exhausting.', 'Nobody asked me. I would have picked nap time.'], seed + 'c1') },
    { scene: 'window', pose: 'sleep', caption: pick(['I abstained.', 'My vote was a nap. It won.', 'I will be filing a complaint.'], seed + 'c2') },
  ],
  // New crew
  (f, seed) => f.follows >= 1 && [
    { scene: 'deck', pose: 'sit', caption: `${f.follows} new crew member${f.follows === 1 ? '' : 's'} came aboard tonight.` },
    { scene: 'deck', pose: 'stretch', bubble: pick([`I inspected ${f.follows === 1 ? 'them' : 'every one of them'} personally.`, 'Welcome aboard. Snacks are in the galley. Mine are not.', 'I sniffed the new arrivals. Acceptable.'], seed + 'f1') },
    { scene: 'window', pose: 'sleep', caption: pick(['They passed. Barely.', 'Good crew. Loud, but good.', 'Now they have to meet me properly.'], seed + 'f2') },
  ],
  // A marathon
  (f, seed, g) => (f.games.reduce((n, x) => n + x.minutes, 0) >= 240) && [
    { scene: 'console', pose: 'sit', caption: `The captain streamed${g ? ` ${g}` : ''} for ${hm(f.games.reduce((n, x) => n + x.minutes, 0))}.` },
    { scene: 'console', pose: 'yawn', bubble: pick(['Hour four. I have seen things.', 'At some point I stopped counting and started napping.', 'Does he ever blink?'], seed + 'm1') },
    { scene: 'window', pose: 'sleep', caption: pick(['I took three naps. A personal best.', 'I went to bed. He kept going.', 'Long stream. Longer nap.'], seed + 'm2') },
  ],
  // Two games in one night
  (f, seed) => f.games.length >= 2 && [
    { scene: 'console', pose: 'sit', caption: `Tonight: ${f.games[0].game}, then ${f.games[1].game}.` },
    { scene: 'console', pose: 'swatReady', screen: 'LOADING...', bubble: pick(['He switched games. I switched naps.', 'Two games? Make up your mind.', 'I liked the first one better. I was asleep for it.'], seed + 'v1') },
    { scene: 'window', pose: 'sleep', caption: pick(['Variety is the spice of naps.', 'Both games were fine. My nap was better.', 'I rate the night two paws up.'], seed + 'v2') },
  ],
  // Any other night
  (f, seed, g) => [
    { scene: 'console', pose: 'sit', caption: g ? `The captain played ${g} tonight.` : 'The captain was on the air tonight.' },
    { scene: 'console', pose: 'tail', bubble: pick(['I supervised.', 'I watched every minute. Most of them.', 'Not bad. I have notes.'], seed + 'x1') },
    { scene: 'window', pose: 'sleep', caption: pick(['Good stream. Long nap.', 'Same time next stream.', 'Another night on the ship.'], seed + 'x2') },
  ],
];

export async function getEdits(db) { try { const v = json((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(EDITS).first())?.value, {}); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
export const cleanEdits = v => {
  const out = {};
  for (const [d, e] of Object.entries(v && typeof v === 'object' ? v : {}).slice(-400)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !e || typeof e !== 'object') continue;
    const o = {}; if (e.hidden === true) o.hidden = true;
    for (const k of ['captions', 'bubbles']) if (Array.isArray(e[k])) o[k] = [0, 1, 2].map(i => (e[k][i] == null ? null : text(e[k][i], 120)));
    if (Object.keys(o).length) out[d] = o;
  }
  return out;
};
const saveEdits = (db, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(EDITS, JSON.stringify(cleanEdits(v))).run();

// One night's strip: { day, nightNo, game, tint, panels: [{ scene, pose, caption, bubble, screen }], hidden, edited }
export async function comicFor(env, day, now = Date.now(), { withHidden = false, cache = null, edits = null } = {}) {
  const f = await nightFacts(env, day, now, cache);
  if (!f.day) return { day: null, days: [] };
  const g = f.games[0]?.game || '', seed = `pluto${f.day}`;
  const story = STORIES.findIndex(s => s(f, seed, g));
  const panels = STORIES[story](f, seed, g).map(p => ({ caption: '', bubble: '', screen: '', ...p }));
  const e = (edits || await getEdits(env.ARCADE))[f.day] || {};
  panels.forEach((p, i) => { if (e.captions?.[i] != null) p.caption = e.captions[i]; if (e.bubbles?.[i] != null) p.bubble = e.bubbles[i]; });
  if (e.hidden && !withHidden) return { day: f.day, hidden: true, days: f.streamed.slice(0, 30) };
  return { day: f.day, nightNo: f.nightNo, story, game: g, tint: tintFor(g), panels, hidden: !!e.hidden, edited: !!(e.captions || e.bubbles), days: f.streamed.slice(0, 30) };
}
export async function changeComic(env, b) {
  const d = String(b?.day || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { error: 'Pick a strip.' };
  const all = await getEdits(env.ARCADE), e = all[d] || {};
  if (b.action === 'edit') { e.captions = (Array.isArray(b.captions) ? b.captions : []).slice(0, 3); e.bubbles = (Array.isArray(b.bubbles) ? b.bubbles : []).slice(0, 3); }
  else if (b.action === 'hide') e.hidden = true;
  else if (b.action === 'show') delete e.hidden;
  else if (b.action === 'reset') { delete e.captions; delete e.bubbles; }
  else return { error: 'Unknown action.' };
  all[d] = e; await saveEdits(env.ARCADE, all); return { ok: true };
}

// Comic of the month (The Dispatch): Dismeigh's pick for that month (dispatch:comic, backed up), or else the month's
// most eventful strip (the story list above runs from most to least eventful; ties go to the later night)
const PICKS = 'dispatch:comic';
export async function comicPicks(db) { try { const v = json((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(PICKS).first())?.value, {}); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
export const cleanPicks = v => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([m, d]) => /^\d{4}-\d{2}$/.test(m) && /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && String(d).startsWith(m)).slice(-120));
export async function setComicPick(db, month, day) {
  if (!/^\d{4}-\d{2}$/.test(String(month || ''))) return { error: 'Pick an issue.' };
  const all = await comicPicks(db);
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(String(day)) && String(day).startsWith(month)) all[month] = day; else delete all[month];
  await db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(PICKS, JSON.stringify(cleanPicks(all))).run();
  return { ok: true };
}
export async function monthComics(env, month, now = Date.now()) {
  const cache = {}, edits = await getEdits(env.ARCADE), first = await comicFor(env, null, now, { cache, edits });
  if (!first.day) return { strips: [], pick: null };
  const days = (first.days || []).filter(d => d.startsWith(month));
  const strips = []; for (const d of days.slice(0, 31)) { const c = await comicFor(env, d, now, { cache, edits }); if (c.panels && !c.hidden) strips.push(c); }
  const chosen = (await comicPicks(env.ARCADE))[month];
  const pick = strips.find(c => c.day === chosen) || [...strips].sort((a, b) => a.story - b.story || b.day.localeCompare(a.day))[0] || null;
  return { strips, pick, chosen: chosen || '' };
}
