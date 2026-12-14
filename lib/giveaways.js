// Giveaways (/giveaway/): people enter with their Discord username and get a ticket number. Dismeigh draws a winner in the
// dashboard, and anyone can check the draw was fair:
//   1. When a giveaway is made, the server picks a secret random code and shows only its fingerprint (SHA-256) on the page.
//   2. When it's drawn, the code is revealed, with the list of ticket numbers still in. k = (first 6 bytes of
//      SHA-256("code:entries:round") mod entries) + 1, and the winner is the k-th ticket on that list (lowest first).
//   Because the code was locked in before anyone entered, nobody (Dismeigh included) could pick it to land on a certain ticket.
// Only the Discord name, ticket number and a scrambled visitor code (to stop double entries) are kept, and every entry is
// deleted 30 days after the giveaway ends. The public page never shows full names: the winner shows as "ab•••".
const DAY = 86400000, KEEP_DAYS = 30;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const para = (v, n) => String(v ?? '').replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export const cleanName = v => { const s = String(v ?? '').trim().replace(/^@/, '').toLowerCase(); return /^[a-z0-9_.]{2,32}$/.test(s) && !/\.\./.test(s) ? s : ''; };
export const mask = n => `${String(n).slice(0, 2)}${'•'.repeat(Math.max(3, Math.min(6, String(n).length - 2)))}`;
// The fair-draw formula (also written out on the page so anyone can check it): which place on the ticket list wins
export async function pickTicket(seed, entries, round = 1) {
  const h = await sha256(`${seed}:${entries}:${round}`);
  return Number(BigInt('0x' + h.slice(0, 12)) % BigInt(entries)) + 1;
}

let ready = false;
export async function giveawayTables(db) {
  if (ready) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS giveaways (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, prize TEXT NOT NULL, rules TEXT NOT NULL DEFAULT '',
      ends_at INTEGER NOT NULL, created INTEGER NOT NULL, seed TEXT NOT NULL, seed_hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', winners TEXT NOT NULL DEFAULT '[]', drawn_at INTEGER)`),
    db.prepare('CREATE TABLE IF NOT EXISTS giveaway_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, giveaway_id INTEGER NOT NULL, ticket INTEGER NOT NULL, name TEXT NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL)'),
  ]);
  ready = true;
}
async function tidy(db, now = Date.now()) {
  const old = (await db.prepare("SELECT id FROM giveaways WHERE ends_at < ?").bind(now - KEEP_DAYS * DAY).all()).results || [];
  for (const g of old) await db.prepare('DELETE FROM giveaway_entries WHERE giveaway_id = ?').bind(g.id).run();
}
const winnersOf = g => { try { return JSON.parse(g.winners || '[]') || []; } catch { return []; } };

// ---------- Public ----------
// The giveaway to show: the open one, or the newest one drawn or ended in the last 14 days
const ticketList = async (db, id) => ((await db.prepare('SELECT ticket FROM giveaway_entries WHERE giveaway_id = ? ORDER BY ticket').bind(id).all()).results || []).map(r => r.ticket);
export async function currentGiveaway(db, now = Date.now()) {
  if (Math.random() < 0.02) await tidy(db, now);
  const g = await db.prepare("SELECT * FROM giveaways WHERE status = 'open' OR ends_at > ? ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, created DESC LIMIT 1").bind(now - 14 * DAY).first();
  if (!g) return null;
  const n = (await db.prepare('SELECT COUNT(*) AS n FROM giveaway_entries WHERE giveaway_id = ?').bind(g.id).first())?.n || 0;
  const open = g.status === 'open' && now < g.ends_at;
  return {
    id: g.id, title: g.title, prize: g.prize, rules: g.rules, endsAt: new Date(g.ends_at).toISOString(), open, status: g.status === 'drawn' ? 'drawn' : open ? 'open' : 'closed',
    entries: n, fingerprint: g.seed_hash, ...(g.status === 'drawn' ? { code: g.seed, tickets: await ticketList(db, g.id), winners: winnersOf(g).map(w => ({ ticket: w.ticket, name: mask(w.name), round: w.round })) } : {}),
  };
}
export async function enterGiveaway(db, b, visitor, now = Date.now()) {
  if (b?.website) return { ok: true, ticket: 0 };                        // bot trap
  if (!(Number(b?.elapsed) >= 3000)) return { error: 'Take a second, then try again.' };
  const g = await db.prepare("SELECT * FROM giveaways WHERE id = ? AND status = 'open'").bind(Math.round(Number(b?.id)) || 0).first();
  if (!g || now >= g.ends_at) return { error: 'This giveaway isn’t taking entries anymore.' };
  if (b?.adult !== true) return { error: 'Giveaways are open to people 18 or older who live in the US. Tick the box to confirm.', field: 'gw-adult' };
  const name = cleanName(b?.name);
  if (!name) return { error: 'Type your Discord username (letters, numbers, dots or underscores, like dismeigh or space_cowboy).', field: 'gw-name' };
  const mine = await db.prepare('SELECT ticket FROM giveaway_entries WHERE giveaway_id = ? AND visitor = ?').bind(g.id, visitor).first();
  if (mine) return { error: `You’re already in! Your ticket is #${mine.ticket}.`, ticket: mine.ticket };
  const taken = await db.prepare('SELECT ticket FROM giveaway_entries WHERE giveaway_id = ? AND name = ?').bind(g.id, name).first();
  if (taken) return { error: 'That Discord name is already entered.' };
  const count = (await db.prepare('SELECT COUNT(*) AS n FROM giveaway_entries WHERE giveaway_id = ?').bind(g.id).first())?.n || 0;
  if (count >= 5000) return { error: 'This giveaway is full.' };
  // Tickets count up from 1 and never change (a removed entry leaves a gap; the draw uses the list of tickets still in)
  const ticket = ((await db.prepare('SELECT MAX(ticket) AS t FROM giveaway_entries WHERE giveaway_id = ?').bind(g.id).first())?.t || 0) + 1;
  await db.prepare('INSERT INTO giveaway_entries (giveaway_id, ticket, name, visitor, at) VALUES (?, ?, ?, ?, ?)').bind(g.id, ticket, name, visitor, now).run();
  if (Math.random() < 0.05) await tidy(db, now);
  return { ok: true, ticket, giveaway: g.id };
}

// ---------- Dashboard ----------
const newSeed = () => hex(crypto.getRandomValues(new Uint8Array(24)));
export async function giveawayBoard(db, now = Date.now()) {
  await tidy(db, now);
  const list = (await db.prepare('SELECT * FROM giveaways ORDER BY created DESC LIMIT 30').all()).results || [];
  const out = [];
  for (const g of list) {
    const entries = (await db.prepare('SELECT ticket, name, at FROM giveaway_entries WHERE giveaway_id = ? ORDER BY ticket').bind(g.id).all()).results || [];
    out.push({ id: g.id, title: g.title, prize: g.prize, rules: g.rules, endsAt: new Date(g.ends_at).toISOString(), created: new Date(g.created).toISOString(), status: g.status === 'open' && now >= g.ends_at ? 'closed' : g.status,
      fingerprint: g.seed_hash, winners: winnersOf(g), entries: entries.map(e => ({ ...e, at: new Date(e.at).toISOString() })), entriesGone: now - g.ends_at > KEEP_DAYS * DAY });
  }
  return { giveaways: out };
}
export async function changeGiveaway(db, b, now = Date.now()) {
  const id = Math.round(Number(b?.id)) || 0;
  if (b?.action === 'create' || b?.action === 'edit') {
    const title = text(b.title, 80), prize = text(b.prize, 120), rules = para(b.rules, 800), ends = Date.parse(b.endsAt);
    if (!title || !prize) return { error: 'Give it a title and say what the prize is.' };
    if (!Number.isFinite(ends) || ends <= now || ends > now + 90 * DAY) return { error: 'Pick an end time in the next 90 days.' };
    if (b.action === 'edit') {
      const g = await db.prepare('SELECT status FROM giveaways WHERE id = ?').bind(id).first();
      if (!g) return { error: 'That giveaway isn’t there anymore.' };
      if (g.status === 'drawn') return { error: 'It’s already drawn, so it can’t change.' };
      await db.prepare("UPDATE giveaways SET title = ?, prize = ?, rules = ?, ends_at = ?, status = 'open' WHERE id = ?").bind(title, prize, rules, ends, id).run();
      return { ok: true };
    }
    if ((await db.prepare("SELECT COUNT(*) AS n FROM giveaways WHERE status = 'open' AND ends_at > ?").bind(now).first())?.n) return { error: 'There’s already a giveaway running. Close or draw it first.' };
    const seed = newSeed();
    await db.prepare('INSERT INTO giveaways (title, prize, rules, ends_at, created, seed, seed_hash) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(title, prize, rules, ends, now, seed, await sha256(seed)).run();
    return { ok: true };
  }
  const g = await db.prepare('SELECT * FROM giveaways WHERE id = ?').bind(id).first();
  if (!g) return { error: 'That giveaway isn’t there anymore.' };
  if (b?.action === 'close') { await db.prepare("UPDATE giveaways SET status = 'closed', ends_at = MIN(ends_at, ?) WHERE id = ? AND status = 'open'").bind(now, id).run(); return { ok: true }; }
  if (b?.action === 'removeEntry') {
    if (g.status === 'drawn') return { error: 'It’s already drawn: entries can’t change now.' };
    const t = Math.round(Number(b.ticket)) || 0;
    await db.prepare('DELETE FROM giveaway_entries WHERE giveaway_id = ? AND ticket = ?').bind(id, t).run();
    return { ok: true };
  }
  if (b?.action === 'draw' || b?.action === 'reroll') {
    const tickets = await ticketList(db, id), n = tickets.length;
    if (!n) return { error: 'Nobody has entered yet.' };
    if (b.action === 'draw' && g.status === 'drawn') return { error: 'It’s already drawn. Use Draw again if the winner doesn’t answer.' };
    if (b.action === 'reroll' && g.status !== 'drawn') return { error: 'Draw it first.' };
    if (g.status === 'open' && now < g.ends_at) return { error: 'It’s still running. Close it first (or wait until it ends).' };
    const winners = winnersOf(g), round = winners.length + 1;
    if (winners.length >= n) return { error: 'Everyone who entered has already been drawn.' };
    // Each new round skips tickets that already won (moving to the next place on the list)
    let k = await pickTicket(g.seed, n, round);
    while (winners.some(w => w.ticket === tickets[k - 1])) k = k % n + 1;
    const ticket = tickets[k - 1];
    const e = await db.prepare('SELECT name FROM giveaway_entries WHERE giveaway_id = ? AND ticket = ?').bind(id, ticket).first();
    winners.push({ ticket, name: e?.name || '?', round, at: now });
    await db.prepare("UPDATE giveaways SET status = 'drawn', winners = ?, drawn_at = ?, ends_at = MIN(ends_at, ?) WHERE id = ?").bind(JSON.stringify(winners), now, now, id).run();
    return { ok: true, winner: { ticket, name: e?.name } };
  }
  if (b?.action === 'delete') {
    await db.prepare('DELETE FROM giveaway_entries WHERE giveaway_id = ?').bind(id).run();
    await db.prepare('DELETE FROM giveaways WHERE id = ?').bind(id).run();
    return { ok: true };
  }
  return { error: 'Unknown action.' };
}
