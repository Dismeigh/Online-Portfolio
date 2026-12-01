// Sponsor deals and their reports (dashboard: Clients tab, Sponsor deals).
// Each deal gets:
//   - a tracked link, denizen-dismeigh.com/go/<code>, that sends people to the sponsor's site. Use it in chat, panels and
//     on the site. Taps are counted per day, plus "different people" per day using the same scrambled visitor code as
//     the rest of the site (kept 2 days, only to avoid counting one person twice). Link-preview robots are skipped.
//   - a private report page, /sponsor/?t=<code>, for the sponsor: streams during the deal (from the stream stats log),
//     viewer hours, their segment days and the link taps. Only someone with the link can open it; a new link can be made.
import { newToken } from './clients.js';
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const isDay = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) && Number.isFinite(Date.parse(`${v}T12:00:00Z`));
const okToken = t => /^[A-Za-z0-9_-]{20,40}$/.test(String(t || ''));
export const okCode = c => /^[a-z0-9][a-z0-9-]{1,29}$/.test(String(c || ''));
const DAY = 86400000;
const dayKey = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(t));
function httpsUrl(v) {
  try {
    const u = new URL(String(v ?? '').trim());
    if (u.protocol !== 'https:' || u.username || u.password || /(^|\.)denizen-dismeigh\.com$/.test(u.hostname) || !u.hostname.includes('.')) return '';
    return u.href.length <= 400 ? u.href : '';
  } catch { return ''; }
}
// Link-preview fetchers and crawlers (Discord, X, Slack, search engines...) open links on their own: not people
const BOT = /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|discord|skype|curl|wget|python|go-http|headless|monitor|scan/i;
export const isBot = ua => !ua || BOT.test(ua);

let ready = false;
export async function sponsorTables(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS sponsor_deals (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, package TEXT NOT NULL DEFAULT '',
    start_day TEXT NOT NULL, end_day TEXT NOT NULL, link TEXT NOT NULL, code TEXT NOT NULL UNIQUE, token TEXT, segments TEXT NOT NULL DEFAULT '[]',
    note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL)`).run();
  await db.prepare('CREATE TABLE IF NOT EXISTS sponsor_taps (code TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, uniq INTEGER NOT NULL, PRIMARY KEY (code, day))').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS sponsor_tap_seen (code TEXT NOT NULL, day TEXT NOT NULL, visitor TEXT NOT NULL, PRIMARY KEY (code, day, visitor))').run();
  ready = true;
}
const readSegs = v => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a.filter(isDay) : []; } catch { return []; } };
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);

export async function dealBoard(db) {
  const rows = (await db.prepare('SELECT * FROM sponsor_deals ORDER BY end_day DESC, id DESC LIMIT 100').all()).results || [];
  const taps = (await db.prepare('SELECT code, SUM(n) AS n, SUM(uniq) AS u FROM sponsor_taps GROUP BY code').all()).results || [];
  const t = Object.fromEntries(taps.map(x => [x.code, x]));
  return { deals: rows.map(({ start_day, end_day, ...d }) => ({ ...d, start: start_day, end: end_day, segments: readSegs(d.segments), taps: t[d.code]?.n || 0, people: t[d.code]?.u || 0 })) };
}
export async function changeDeal(db, b) {
  const id = Math.round(Number(b?.id)) || 0;
  if (b?.action === 'save') {
    const name = text(b.name, 60); if (name.length < 2) return { error: 'Add the sponsor’s name.' };
    if (!isDay(b.start) || !isDay(b.end)) return { error: 'Pick the start and end dates.' };
    if (b.end < b.start) return { error: 'The end date is before the start date.' };
    const link = httpsUrl(b.link); if (!link) return { error: 'Add their link (it must start with https://).' };
    let code = String(b.code ?? '').trim().toLowerCase() || slug(name);
    if (!okCode(code)) return { error: 'The short link name can use letters, numbers and dashes (2 to 30).' };
    const taken = await db.prepare('SELECT id FROM sponsor_deals WHERE code = ?').bind(code).first();
    if (taken && taken.id !== id) return { error: `/go/${code} is already used by another deal. Pick another short name.` };
    const segments = JSON.stringify([...new Set((Array.isArray(b.segments) ? b.segments : String(b.segments ?? '').split(/[\s,]+/)).filter(isDay))].sort().slice(0, 60));
    const vals = [name, text(b.package, 60), b.start, b.end, link, code, segments, text(b.note, 300)];
    if (id) {
      const old = await db.prepare('SELECT code FROM sponsor_deals WHERE id = ?').bind(id).first(); if (!old) return { error: 'That deal is gone.' };
      await db.prepare('UPDATE sponsor_deals SET name = ?, package = ?, start_day = ?, end_day = ?, link = ?, code = ?, segments = ?, note = ? WHERE id = ?').bind(...vals, id).run();
      if (old.code !== code) await db.prepare('UPDATE sponsor_taps SET code = ? WHERE code = ?').bind(code, old.code).run();
    } else {
      if (((await db.prepare('SELECT COUNT(*) AS c FROM sponsor_deals').first())?.c || 0) >= 100) return { error: 'That’s 100 deals. Delete some old ones first.' };
      await db.prepare('INSERT INTO sponsor_deals (name, package, start_day, end_day, link, code, segments, note, token, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(...vals, newToken(), Date.now()).run();
    }
    return { ok: true };
  }
  if (b?.action === 'newlink') { await db.prepare('UPDATE sponsor_deals SET token = ? WHERE id = ?').bind(newToken(), id).run(); return { ok: true }; }
  if (b?.action === 'nolink') { await db.prepare('UPDATE sponsor_deals SET token = NULL WHERE id = ?').bind(id).run(); return { ok: true }; }
  if (b?.action === 'delete') {
    const d = await db.prepare('SELECT code FROM sponsor_deals WHERE id = ?').bind(id).first();
    if (d) await db.batch([db.prepare('DELETE FROM sponsor_deals WHERE id = ?').bind(id), db.prepare('DELETE FROM sponsor_taps WHERE code = ?').bind(d.code), db.prepare('DELETE FROM sponsor_tap_seen WHERE code = ?').bind(d.code)]);
    return { ok: true };
  }
  return { error: 'Unknown action.' };
}
// /go/<code>: where to send them, counting the tap (unless it's a robot)
export async function followLink(db, code, visitor, ua) {
  if (!okCode(code)) return null;
  const d = await db.prepare('SELECT link FROM sponsor_deals WHERE code = ?').bind(code).first();
  if (!d) return null;
  if (!isBot(ua)) {
    const day = dayKey(Date.now());
    const fresh = (await db.prepare('INSERT OR IGNORE INTO sponsor_tap_seen (code, day, visitor) VALUES (?, ?, ?)').bind(code, day, String(visitor).slice(0, 40)).run())?.meta?.changes ? 1 : 0;
    await db.prepare('INSERT INTO sponsor_taps (code, day, n, uniq) VALUES (?, ?, 1, ?) ON CONFLICT(code, day) DO UPDATE SET n = n + 1, uniq = uniq + excluded.uniq').bind(code, day, fresh).run();
    if (Math.random() < 0.05) await db.prepare('DELETE FROM sponsor_tap_seen WHERE day < ?').bind(dayKey(Date.now() - 2 * DAY)).run();
  }
  return d.link;
}
// The sponsor's private report
export async function dealReport(db, token) {
  if (!okToken(token)) return null;
  const row = await db.prepare('SELECT name, package, start_day, end_day, link, code, segments FROM sponsor_deals WHERE token = ?').bind(token).first();
  if (!row) return null;
  const d = { ...row, start: row.start_day, end: row.end_day };
  const today = dayKey(Date.now()), upTo = d.end < today ? d.end : today, started = d.start <= today;
  let streams = [];
  try { streams = (await db.prepare('SELECT day, minutes, avg, peak, follows, chatters FROM stream_stats WHERE day >= ? AND day <= ? ORDER BY day').bind(d.start, upTo).all()).results || []; } catch {}
  const taps = (await db.prepare('SELECT day, n, uniq FROM sponsor_taps WHERE code = ? ORDER BY day').bind(d.code).all()).results || [];
  const has = k => streams.filter(s => s[k] != null), sum = (l, k) => l.reduce((a, s) => a + (s[k] || 0), 0);
  const avgs = has('avg'), minutes = sum(streams, 'minutes');
  const hours = Math.round(minutes / 6) / 10;
  const viewerHours = Math.round(streams.reduce((a, s) => a + (s.avg != null && s.minutes ? s.avg * s.minutes / 60 : 0), 0) * 10) / 10;
  const segDays = new Set(readSegs(d.segments));
  const host = (() => { try { return new URL(d.link).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  return {
    name: d.name, package: d.package, start: d.start, end: d.end, today, started, finished: d.end < today, site: host, link: `https://www.denizen-dismeigh.com/go/${d.code}`,
    totals: {
      streams: streams.length, hours, viewerHours,
      avgViewers: avgs.length ? Math.round(sum(avgs, 'avg') / avgs.length * 10) / 10 : null,
      peak: has('peak').length ? Math.max(...has('peak').map(s => s.peak)) : null,
      follows: has('follows').length ? sum(streams, 'follows') : null,
      taps: sum(taps, 'n'), people: sum(taps, 'uniq'),
    },
    streams: streams.map(s => ({ day: s.day, minutes: s.minutes, avg: s.avg, peak: s.peak, segment: segDays.has(s.day) })),
    segments: [...segDays].map(day => ({ day, logged: streams.some(s => s.day === day) })),
    taps: taps.map(t => ({ day: t.day, n: t.n, people: t.uniq })),
  };
}
