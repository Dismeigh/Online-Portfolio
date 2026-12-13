// The footer odometer: a creator statistic in place of the old public visitor count (visitor numbers are private now:
// they're still counted, and shown only in the dashboard). Dismeigh picks which one in the dashboard (Site tab):
//   days      days since the channel began (the site's own start date, June 10, 2021, unless changed)
//   scheduled streams on the schedule since the start (from the stream calendar, like Rewind: scheduled lengths)
//   hours     hours actually live, from tracked streams (stream_stats), with the month tracking began
//   streams   streams actually live, from tracked streams
// Nothing is estimated: if a number isn't available, nothing shows. Settings: site_settings 'creatorstat'.
const DAY = 86400000;
export const KINDS = { days: 'Days since the channel began', scheduled: 'Streams on the schedule', hours: 'Hours live (tracked)', streams: 'Streams live (tracked)' };
export const DEFAULTS = { on: true, kind: 'days', label: '', start: '2021-06-10', placement: 'all' };
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;

export async function statSettings(db) {
  try { return { ...DEFAULTS, ...(JSON.parse((await getS(db, 'creatorstat')) || '{}') || {}) }; } catch { return { ...DEFAULTS }; }
}
export async function saveStat(db, b) {
  const kind = Object.hasOwn(KINDS, b?.kind) ? b.kind : 'days';
  const start = /^\d{4}-\d{2}-\d{2}$/.test(String(b?.start || '')) && !Number.isNaN(Date.parse(`${b.start}T12:00:00Z`)) ? b.start : DEFAULTS.start;
  const v = { on: b?.on !== false && b?.on !== 'false', kind, label: text(b?.label, 40), start, placement: b?.placement === 'home' ? 'home' : 'all' };
  await db.prepare("INSERT INTO site_settings (key, value) VALUES ('creatorstat', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(v)).run();
  return v;
}
const monthYear = ms => new Date(ms).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'America/New_York' });

// -> { on, value, label, note, placement } or { on: false }
export async function creatorStat(env, now = Date.now(), override) {
  const db = env.ARCADE, s = override || await statSettings(db);
  if (!s.on) return { on: false };
  let value = null, label = '', note = '';
  if (s.kind === 'days') {
    value = Math.floor((now - Date.parse(`${s.start}T00:00:00-05:00`)) / DAY);
    label = 'days since the channel began'; // no note: the footer already says when the channel was established
  } else if (s.kind === 'hours' || s.kind === 'streams') {
    const r = await db.prepare('SELECT COUNT(*) AS n, SUM(minutes) AS m, MIN(created) AS first FROM stream_stats').first().catch(() => null);
    if (r?.n) {
      value = s.kind === 'hours' ? Math.round((r.m || 0) / 60) : r.n;
      label = s.kind === 'hours' ? 'hours live' : 'streams logged';
      note = `Tracked live, since ${monthYear(r.first)}`;
    }
  } else if (s.kind === 'scheduled') {
    try {
      const { rewindStats } = await import('./rewind.js'), { calendarIcs } = await import('./streams.js');
      const ics = await calendarIcs(env), start = Number(s.start.slice(0, 4)), end = new Date(now).getUTCFullYear();
      let n = 0; for (let y = start; y <= end; y++) n += rewindStats(ics, y, now).streams;
      if (n) { value = n; label = 'streams on the logbook'; note = 'From the stream schedule'; }
    } catch {}
  }
  if (!Number.isInteger(value) || value < 0) return { on: false };
  return { on: true, value, label: s.label || label, note, placement: s.placement };
}
