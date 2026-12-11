// Dashboard: Clip manager. GET -> { slots, uploads }; POST multipart (slot, video, poster?, label?) swaps a clip;
// POST JSON { slot, action: 'reset' | 'label' | 'game', label, game } puts the built-in clip back, renames it, or sets
// which game it shows (for Game library pages). Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { clipTables, slotList, putSlot, resetSlot, relabel, clipGames, setClipGame } from '../../../lib/clipslots.js';
const board = async env => ({ slots: await slotList(env.ARCADE), games: await clipGames(env.ARCADE), uploads: !!(env.UPLOADS && typeof env.UPLOADS.put === 'function') });
export const onRequestGet = adminOnly(async ({ env }) => { await clipTables(env.ARCADE); return noStore(await board(env)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await clipTables(env.ARCADE);
  let r;
  if (/^multipart\/form-data/.test(request.headers.get('Content-Type') || '')) {
    if (Number(request.headers.get('Content-Length') || 0) > 99 * 1024 * 1024) return noStore({ error: 'That video is over 95 MB. Export it a little smaller and try again.' }, 413);
    const f = await request.formData().catch(() => null);
    if (!f) return noStore({ error: 'Couldn’t read that upload. Try again.' }, 400);
    const v = f.get('video'), p = f.get('poster');
    r = await putSlot(env, Math.round(Number(f.get('slot'))), v && typeof v !== 'string' ? v : null, p && typeof p !== 'string' ? new Uint8Array(await p.arrayBuffer()) : null, f.get('label'));
  } else {
    const b = await request.json().catch(() => ({})), slot = Math.round(Number(b.slot));
    r = b.action === 'reset' ? await resetSlot(env, slot) : b.action === 'label' ? await relabel(env, slot, b.label) : b.action === 'game' ? await setClipGame(env, slot, b.game) : { error: 'Unknown action.' };
  }
  return noStore(r.error ? r : { ...r, ...(await board(env)) }, r.error ? 400 : 200);
});
