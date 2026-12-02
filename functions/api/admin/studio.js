// Dashboard: Clip Studio. GET -> { presets, ai }. POST audio/wav -> { words, text } (captions).
// POST JSON { action: 'presets', presets } saves layouts; { action: 'hooks', text, game } -> { ideas }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { getPresets, savePresets, transcribe, hookIdeas } from '../../../lib/studio.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore({ presets: await getPresets(env.ARCADE), ai: !!(env.AI && typeof env.AI.run === 'function') }));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  let r;
  if (/^audio\/(wav|x-wav|wave)/.test(request.headers.get('Content-Type') || '')) {
    if (Number(request.headers.get('Content-Length') || 0) > 12 * 1024 * 1024) return noStore({ error: 'That part is too long to caption in one go. Trim it to under 5 minutes.' }, 413);
    r = await transcribe(env, new Uint8Array(await request.arrayBuffer()));
  } else {
    const b = await request.json().catch(() => ({}));
    if (b.action === 'presets') r = { presets: await savePresets(env.ARCADE, b.presets) };
    else if (b.action === 'hooks') r = await hookIdeas(env, b.text, b.game);
    else r = { error: 'Unknown action.' };
  }
  return noStore(r, r.error ? 400 : 200);
});
