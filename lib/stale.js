// "Getting stale" nudges for the dashboard's Today card: public things that make the site look abandoned if they sit
// too long. Only reads what's already saved. Things with no saved date yet start their clock the first time this runs.
import { readContent, contentTime, markContentTime, readPlayingSince, trackPlaying } from './content.js';
import { debutSettings } from './debut.js';
const DAY = 86400000;
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ago = ms => { const d = Math.floor(ms / DAY); return d >= 60 ? `${Math.round(d / 30)} months` : `${d} days`; };
export async function staleNudges(env, origin, now = Date.now()) {
  const db = env.ARCADE, out = [];
  // Backlog: the same game "Playing now" for 60+ days
  try {
    const { backlog } = await readContent(env, 'backlog', origin);
    let since = await readPlayingSince(db); if (!since) since = await trackPlaying(db, backlog);
    for (const [game, t] of Object.entries(since)) if (now - t > 60 * DAY) out.push({ key: `playing:${game}`, tab: 'content', icon: '\ud83c\udfae', text: `<b>${esc(game)}</b> has been &ldquo;Playing now&rdquo; on your Shelf for ${ago(now - t)}. Still playing it?` });
  } catch {}
  // What's new: newest post older than 60 days
  try {
    const { updates } = await readContent(env, 'updates', origin), newest = (updates || [])[0];
    if (newest && now - Date.parse(newest.date) > 60 * DAY) out.push({ key: `updates:${newest.date}`, tab: 'content', icon: '\ud83d\udccc', text: `The notice board&rsquo;s last post was ${ago(now - Date.parse(newest.date))} ago. Anything new worth posting?` });
  } catch {}
  // Garage build list untouched for 6 months
  try {
    let t = await contentTime(db, 'garage'); if (!t) { t = now; await markContentTime(db, 'garage', t); }
    if (now - t > 180 * DAY) out.push({ key: `garage:${t}`, tab: 'content', icon: '\ud83d\udd27', text: `The Garage build list hasn&rsquo;t changed in ${ago(now - t)}. Any mods done since?` });
  } catch {}
  // Debut happened 3+ days ago but there's no VOD link yet
  try {
    const d = await debutSettings(db);
    if (d.on && d.at && now - d.at > 3 * DAY && !d.vod) out.push({ key: `debutvod:${d.at}`, tab: 'site', icon: '\ud83d\udce1', text: 'Your debut page still has no VOD link. Add it so people who missed it can watch.' });
  } catch {}
  return out;
}
