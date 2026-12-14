// One inbox (dashboard, Overview): everything people send, newest first, from the tables the site already keeps:
// development and voice quote requests, collab and sponsorship requests, client change rounds, uploads and intake
// answers, reviews waiting for an OK, Ask the Captain questions, Ship's Log entries held for an OK, Dispatch letters,
// game and anime recommendations, viewer suggestions and site feedback. Each item gets a category for filtering.
// inbox_state keeps Dismeigh's own bookkeeping per item: read, waiting on them, replied, resolved, archived or snoozed,
// plus a private note. These are labels only: "Replied" means he marked it so, never that the site sent anything.
// Handling an item on its own card (answering, approving, archiving) also takes it out of the inbox, as before.
// Public publishing still goes through each feature's own approval; nothing here makes anything public.
const DAY = 86400000;
export const CATEGORIES = { work: 'Development & clients', voice: 'Voice acting', collabs: 'Collabs & sponsorships', community: 'Community', suggestions: 'Suggestions & recommendations', feedback: 'Site feedback', other: 'Other' };
const CATEGORY = { 'Quote request': 'work', 'Change request': 'work', 'File upload': 'work', 'Intake answers': 'work', 'Review to approve': 'work', 'Voice inquiry': 'voice',
  'Collab request': 'collabs', 'Sponsorship request': 'collabs', 'Ask the Captain': 'community', 'Ship’s Log entry': 'community', 'Dispatch letter': 'community',
  'Clip suggestion': 'suggestions', 'Quote suggestion': 'suggestions', 'Game recommendation': 'suggestions', 'Anime recommendation': 'suggestions', 'Site feedback': 'feedback' };
// Bookkeeping states shown as labels. "new" = not opened yet.
export const STATES = { new: 'New', read: 'Read', pending: 'Waiting on them', responded: 'Replied', done: 'Resolved', archived: 'Archived', snooze: 'Snoozed' };
const OPEN = ['new', 'read', 'pending', 'responded'];
let ready = false;
export async function inboxTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS inbox_state (key TEXT PRIMARY KEY, state TEXT NOT NULL, until INTEGER, at INTEGER NOT NULL)').run();
  try { await db.prepare("ALTER TABLE inbox_state ADD COLUMN note TEXT NOT NULL DEFAULT ''").run(); } catch (e) { if (!/duplicate column/i.test(String(e?.message || e))) throw e; }
  ready = true;
}
const safe = async q => { try { return (await q.all()).results || []; } catch { return []; } };
const short = (t, n = 140) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const json = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };

export async function gather(db, now = Date.now()) {
  const items = [];
  const add = (key, kind, title, text, at, tab, focus = '') => items.push({ key, kind, cat: CATEGORY[kind] || 'other', title: short(title, 100), text: short(text), at: new Date(at).toISOString(), tab, focus });
  for (const r of await safe(db.prepare("SELECT id, at, name, service, message FROM quote_requests WHERE status = 'new' ORDER BY at DESC LIMIT 50")))
    add(`quote:${r.id}`, r.service === 'Voice acting' ? 'Voice inquiry' : 'Quote request', `${r.name}: ${r.service}`, r.message, r.at, 'clients', `rq-${r.id}`);
  for (const r of await safe(db.prepare('SELECT id, at, name, kind, message FROM collab_requests WHERE replied = 0 ORDER BY at DESC LIMIT 50')))
    add(`collab:${r.id}`, String(r.kind).startsWith('Sponsorship') ? 'Sponsorship request' : 'Collab request', `${r.name}: ${r.kind}`, r.message, r.at, 'clients', `cr-${r.id}`);
  for (const j of await safe(db.prepare("SELECT id, client, changes, intake FROM jobs WHERE stage != 'done' AND (changes IS NOT NULL OR intake IS NOT NULL) LIMIT 300"))) {
    json(j.changes, []).forEach((c, i) => { if (!c.done) add(`change:${j.id}:${c.at}`, 'Change request', `${j.client}: round ${i + 1}${c.extra ? ' (extra)' : ''}`, c.text, c.at, 'clients', `job-${j.id}`); });
    const it = json(j.intake, null);
    if (it?.at) { const at = it.edited || it.at; if (now - at < 30 * DAY) add(`intake:${j.id}:${at}`, 'Intake answers', `${j.client} ${it.edited ? 'updated their' : 'answered your'} questions`, Object.values(it.answers || {}).join(' · '), at, 'clients', `job-${j.id}`); }
  }
  for (const f of await safe(db.prepare('SELECT f.id, f.job_id, f.name, f.size, f.at, f.need, j.client FROM job_files f JOIN jobs j ON j.id = f.job_id WHERE f.at > ? ORDER BY f.at DESC LIMIT 50').bind(now - 14 * DAY)))
    add(`file:${f.id}`, 'File upload', `${f.client} sent ${f.name}`, f.need ? `For “${f.need}”` : '', f.at, 'clients', `job-${f.job_id}`);
  for (const r of await safe(db.prepare("SELECT r.id, r.at, r.name, r.rating, r.text, r.job_id FROM reviews r WHERE r.status = 'new' ORDER BY r.at DESC LIMIT 20")))
    add(`review:${r.id}`, 'Review to approve', `${r.name}: ${'★'.repeat(r.rating)}`, r.text, r.at, 'clients', `job-${r.job_id}`);
  for (const q of await safe(db.prepare("SELECT id, q, name, at FROM questions WHERE answered_at IS NULL AND hidden = 0 ORDER BY at DESC LIMIT 50")))
    add(`ask:${q.id}`, 'Ask the Captain', q.name ? `From ${q.name}` : 'A question', q.q, q.at, 'guestbook', `ask-${q.id}`);
  for (const s of await safe(db.prepare("SELECT id, kind, text, game, link, name, at FROM suggestions WHERE status = 'new' ORDER BY at DESC LIMIT 30")))
    add(`suggest:${s.id}`, s.kind === 'clip' ? 'Clip suggestion' : 'Quote suggestion', s.name ? `From ${s.name}` : 'A viewer suggestion', s.text || s.link || s.game, s.at, 'content');
  for (const g of await safe(db.prepare('SELECT id, name, message, created_at FROM guestbook WHERE held = 1 AND hidden = 0 ORDER BY created_at DESC LIMIT 30')))
    add(`log:${g.id}`, 'Ship’s Log entry', `${g.name} is waiting for your OK`, g.message, g.created_at, 'guestbook');
  for (const l of await safe(db.prepare("SELECT id, name, body, at FROM letters WHERE status = 'new' ORDER BY at DESC LIMIT 30")))
    add(`letter:${l.id}`, 'Dispatch letter', l.name ? `From ${l.name}` : 'A letter to the editor', l.body, l.at, 'content');
  for (const r of await safe(db.prepare("SELECT id, game, why, name, kind, at FROM game_recs WHERE status = 'new' ORDER BY at DESC LIMIT 30")))
    add(`rec:${r.id}`, r.kind === 'anime' ? 'Anime recommendation' : 'Game recommendation', r.name ? `${r.game}, from ${r.name}` : r.game, r.why, r.at, 'content');
  for (const f of await safe(db.prepare('SELECT id, type, message, page, at FROM feedback WHERE done = 0 ORDER BY at DESC LIMIT 30')))
    add(`feedback:${f.id}`, 'Site feedback', `${f.type === 'bug' ? 'Bug report' : 'Feedback'}${f.page ? ` on ${f.page}` : ''}`, f.message, f.at, 'overview');
  return items;
}
export async function inboxBoard(db, now = Date.now()) {
  const all = await gather(db, now);
  const states = new Map((await safe(db.prepare('SELECT key, state, until, note FROM inbox_state'))).map(s => [s.key, s]));
  const open = [], snoozed = [], resolved = [], archived = [];
  for (const it0 of all) {
    const s = states.get(it0.key), it = { ...it0, state: s && OPEN.includes(s.state) ? s.state : 'new', note: s?.note || '' };
    if (s?.state === 'done') { resolved.push({ ...it, state: 'done' }); continue; }
    if (s?.state === 'archived') { archived.push({ ...it, state: 'archived' }); continue; }
    if (s?.state === 'snooze' && s.until > now) { snoozed.push({ ...it, state: 'snooze', until: new Date(s.until).toISOString() }); continue; }
    open.push(it);
  }
  const byNew = (a, b) => b.at.localeCompare(a.at);
  // Tidy: forget states for items that are gone (handled elsewhere) after a while
  if (Math.random() < 0.05) { const keys = new Set(all.map(i => i.key)); for (const k of states.keys()) if (!keys.has(k)) await db.prepare('DELETE FROM inbox_state WHERE key = ? AND at < ?').bind(k, now - 60 * DAY).run(); }
  return { items: open.sort(byNew), snoozed: snoozed.sort(byNew), resolved: resolved.sort(byNew).slice(0, 60), archived: archived.sort(byNew).slice(0, 60),
    count: open.length, unread: open.filter(i => i.state === 'new').length, categories: CATEGORIES, states: STATES };
}
export async function changeInbox(db, b, now = Date.now()) {
  const key = String(b?.key ?? '');
  if (!/^[a-z]+:[0-9:]+$/.test(key) || key.length > 60) return { error: 'Unknown item.' };
  const put = state => db.prepare("INSERT INTO inbox_state (key, state, until, at, note) VALUES (?, ?, NULL, ?, '') ON CONFLICT(key) DO UPDATE SET state = excluded.state, until = NULL, at = excluded.at").bind(key, state, now).run();
  if (b.action === 'note') {  // a private note, kept with whatever state the item has
    const note = String(b.note ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, 1000);
    await db.prepare("INSERT INTO inbox_state (key, state, until, at, note) VALUES (?, 'read', NULL, ?, ?) ON CONFLICT(key) DO UPDATE SET note = excluded.note").bind(key, now, note).run();
    return { ok: true };
  }
  if (['read', 'pending', 'responded', 'archived'].includes(b.action)) { await put(b.action); return { ok: true }; }
  if (b.action === 'unread') { await db.prepare("UPDATE inbox_state SET state = 'new', until = NULL, at = ? WHERE key = ?").bind(now, key).run(); return { ok: true }; }
  if (b.action === 'done') await db.prepare('INSERT INTO inbox_state (key, state, until, at) VALUES (?, ?, NULL, ?) ON CONFLICT(key) DO UPDATE SET state = excluded.state, until = NULL, at = excluded.at').bind(key, 'done', now).run();
  else if (b.action === 'snooze') {
    const h = Math.round(Number(b.hours)); if (!(h >= 1 && h <= 24 * 30)) return { error: 'Pick how long to snooze.' };
    await db.prepare('INSERT INTO inbox_state (key, state, until, at) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET state = excluded.state, until = excluded.until, at = excluded.at').bind(key, 'snooze', now + h * 3600000, now).run();
  } else if (b.action === 'undo') await db.prepare("UPDATE inbox_state SET state = 'read', until = NULL, at = ? WHERE key = ?").bind(now, key).run();  // back to the inbox, note kept
  else return { error: 'Unknown action.' };
  return { ok: true };
}
