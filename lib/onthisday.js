// On this day: what happened on today's date (Eastern time) in earlier years, for a line on the home page. It reads only
// records the site already shows publicly: the games streamed (Pluto's diary), Your Choice winners, What's new posts and
// the channel's launch date (June 10, 2021). Nothing shows until there's a past year to look back on.
import { streamDays } from './shipcat.js';
import { readContent } from './content.js';
import { totTables } from './thisorthat.js';
const ET = 'America/New_York';
const LAUNCH = '2021-06-10';
const ago = n => (n === 1 ? 'A year ago today' : `${n} years ago today`);
const list = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] || '');

export async function onThisDay(env, now = Date.now(), origin = 'https://www.denizen-dismeigh.com') {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: ET }).format(now), year = Number(today.slice(0, 4)), md = today.slice(5);
  const byYear = new Map();  // year -> { games, choice, news, launch }
  const at = y => { if (!byYear.has(y)) byYear.set(y, {}); return byYear.get(y); };
  const past = d => typeof d === 'string' && d.slice(5, 10) === md && Number(d.slice(0, 4)) < year;
  if (md === LAUNCH.slice(5) && year > 2021) at(2021).launch = true;
  try { for (const [d, s] of Object.entries(await streamDays(env.ARCADE))) if (past(d)) { const e = at(Number(d.slice(0, 4))); e.games = (s.games || []).slice(0, 3); e.streamed = true; } } catch {}
  try {
    await totTables(env.ARCADE);
    for (const p of (await env.ARCADE.prepare("SELECT winner, stream_date FROM tot_polls WHERE status = 'done' AND winner != '' AND stream_date LIKE ?").bind(`%-${md}`).all()).results || [])
      if (past(p.stream_date)) at(Number(p.stream_date.slice(0, 4))).choice = p.winner;
  } catch {}
  try { for (const u of (await readContent(env, 'updates', origin))?.updates || []) if (past(u?.date) && u.title && !u.draft) at(Number(u.date.slice(0, 4))).news ||= String(u.title).slice(0, 80); } catch {}

  const items = [...byYear].sort((a, b) => b[0] - a[0]).map(([y, e]) => {
    const n = year - y, parts = [];
    if (e.launch) return { years: n, text: `${ago(n)}, the channel went live on Twitch for the first time.`, link: '/lore/' };
    if (e.streamed) parts.push(e.games?.length ? `the stream was ${list(e.games)}` : 'the ship was on air');
    if (e.choice) parts.push(`chat picked ${e.choice} in Your Choice`);
    if (e.news) parts.push(`the site got ${/^the /i.test(e.news) ? e.news : `“${e.news}”`}`);
    return parts.length ? { years: n, text: `${ago(n)}, ${list(parts)}.`, link: e.streamed ? '/cat/' : e.news ? '/map/#new' : '/vote/' } : null;
  }).filter(Boolean).slice(0, 3);
  return { date: today, items };
}
