// Dashboard: read (GET ?key=quotes) and save (POST { key, data }) site content. Signed-in only. Cleaned in lib/content.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { CONTENT, readContent, saveContent } from '../../../lib/content.js';
import { statsTables } from '../../../lib/stats.js';
import { trashTables, trashContent, removedItems } from '../../../lib/trash.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  await statsTables(env.ARCADE);
  const url = new URL(request.url), name = url.searchParams.get('key') || '';
  if (!Object.hasOwn(CONTENT, name)) return noStore({ error: 'Unknown section.' }, 400);
  return noStore(await readContent(env, name, url.origin));
});
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await statsTables(env.ARCADE);
  const b = await request.json().catch(() => ({}));
  if (!Object.hasOwn(CONTENT, String(b?.key || ''))) return noStore({ error: 'Unknown section.' }, 400);
  if (JSON.stringify(b.data ?? null).length > 100000) return noStore({ error: 'That’s too much to save at once.' }, 413);
  // Items this save removes go to the trash for 30 days (restore from Site, Trash)
  const origin = new URL(request.url).origin, wrap = CONTENT[b.key][0];
  const before = (await readContent(env, b.key, origin).catch(() => ({})))[wrap];
  const saved = await saveContent(env, b.key, b.data);
  try {
    const gone = removedItems(before, saved[wrap]);
    if (gone.length) { await trashTables(env.ARCADE); for (const it of gone.slice(0, 20)) await trashContent(env.ARCADE, b.key, it, it.name || it.title || it.q || it.text || it.label || it.game || it.url || 'Item'); }
  } catch {}
  return noStore({ ok: true, ...saved });
});
