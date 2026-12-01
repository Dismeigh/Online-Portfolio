// Trash: deleting a client job, sponsor deal, case study or a content item (a rate, FAQ, crew member...) moves it here
// for 30 days instead of deleting it for good. Restore puts it back as it was; after 30 days it's gone for good
// (a case study's picture and a job's uploaded files are removed then too). Dashboard: Site tab, Trash.
const DAY = 86400000, KEEP = 30 * DAY;
let ready = false;
export async function trashTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS trash (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT \'\', label TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL)').run();
  ready = true;
}
const KINDS = { job: 'Client job', deal: 'Sponsor deal', case: 'Case study', content: 'Content item' };
async function park(db, kind, ref, label, data) {
  await trashTables(db);
  await db.prepare('INSERT INTO trash (kind, ref, label, data, at) VALUES (?, ?, ?, ?, ?)').bind(kind, String(ref), String(label).slice(0, 120), JSON.stringify(data), Date.now()).run();
}
// Move one database row (plus any extra rows) to the trash, then delete it
export async function trashJob(db, id) {
  const row = await db.prepare('SELECT * FROM jobs WHERE id = ?').bind(id).first(); if (!row) return;
  await park(db, 'job', id, `${row.client}${row.service ? ` · ${row.service}` : ''}`, { row });
  await db.prepare('DELETE FROM jobs WHERE id = ?').bind(id).run();
}
export async function trashDeal(db, id) {
  const row = await db.prepare('SELECT * FROM sponsor_deals WHERE id = ?').bind(id).first(); if (!row) return;
  const taps = (await db.prepare('SELECT * FROM sponsor_taps WHERE code = ?').bind(row.code).all()).results || [];
  await park(db, 'deal', id, row.name, { row, taps });
  await db.batch([db.prepare('DELETE FROM sponsor_deals WHERE id = ?').bind(id), db.prepare('DELETE FROM sponsor_taps WHERE code = ?').bind(row.code), db.prepare('DELETE FROM sponsor_tap_seen WHERE code = ?').bind(row.code)]);
}
export async function trashCase(db, id) {
  const row = await db.prepare('SELECT * FROM case_studies WHERE id = ?').bind(id).first(); if (!row) return;
  await park(db, 'case', id, row.title, { row });
  await db.prepare('DELETE FROM case_studies WHERE id = ?').bind(id).run();   // its picture stays until the trash empties
}
const CONTENT_KIND = 'content';
export async function trashContent(db, name, item, label) { await park(db, CONTENT_KIND, name, label, { item }); }
// Which items a content save removed (compared as written), for the trash
export function removedItems(oldList, newList) {
  if (!Array.isArray(oldList)) return [];
  const left = (Array.isArray(newList) ? newList : []).map(x => JSON.stringify(x));
  return oldList.filter(x => { const k = JSON.stringify(x), i = left.indexOf(k); if (i >= 0) { left.splice(i, 1); return false; } return true; });
}
// Put a row back into a table, keeping only columns the table still has
async function insertRow(db, table, row) {
  const cols = new Set(((await db.prepare(`PRAGMA table_info(${table})`).all()).results || []).map(c => c.name));
  const keys = Object.keys(row).filter(k => cols.has(k));
  await db.prepare(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).bind(...keys.map(k => row[k])).run();
}
export async function trashBoard(db, now = Date.now()) {
  await trashTables(db);
  const rows = (await db.prepare('SELECT id, kind, ref, label, at FROM trash ORDER BY at DESC LIMIT 200').all()).results || [];
  return { items: rows.map(r => ({ id: r.id, kind: r.kind, what: r.kind === 'content' ? `${KINDS.content} (${r.ref})` : KINDS[r.kind] || r.kind, label: r.label, at: new Date(r.at).toISOString(), daysLeft: Math.max(0, Math.ceil((r.at + KEEP - now) / DAY)) })) };
}
// Restore: content items go back through the normal content save (cleaned again); rows go back with their old id
export async function restoreTrash(env, id, { readContent, saveContent, CONTENT, origin }) {
  const db = env.ARCADE;
  const t = await db.prepare('SELECT * FROM trash WHERE id = ?').bind(Math.round(Number(id)) || 0).first();
  if (!t) return { error: 'That’s already gone from the trash.' };
  const d = JSON.parse(t.data);
  try {
    if (t.kind === 'job') {
      if (await db.prepare('SELECT 1 FROM jobs WHERE id = ?').bind(d.row.id).first()) return { error: 'That job is already back.' };
      await insertRow(db, 'jobs', d.row);
    } else if (t.kind === 'deal') {
      if (await db.prepare('SELECT 1 FROM sponsor_deals WHERE code = ?').bind(d.row.code).first()) return { error: `/go/${d.row.code} is in use by another deal now. Rename that one first.` };
      await insertRow(db, 'sponsor_deals', d.row);
      for (const tap of d.taps || []) await insertRow(db, 'sponsor_taps', tap).catch(() => {});
    } else if (t.kind === 'case') {
      await insertRow(db, 'case_studies', d.row);
    } else if (t.kind === 'content') {
      if (!Object.hasOwn(CONTENT, t.ref)) return { error: 'That section doesn’t exist anymore.' };
      const wrap = CONTENT[t.ref][0], cur = (await readContent(env, t.ref, origin))[wrap];
      const list = Array.isArray(cur) ? cur : [];
      await saveContent(env, t.ref, [...list, d.item]);
    } else return { error: 'Can’t restore that.' };
  } catch { return { error: 'Couldn’t put that back. Try again.' }; }
  await db.prepare('DELETE FROM trash WHERE id = ?').bind(t.id).run();
  return { ok: true, restored: t.label };
}
// For good: now (one item) or after 30 days (everything older)
async function finalize(env, t) {
  const d = JSON.parse(t.data);
  if (t.kind === 'case' && d.row?.image_key) await env.UPLOADS?.delete(d.row.image_key).catch(() => {});
  await env.ARCADE.prepare('DELETE FROM trash WHERE id = ?').bind(t.id).run();
}
export async function deleteForGood(env, id) {
  const t = await env.ARCADE.prepare('SELECT * FROM trash WHERE id = ?').bind(Math.round(Number(id)) || 0).first();
  if (t) await finalize(env, t);
  return { ok: true };
}
export async function emptyOld(env, now = Date.now()) {
  await trashTables(env.ARCADE);
  const old = (await env.ARCADE.prepare('SELECT * FROM trash WHERE at < ? LIMIT 50').bind(now - KEEP).all()).results || [];
  for (const t of old) await finalize(env, t);
  return old.length;
}
// Jobs sitting in the trash (their uploaded files wait with them)
export async function trashedJobIds(db) {
  try { return new Set(((await db.prepare("SELECT ref FROM trash WHERE kind = 'job'").all()).results || []).map(r => Number(r.ref))); } catch { return new Set(); }
}
