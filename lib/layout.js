// Dashboard layout: which cards are pinned to "My desk", hidden, or moved, saved to your account so every device
// matches. Cards are named by their heading id (the card's aria-labelledby). site_settings 'dash:layout' (backed up):
// { pinned: [card ids, in order], hidden: [card ids], order: { tab: [card ids, in order] } }.
const ID = /^[a-z][a-z0-9-]{0,40}$/;
const ids = (v, max = 120) => [...new Set((Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && ID.test(x)))].slice(0, max);
export function cleanLayout(v) {
  const o = v && typeof v === 'object' ? v : {}, order = {};
  for (const [tab, list] of Object.entries(o.order && typeof o.order === 'object' ? o.order : {}).slice(0, 20)) if (/^[a-z]{2,20}$/.test(tab)) order[tab] = ids(list);
  return { pinned: ids(o.pinned, 40), hidden: ids(o.hidden), order };
}
export async function getLayout(db) {
  try { return cleanLayout(JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'dash:layout'").first())?.value || '{}')); } catch { return cleanLayout({}); }
}
export async function saveLayout(db, v) {
  const l = cleanLayout(v);
  await db.prepare("INSERT INTO site_settings (key, value) VALUES ('dash:layout', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(l)).run();
  return l;
}
