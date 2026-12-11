// Streaming streak: how many weeks in a row (Monday to Sunday, Eastern) Dismeigh has streamed at least once. Counted
// from the days the site saw the channel live plus streams logged in Stream stats. Private in the dashboard unless
// Dismeigh turns on "Show on the site" (streak:public), and even then only shown from 2 weeks up.
const ET = 'America/New_York';
const dayOf = t => new Intl.DateTimeFormat('en-CA', { timeZone: ET }).format(t);
const monday = d => { const t = Date.parse(`${d}T12:00:00Z`), wd = (new Date(t).getUTCDay() + 6) % 7; return new Date(t - wd * 86400000).toISOString().slice(0, 10); };
const prevWeek = w => new Date(Date.parse(`${w}T12:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);

export async function streakInfo(db, now = Date.now()) {
  const days = new Set();
  try { for (const d of JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'cat:live'").first())?.value || '[]')) if (/^\d{4}-\d{2}-\d{2}$/.test(d)) days.add(d); } catch {}
  try { for (const r of (await db.prepare('SELECT DISTINCT day FROM stream_stats').all()).results || []) if (/^\d{4}-\d{2}-\d{2}$/.test(r.day)) days.add(r.day); } catch {}
  const weeks = new Set([...days].map(monday)), thisWeek = monday(dayOf(now));
  const streamedThisWeek = weeks.has(thisWeek);
  // The streak counts this week once it has a stream; until then it's last week's streak, still alive until Sunday
  let current = 0;
  for (let w = streamedThisWeek ? thisWeek : prevWeek(thisWeek); weeks.has(w); w = prevWeek(w)) current++;
  let best = 0, run = 0, last = null;
  for (const w of [...weeks].sort()) { run = last && prevWeek(w) === last ? run + 1 : 1; best = Math.max(best, run); last = w; }
  const pub = (await db.prepare("SELECT value FROM site_settings WHERE key = 'streak:public'").first())?.value === '1';
  return { current, best, streamedThisWeek, weeks: weeks.size, public: pub, since: [...days].sort()[0] || null };
}
export async function publicStreak(db, now = Date.now()) {
  const s = await streakInfo(db, now);
  return s.public && s.current >= 2 ? { show: true, weeks: s.current } : { show: false };
}
export async function setStreakPublic(db, on) {
  await db.prepare("INSERT INTO site_settings (key, value) VALUES ('streak:public', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(on ? '1' : '0').run();
}
