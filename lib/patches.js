// Mission patches (/patches/, "Flight jacket"): the site sews on a patch each time the channel passes a milestone,
// worked out from records it already keeps: stream nights, hours, new crew, marathons, how many games, Your Choice
// wins, ghost hunts, deaths and channel birthdays. Each patch keeps the day it was earned. Public numbers only
// (the same ones the Dispatch, recaps and Game library show); hidden games never get a patch.
import { streamDays } from './shipcat.js';
import { readGameTime, minutesByDay } from './gametime.js';
import { getPrefs, gameKey } from './games.js';

const dayOf = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const STREAM_START = '2021-06-10';

// Tracks: [threshold, name, label on the patch, line under it]. Shapes and colors are per track.
export const TRACKS = {
  streams: { shape: 'circle', color: ['#c8743a', '#3a2214'], icon: 'ship', unit: n => `${n} stream${n === 1 ? '' : 's'}`, tiers: [
    [1, 'First launch', '1', 'The first stream the site logged.'],
    [10, 'Ten jumps', '10', '10 streams logged.'],
    [25, 'Quarter century', '25', '25 streams logged.'],
    [50, 'Fifty jumps', '50', '50 streams logged.'],
    [100, 'Century run', '100', '100 streams logged.'],
    [200, 'Old hand', '200', '200 streams logged.'],
  ] },
  hours: { shape: 'shield', color: ['#3f8f8c', '#163a39'], icon: 'clock', unit: n => `${n} hours`, tiers: [
    [10, 'Ten hours in', '10H', '10 hours live.'],
    [25, 'Warmed up', '25H', '25 hours live.'],
    [50, 'Long timer', '50H', '50 hours live.'],
    [100, 'Hundred-hour hull', '100H', '100 hours live.'],
    [250, 'Deep space', '250H', '250 hours live.'],
    [500, 'Lifer', '500H', '500 hours live.'],
  ] },
  crew: { shape: 'hex', color: ['#d4a72c', '#3d2f0c'], icon: 'crew', unit: n => `${n} new crew`, tiers: [
    [10, 'Full table', '10', '10 new followers.'],
    [25, 'Crowded galley', '25', '25 new followers.'],
    [50, 'Packed deck', '50', '50 new followers.'],
    [100, 'Hundred aboard', '100', '100 new followers.'],
    [250, 'Bigger ship needed', '250', '250 new followers.'],
  ] },
  marathon: { shape: 'diamond', color: ['#a8473a', '#3a1510'], icon: 'flame', unit: n => `${n / 60} hours in one stream`, tiers: [
    [240, 'Long haul', '4H', 'A single stream of 4+ hours.'],
    [360, 'Double shift', '6H', 'A single stream of 6+ hours.'],
    [480, 'All-nighter', '8H', 'A single stream of 8+ hours.'],
  ] },
  variety: { shape: 'circle', color: ['#6b5fa8', '#221c3d'], icon: 'pad', unit: n => `${n} different games`, tiers: [
    [5, 'Wide range', '5', '5 different games streamed.'],
    [10, 'Ten worlds', '10', '10 different games streamed.'],
    [20, 'Star chart', '20', '20 different games streamed.'],
  ] },
  choice: { shape: 'shield', color: ['#4f8a3c', '#1a2f13'], icon: 'check', unit: n => `${n} Your Choice vote${n === 1 ? '' : 's'}`, tiers: [
    [1, 'Crew’s call', '1', 'Chat picked the game for the first time.'],
    [10, 'Democracy aboard', '10', '10 Your Choice votes played.'],
    [25, 'Chat steers', '25', '25 Your Choice votes played.'],
  ] },
  ghosts: { shape: 'hex', color: ['#7f9a8a', '#1f2a24'], icon: 'ghost', unit: n => `${n} ghost hunts`, tiers: [
    [10, 'Ghost chaser', '10', '10 ghost hunts logged.'],
    [50, 'Haunt regular', '50', '50 ghost hunts logged.'],
    [100, 'Spirit box', '100', '100 ghost hunts logged.'],
  ] },
  deaths: { shape: 'diamond', color: ['#8a8a8a', '#262626'], icon: 'heart', unit: n => `${n} deaths`, tiers: [
    [100, 'Rough landings', '100', '100 in-game deaths counted.'],
    [500, 'Still standing', '500', '500 in-game deaths counted.'],
  ] },
};
// Per game: hours streamed in one game (named on the patch)
export const GAME_TIERS = [[25, 'Deep dive', '25H'], [100, 'Hundred-hour club', '100H']];

// Day the running total first reaches each tier: rows = [[day, amount], ...] in day order
function crossings(rows, tiers) {
  const out = {}; let sum = 0, i = 0;
  for (const [day, n] of rows) { sum += n; while (i < tiers.length && sum >= tiers[i][0]) out[tiers[i++][0]] = day; }
  return { at: out, total: sum };
}

export async function patches(env, now = Date.now()) {
  const db = env.ARCADE, today = dayOf(now);
  const days = await streamDays(db).catch(() => ({})), mbd = minutesByDay(await readGameTime(db).catch(() => ({})), days);
  const prefs = await getPrefs(db).catch(() => ({ merge: {}, hidden: [] }));
  const root = key => { let k = key, n = 0; while (prefs.merge?.[k] && n++ < 5) k = prefs.merge[k]; return k; };
  const nights = [...new Set([...Object.keys(days), ...Object.keys(mbd)])].filter(d => d <= today).sort();
  const minutesOf = d => Math.max(days[d]?.minutes || 0, Object.values(mbd[d] || {}).reduce((a, b) => a + b, 0));

  const progress = {};  // track -> { at: {threshold: day}, total }
  progress.streams = crossings(nights.map(d => [d, 1]), TRACKS.streams.tiers);
  const hrs = crossings(nights.map(d => [d, minutesOf(d)]), TRACKS.hours.tiers.map(([t, ...r]) => [t * 60, ...r]));
  progress.hours = { at: Object.fromEntries(Object.entries(hrs.at).map(([t, d]) => [t / 60, d])), total: Math.floor(hrs.total / 60) };
  progress.crew = crossings(nights.map(d => [d, days[d]?.follows || 0]), TRACKS.crew.tiers);
  progress.marathon = { at: {}, total: 0 };
  for (const d of nights) { const m = minutesOf(d); progress.marathon.total = Math.max(progress.marathon.total, m); for (const [t] of TRACKS.marathon.tiers) if (m >= t && !progress.marathon.at[t]) progress.marathon.at[t] = d; }
  // Games: distinct games (hidden ones left out), and hours per game
  const seen = new Set(), perGame = new Map(), varietyRows = [];
  for (const d of nights) {
    const names = Object.keys(mbd[d] || {}).length ? Object.keys(mbd[d]) : days[d]?.games || [];
    let fresh = 0;
    for (const name of names) {
      const k = root(gameKey(name)); if (!k || prefs.hidden?.includes(k)) continue;
      if (!seen.has(k)) { seen.add(k); fresh++; }
      const g = perGame.get(k) || { names: new Map(), rows: [] }; g.names.set(name, (g.names.get(name) || 0) + 1);
      g.rows.push([d, mbd[d]?.[name] || 0]); perGame.set(k, g);
    }
    varietyRows.push([d, fresh]);
  }
  progress.variety = crossings(varietyRows, TRACKS.variety.tiers);
  // Your Choice votes that were played, ghost hunts and deaths, by the day they happened
  const timed = async sql => { try { return ((await db.prepare(sql).all()).results || []).map(r => [dayOf(Number(r.at)), 1]).filter(([d]) => d <= today); } catch { return []; } };
  progress.choice = crossings(await timed("SELECT ended AS at FROM tot_polls WHERE status = 'done' AND winner != '' AND ended IS NOT NULL ORDER BY ended"), TRACKS.choice.tiers);
  progress.ghosts = crossings(await timed('SELECT at FROM ghost_rounds ORDER BY at'), TRACKS.ghosts.tiers);
  let deathRows = [];
  try {
    const x = JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'deaths'").first())?.value || '{}') || {};
    deathRows = [...(x.runs || []).map(r => [Number(r.ended) || 0, r.count || 0]), ...(x.game ? [[Number(x.updated) || now, x.count || 0]] : [])]
      .filter(([t, n]) => t && n > 0).sort((a, b) => a[0] - b[0]).map(([t, n]) => [dayOf(t), n]);
  } catch {}
  progress.deaths = crossings(deathRows, TRACKS.deaths.tiers);

  const earned = [], next = [];
  for (const [track, T] of Object.entries(TRACKS)) {
    const p = progress[track];
    for (const [t, name, label, desc] of T.tiers) {
      const base = { id: `${track}-${t}`, track, name, label, desc, shape: T.shape, color: T.color, icon: T.icon };
      if (p.at[t]) earned.push({ ...base, earned: p.at[t] });
      else {
        const have = Math.min(p.total, t), hrs = track === 'marathon';
        next.push({ ...base, have, need: t, unit: T.unit(t), progress: hrs ? `Longest so far: ${+(have / 60).toFixed(1)} of ${t / 60} hours` : `${have.toLocaleString('en-US')} of ${T.unit(t)}` });
        break;
      }
    }
  }
  for (const [k, g] of perGame) {
    const name = [...g.names].sort((a, b) => b[1] - a[1])[0][0];
    const c = crossings(g.rows, GAME_TIERS.map(([h, ...r]) => [h * 60, ...r]));
    for (const [h, title, label] of GAME_TIERS) {
      const day = c.at[h * 60];
      if (day) earned.push({ id: `game-${k.slice(0, 40)}-${h}`, track: 'game', name: `${title}: ${name}`, label, game: name, desc: `${h} hours of ${name} on stream.`, shape: 'shield', color: ['#2f6f9a', '#0f2738'], icon: 'pad', earned: day });
    }
  }
  // Channel birthdays (June 10, 2021 was the first stream): just the latest one is on the jacket
  for (let y = 1; ; y++) {
    const d = `${Number(STREAM_START.slice(0, 4)) + y}${STREAM_START.slice(4)}`;
    if (d > today) { next.push({ id: `years-${y}`, track: 'years', name: `${y} years aboard`, label: `${y}Y`, desc: `The channel turns ${y}.`, shape: 'circle', color: ['#b8862f', '#2e1f08'], icon: 'star', have: y - 1, need: y, unit: `on ${d}`, on: d }); break; }
    const i = earned.findIndex(p => p.track === 'years'); if (i >= 0) earned.splice(i, 1);
    earned.push({ id: `years-${y}`, track: 'years', name: `${y} year${y === 1 ? '' : 's'} aboard`, label: `${y}Y`, desc: `The channel turned ${y} on June 10.`, shape: 'circle', color: ['#b8862f', '#2e1f08'], icon: 'star', earned: d });
  }
  earned.sort((a, b) => b.earned.localeCompare(a.earned) || a.id.localeCompare(b.id));
  next.sort((a, b) => (b.have / b.need) - (a.have / a.need));
  return { earned, next, count: earned.length };
}
// Patches earned in one month (the Dispatch)
export async function monthPatches(env, month, now = Date.now()) {
  return (await patches(env, now)).earned.filter(p => p.earned.startsWith(month));
}
