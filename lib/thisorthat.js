// Your Choice vote: viewers pick what Dismeigh streams on a "Your Choice" night (2 to 4 games). Each poll is set up by hand
// in the dashboard (Content tab) with its own open and close times and the stream night it decides. Shown on the home page
// and /vote/; one vote per visitor (changeable), counted by a scrambled code, results shown after you vote. When a poll
// closes, its totals are saved, the individual votes are deleted, and the stream night is renamed to the winner
// ("Your Choice: R.E.P.O."). A tie waits for Dismeigh to pick. (File and table names are from when this was "This or that".)
import { setRename } from './streams.js';
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const json = (v, d) => { try { return JSON.parse(v) ?? d; } catch { return d; } };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const DAY = 86400000;

let ready = false;
export async function totTables(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS tot_polls (id INTEGER PRIMARY KEY AUTOINCREMENT, prompt TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', sort INTEGER NOT NULL DEFAULT 0, started INTEGER, ended INTEGER, a_n INTEGER NOT NULL DEFAULT 0, b_n INTEGER NOT NULL DEFAULT 0)").run();
  await db.prepare('CREATE TABLE IF NOT EXISTS tot_votes (poll INTEGER NOT NULL, visitor TEXT NOT NULL, pick INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (poll, visitor))').run();
  for (const col of ["options TEXT NOT NULL DEFAULT '[]'", 'closes INTEGER', 'stream_id INTEGER', "stream_date TEXT NOT NULL DEFAULT ''", "stream_title TEXT NOT NULL DEFAULT ''", "counts TEXT NOT NULL DEFAULT '[]'", "winner TEXT NOT NULL DEFAULT ''"]) {
    try { await db.prepare(`ALTER TABLE tot_polls ADD COLUMN ${col}`).run(); } catch {}  // already there
  }
  ready = true;
}

// A poll row as the code uses it. status: 'set' (scheduled or open, by time) or 'done'.
const shape = p => p && ({ id: p.id, prompt: p.prompt, options: json(p.options, []), opens: p.started, closes: p.closes, streamId: p.stream_id, streamDate: p.stream_date, streamTitle: p.stream_title, status: p.status, counts: json(p.counts, []), winner: p.winner, ended: p.ended });
const tally = async (db, id, n) => {
  const r = (await db.prepare('SELECT pick, COUNT(*) AS n FROM tot_votes WHERE poll = ? GROUP BY pick').bind(id).all()).results;
  return Array.from({ length: n }, (_, i) => r.find(x => x.pick === i)?.n || 0);
};
const winnerTitle = w => `Your Choice: ${w}`;
async function decide(db, p, winner) {
  await db.prepare('UPDATE tot_polls SET winner = ? WHERE id = ?').bind(winner, p.id).run();
  if (winner && p.streamId && isDate(p.streamDate)) await setRename(db, p.streamId, p.streamDate, winnerTitle(winner));
}
// Close any poll whose time is up: keep its totals, delete the votes, pick the winner (a tie waits for Dismeigh)
export async function settle(db, now = Date.now()) {
  const due = (await db.prepare("SELECT * FROM tot_polls WHERE status = 'set' AND closes <= ?").bind(now).all()).results.map(shape);
  for (const p of due) {
    const counts = await tally(db, p.id, p.options.length), top = Math.max(0, ...counts);
    const leaders = p.options.filter((_, i) => top > 0 && counts[i] === top);
    await db.prepare("UPDATE tot_polls SET status = 'done', ended = ?, counts = ? WHERE id = ?").bind(now, JSON.stringify(counts), p.id).run();
    await db.prepare('DELETE FROM tot_votes WHERE poll = ?').bind(p.id).run();
    if (leaders.length === 1) await decide(db, p, leaders[0]);
  }
}
const openNow = async (db, now) => shape(await db.prepare("SELECT * FROM tot_polls WHERE status = 'set' AND started <= ? AND closes > ? ORDER BY closes LIMIT 1").bind(now, now).first());
const pct = counts => { const t = counts.reduce((s, n) => s + n, 0); return { pct: counts.map(n => (t ? Math.round(n / t * 100) : 0)), total: t }; };
const today = now => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);

export async function publicPoll(db, visitor, now = Date.now()) {
  await settle(db, now);
  const p = await openNow(db, now);
  const next = shape(await db.prepare("SELECT * FROM tot_polls WHERE status = 'set' AND started > ? ORDER BY started LIMIT 1").bind(now).first());
  // The latest decided poll whose stream hasn't happened yet: "Chat picked R.E.P.O. for Friday"
  const picked = shape(await db.prepare("SELECT * FROM tot_polls WHERE status = 'done' AND winner != '' AND stream_date >= ? ORDER BY ended DESC LIMIT 1").bind(today(now)).first());
  const past = (await db.prepare("SELECT * FROM tot_polls WHERE status = 'done' ORDER BY ended DESC LIMIT 8").all()).results.map(shape)
    .map(x => ({ id: x.id, prompt: x.prompt, options: x.options, winner: x.winner, streamDate: x.streamDate, ...pct(x.counts) }));
  const out = { poll: null, next: next ? { prompt: next.prompt, opens: next.opens, streamDate: next.streamDate } : null, picked: picked ? { winner: picked.winner, streamDate: picked.streamDate, prompt: picked.prompt } : null, past };
  if (p) {
    const mine = visitor ? (await db.prepare('SELECT pick FROM tot_votes WHERE poll = ? AND visitor = ?').bind(p.id, visitor).first())?.pick ?? null : null;
    out.poll = { id: p.id, prompt: p.prompt, options: p.options, closes: p.closes, streamDate: p.streamDate, mine, result: mine === null ? null : pct(await tally(db, p.id, p.options.length)) };
  }
  return out;
}
export async function castPick(db, visitor, poll, pick, now = Date.now()) {
  await settle(db, now);
  const p = await openNow(db, now), k = Number(pick);
  if (!p || Number(poll) !== p.id) return { error: 'That vote has closed. Refresh to see the result.' };
  if (!Number.isInteger(k) || k < 0 || k >= p.options.length) return { error: 'Pick one.' };
  await db.prepare('INSERT INTO tot_votes (poll, visitor, pick, at) VALUES (?, ?, ?, ?) ON CONFLICT(poll, visitor) DO UPDATE SET pick = excluded.pick, at = excluded.at').bind(p.id, visitor, k, now).run();
  return { ok: true, ...(await publicPoll(db, visitor, now)) };
}

export async function totBoard(db, now = Date.now()) {
  await settle(db, now);
  const rows = (await db.prepare("SELECT * FROM tot_polls ORDER BY CASE status WHEN 'set' THEN 0 ELSE 1 END, CASE status WHEN 'set' THEN started ELSE -ended END LIMIT 40").all()).results.map(shape);
  for (const p of rows) if (p.status === 'set') p.counts = await tally(db, p.id, p.options.length);
  return { polls: rows.map(p => ({ ...p, state: p.status === 'done' ? (p.winner ? 'done' : 'tie') : p.opens > now ? 'scheduled' : 'open' })) };
}

// Clean a poll from the dashboard form
function clean(b, now) {
  const options = [...new Set((Array.isArray(b.options) ? b.options : []).map(o => text(o, 40)).filter(Boolean))];
  if (options.length < 2 || options.length > 4) return { error: 'Add 2 to 4 different games.' };
  const opens = Math.round(Number(b.opens)), closes = Math.round(Number(b.closes));
  if (!Number.isFinite(opens) || !Number.isFinite(closes)) return { error: 'Set when voting opens and closes.' };
  if (closes <= opens) return { error: 'Voting has to close after it opens.' };
  if (closes <= now) return { error: 'The closing time has already passed.' };
  if (closes - opens > 14 * DAY || opens > now + 60 * DAY) return { error: 'Keep a vote under two weeks long, and within the next two months.' };
  const sid = Math.round(Number(b.streamId)) || null, sdate = isDate(b.streamDate) ? b.streamDate : '';
  return { prompt: text(b.prompt, 80) || 'What should I stream?', options, opens, closes, streamId: sid && sdate ? sid : null, streamDate: sid && sdate ? sdate : '', streamTitle: text(b.streamTitle, 80) };
}
async function overlaps(db, opens, closes, except = 0) {
  return !!(await db.prepare("SELECT 1 FROM tot_polls WHERE status = 'set' AND id != ? AND started < ? AND closes > ?").bind(except, closes, opens).first());
}
export async function changeTot(db, b, now = Date.now()) {
  await settle(db, now);
  const id = Math.round(Number(b?.id)) || 0;
  const row = id ? shape(await db.prepare('SELECT * FROM tot_polls WHERE id = ?').bind(id).first()) : null;
  if (b?.action === 'save') {
    const c = clean(b, now); if (c.error) return c;
    if (row && row.status !== 'set') return { error: 'That vote has already ended.' };
    if (row && row.opens <= now) {  // already open: games stay as they are once people may have voted
      if (JSON.stringify(c.options) !== JSON.stringify(row.options) && (await tally(db, id, row.options.length)).some(n => n)) return { error: 'People have already voted, so the games can’t change. You can still change the closing time, question or stream.' };
      c.opens = row.opens;
    }
    if (await overlaps(db, c.opens, c.closes, id)) return { error: 'Another vote is running at that time. Only one runs at a time.' };
    if (row) await db.prepare('UPDATE tot_polls SET prompt = ?, a = ?, b = ?, options = ?, started = ?, closes = ?, stream_id = ?, stream_date = ?, stream_title = ? WHERE id = ?')
      .bind(c.prompt, c.options[0], c.options[1], JSON.stringify(c.options), c.opens, c.closes, c.streamId, c.streamDate, c.streamTitle, id).run();
    else await db.prepare("INSERT INTO tot_polls (prompt, a, b, options, status, started, closes, stream_id, stream_date, stream_title) VALUES (?, ?, ?, ?, 'set', ?, ?, ?, ?, ?)")
      .bind(c.prompt, c.options[0], c.options[1], JSON.stringify(c.options), c.opens, c.closes, c.streamId, c.streamDate, c.streamTitle).run();
    return { ok: true };
  }
  if (!row) return { error: 'That vote isn’t there anymore.' };
  if (b.action === 'open') {  // start a scheduled vote now
    if (row.status !== 'set') return { error: 'That vote has already ended.' };
    if (await overlaps(db, now, row.closes, id)) return { error: 'Another vote is running right now.' };
    await db.prepare('UPDATE tot_polls SET started = ? WHERE id = ?').bind(now, id).run(); return { ok: true };
  }
  if (b.action === 'close') {  // end it now and count the votes
    if (row.status !== 'set') return { error: 'That vote has already ended.' };
    await db.prepare('UPDATE tot_polls SET closes = ?, started = MIN(started, ?) WHERE id = ?').bind(now, now, id).run(); await settle(db, now); return { ok: true };
  }
  if (b.action === 'pick') {  // break a tie, or change the winner by hand
    if (row.status !== 'done') return { error: 'That vote is still going.' };
    const w = row.options[Number(b.option)]; if (!w) return { error: 'Pick one of the games.' };
    await decide(db, row, w); return { ok: true };
  }
  if (b.action === 'delete') {
    await db.prepare('DELETE FROM tot_votes WHERE poll = ?').bind(id).run();
    await db.prepare('DELETE FROM tot_polls WHERE id = ?').bind(id).run();
    if (row.winner && row.streamId && isDate(row.streamDate)) await setRename(db, row.streamId, row.streamDate, '');  // the stream gets its own name back
    return { ok: true };
  }
  return { error: 'Unknown action.' };
}
