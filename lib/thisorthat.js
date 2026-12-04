// This or that: a quick two-choice vote on the home page and /vote/. One vote per visitor per question (changeable),
// counted by a scrambled code. Results show after you vote. When a question closes, its totals are saved and its
// individual votes are deleted. Dismeigh lines up questions in the dashboard (Content tab); with auto on, the next one
// starts a week after the current one did.
const get = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const put = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const WEEK = 7 * 86400000;
// A few to start with, so the vote isn't empty on day one (the first goes live)
const STARTERS = [
  ['Which wasteland?', 'Fallout: New Vegas', 'Fallout 4'],
  ['Friday night pick?', 'Ghost hunt (Phasmophobia)', 'Loot run (R.E.P.O.)'],
  ['Pluto’s best mode?', 'Loaf', 'Zoomies'],
  ['Stream snack?', 'Sweet', 'Salty'],
  ['Which anime gets the rewatch?', 'Cowboy Bebop', 'Arifureta'],
  ['When should streams start?', 'Early evening', 'Late night'],
];

let ready = false;
export async function totTables(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS tot_polls (id INTEGER PRIMARY KEY AUTOINCREMENT, prompt TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', sort INTEGER NOT NULL DEFAULT 0, started INTEGER, ended INTEGER, a_n INTEGER NOT NULL DEFAULT 0, b_n INTEGER NOT NULL DEFAULT 0)").run();
  await db.prepare('CREATE TABLE IF NOT EXISTS tot_votes (poll INTEGER NOT NULL, visitor TEXT NOT NULL, pick INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (poll, visitor))').run();
  if (!(await get(db, 'tot:seeded'))) {
    await put(db, 'tot:seeded', '1');
    if (!(await db.prepare('SELECT 1 FROM tot_polls LIMIT 1').first())) {
      let i = 0;
      for (const [p, a, b] of STARTERS) await db.prepare('INSERT INTO tot_polls (prompt, a, b, status, sort, started) VALUES (?, ?, ?, ?, ?, ?)').bind(p, a, b, i ? 'queued' : 'live', i++, i === 1 ? Date.now() : null).run();
    }
  }
  ready = true;
}

const counts = async (db, id) => {
  const r = (await db.prepare('SELECT pick, COUNT(*) AS n FROM tot_votes WHERE poll = ? GROUP BY pick').bind(id).all()).results;
  return { a: r.find(x => x.pick === 0)?.n || 0, b: r.find(x => x.pick === 1)?.n || 0 };
};
const live = db => db.prepare("SELECT * FROM tot_polls WHERE status = 'live' ORDER BY id DESC LIMIT 1").first();
const queued = db => db.prepare("SELECT * FROM tot_polls WHERE status = 'queued' ORDER BY sort, id LIMIT 1").first();
export async function autoOn(db) { return (await get(db, 'tot:auto')) !== 'off'; }

// Close a question: keep its totals, delete the individual votes
async function close(db, p, now) {
  const c = await counts(db, p.id);
  await db.prepare("UPDATE tot_polls SET status = 'done', ended = ?, a_n = ?, b_n = ? WHERE id = ?").bind(now, c.a, c.b, p.id).run();
  await db.prepare('DELETE FROM tot_votes WHERE poll = ?').bind(p.id).run();
}
async function start(db, id, now) {
  const cur = await live(db); if (cur && cur.id !== id) await close(db, cur, now);
  await db.prepare("UPDATE tot_polls SET status = 'live', started = ?, ended = NULL WHERE id = ?").bind(now, id).run();
}
// With auto on, a question that's been up a week hands over to the next one in line (and if none is up, the next starts)
export async function rotate(db, now = Date.now()) {
  if (!(await autoOn(db))) return;
  const cur = await live(db), nxt = await queued(db);
  if (nxt && (!cur || now - (cur.started || 0) >= WEEK)) await start(db, nxt.id, now);
}

const pct = (a, b) => { const t = a + b; return { a: t ? Math.round(a / t * 100) : 0, b: t ? 100 - Math.round(a / t * 100) : 0, total: t }; };
export async function publicPoll(db, visitor, now = Date.now()) {
  await rotate(db, now);
  const p = await live(db);
  const past = (await db.prepare("SELECT id, prompt, a, b, a_n, b_n, ended FROM tot_polls WHERE status = 'done' ORDER BY ended DESC LIMIT 8").all()).results
    .map(x => ({ id: x.id, prompt: x.prompt, a: x.a, b: x.b, result: pct(x.a_n, x.b_n) }));
  if (!p) return { poll: null, past };
  const mine = visitor ? (await db.prepare('SELECT pick FROM tot_votes WHERE poll = ? AND visitor = ?').bind(p.id, visitor).first())?.pick ?? null : null;
  const c = mine === null ? null : await counts(db, p.id);
  return { poll: { id: p.id, prompt: p.prompt, a: p.a, b: p.b, mine, result: c ? pct(c.a, c.b) : null }, past };
}
export async function castPick(db, visitor, poll, pick, now = Date.now()) {
  await rotate(db, now);
  const p = await live(db), k = Number(pick);
  if (!p || Number(poll) !== p.id) return { error: 'That vote has closed. Refresh for the new one.' };
  if (k !== 0 && k !== 1) return { error: 'Pick one.' };
  await db.prepare('INSERT INTO tot_votes (poll, visitor, pick, at) VALUES (?, ?, ?, ?) ON CONFLICT(poll, visitor) DO UPDATE SET pick = excluded.pick, at = excluded.at').bind(p.id, visitor, k, now).run();
  return { ok: true, ...(await publicPoll(db, visitor, now)) };
}

export async function totBoard(db, now = Date.now()) {
  await rotate(db, now);
  const cur = await live(db);
  const queue = (await db.prepare("SELECT id, prompt, a, b FROM tot_polls WHERE status = 'queued' ORDER BY sort, id").all()).results;
  const done = (await db.prepare("SELECT id, prompt, a, b, a_n, b_n, started, ended FROM tot_polls WHERE status = 'done' ORDER BY ended DESC LIMIT 20").all()).results;
  return {
    live: cur ? { id: cur.id, prompt: cur.prompt, a: cur.a, b: cur.b, started: cur.started, ...(c => ({ a_n: c.a, b_n: c.b }))(await counts(db, cur.id)), nextAt: (await autoOn(db)) && queue.length ? (cur.started || now) + WEEK : null } : null,
    queue, done, auto: await autoOn(db),
  };
}
export async function changeTot(db, b, now = Date.now()) {
  const id = Math.round(Number(b?.id)) || 0;
  if (b?.action === 'add') {
    const prompt = text(b.prompt, 80) || 'This or that?', a = text(b.a, 40), c = text(b.b, 40);
    if (!a || !c) return { error: 'Fill in both choices.' };
    if (a.toLowerCase() === c.toLowerCase()) return { error: 'The two choices need to be different.' };
    if ((await db.prepare("SELECT COUNT(*) AS n FROM tot_polls WHERE status = 'queued'").first()).n >= 30) return { error: 'The line is full (30). Start or delete some first.' };
    const sort = ((await db.prepare("SELECT MAX(sort) AS m FROM tot_polls").first())?.m ?? 0) + 1;
    const r = await db.prepare("INSERT INTO tot_polls (prompt, a, b, status, sort) VALUES (?, ?, ?, 'queued', ?)").bind(prompt, a, c, sort).run();
    if (b.now === true) await start(db, Number(r.meta?.last_row_id), now);
    return { ok: true };
  }
  if (b?.action === 'start') {
    const p = await db.prepare("SELECT id FROM tot_polls WHERE id = ? AND status = 'queued'").bind(id).first();
    if (!p) return { error: 'That question isn’t in line anymore.' };
    await start(db, id, now); return { ok: true };
  }
  if (b?.action === 'close') { const cur = await live(db); if (cur) await close(db, cur, now); return { ok: true }; }
  if (b?.action === 'up') {
    const q = (await db.prepare("SELECT id FROM tot_polls WHERE status = 'queued' ORDER BY sort, id").all()).results.map(x => x.id), i = q.indexOf(id);
    if (i > 0) { [q[i - 1], q[i]] = [q[i], q[i - 1]]; for (let k = 0; k < q.length; k++) await db.prepare('UPDATE tot_polls SET sort = ? WHERE id = ?').bind(k, q[k]).run(); }
    return { ok: true };
  }
  if (b?.action === 'delete') {
    await db.prepare("DELETE FROM tot_polls WHERE id = ? AND status != 'live'").bind(id).run();
    return { ok: true };
  }
  if (b?.action === 'auto') { await put(db, 'tot:auto', b.on === false ? 'off' : 'on'); return { ok: true }; }
  return { error: 'Unknown action.' };
}
