// "Previously on Dismeigh" (starting-soon slideshow, /overlay/?w=previously): what happened on the last stream before today.
// Only things already public on the site: games and stream title (from Twitch), length and new follows/subs (as on Pluto's
// diary), Pluto's diary page for that day, the Your Choice winner and ghost hunts that night, and what's coming up.
// Viewer counts stay private (dashboard only).
import { streamDays, catDiary } from './shipcat.js';
import { ghostTables } from './ghosts.js';
import { totTables, publicPoll } from './thisorthat.js';
import { ownSchedule } from './streams.js';
const ET = 'America/New_York';
const dayOf = t => new Intl.DateTimeFormat('en-CA', { timeZone: ET }).format(t);

export async function previously(env, now = Date.now()) {
  const db = env.ARCADE, today = dayOf(now);
  const days = await streamDays(db);
  const last = Object.keys(days).filter(d => d < today).sort().at(-1) || null;
  const out = { day: last, games: [], title: '', minutes: 0, follows: 0, subs: 0, diary: '', choice: null, ghosts: null, vote: null, tonight: null };
  if (last) {
    const st = days[last];
    Object.assign(out, { games: st.games || [], title: st.title || '', minutes: st.minutes || 0, follows: st.follows || 0, subs: st.subs || 0 });
    out.diary = catDiary(now, 60, days).entries.find(e => e.day === last)?.text || '';
    // Ghost hunts that night (Eastern day), only if there were any
    try {
      await ghostTables(db);
      const rows = (await db.prepare('SELECT id, at, ghost, guess, chat_top FROM ghost_rounds WHERE at >= ? AND at < ?').bind(now - 30 * 86400000, now).all()).results.filter(r => dayOf(r.at) === last);
      if (rows.length) {
        const guessed = rows.filter(r => r.guess);
        out.ghosts = { hunts: rows.length, guessed: guessed.length, right: guessed.filter(r => r.guess === r.ghost).length, chat: rows.filter(r => r.chat_top).length, chatRight: rows.filter(r => r.chat_top && r.chat_top === r.ghost).length, last: rows.at(-1).ghost };
      }
    } catch {}
    try {
      await totTables(db);
      const c = await db.prepare("SELECT winner FROM tot_polls WHERE status = 'done' AND winner != '' AND stream_date = ? ORDER BY ended DESC LIMIT 1").bind(last).first();
      if (c) out.choice = { winner: c.winner };
    } catch {}
  }
  try { const p = await publicPoll(db, null, now); if (p.poll) out.vote = { prompt: p.poll.prompt, options: p.poll.options, closes: p.poll.closes }; } catch {}
  try {
    const s = await ownSchedule(env, { now });
    const n = s?.next; if (n && dayOf(Date.parse(n.start)) === today) out.tonight = { title: n.title, start: n.start };
  } catch {}
  return out;
}
