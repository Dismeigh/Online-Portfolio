// Dashboard: NEXUS, the voice/text assistant (/dashboard/nexus/). Signed-in only. See lib/nexus.js.
// POST { say } -> answer | { confirm: id, yes } -> do the confirmed change | raw audio/wav (push-to-talk, max ~20 s)
// -> Whisper -> answer. Audio and words are not kept.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { ask, confirm, answerOf } from '../../../lib/nexus.js';
import { transcribe } from '../../../lib/studio.js';
import { logAdmin } from '../../../lib/stats.js';
const MAX = 16000 * 2 * 22 + 44;  // 22 seconds of 16 kHz mono
export const onRequestGet = adminOnly(async ({ env }) => noStore({ ok: true, voice: !!(env.AI && typeof env.AI.run === 'function') }));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const type = request.headers.get('Content-Type') || '';
  if (/audio\/wav/.test(type)) {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length > MAX) return noStore({ error: 'That was too long. Keep it under 20 seconds.' }, 413);
    const t = await transcribe(env, bytes);
    if (t.error) return noStore({ error: t.error }, 400);
    if (!t.text?.trim()) return noStore({ say: 'I didn’t catch that.' });
    return noStore(await ask(env, t.text));
  }
  const b = await request.json().catch(() => ({}));
  if (b.confirm) return done(env, request, b.confirm, b.yes === true);
  if (typeof b.say === 'string') return reply(env, request, b.say, b.pending);
  return noStore({ error: 'Say something.' }, 400);
});
async function done(env, request, id, yes, heard) {
  const r = await confirm(env, request, id, yes);
  if (r.error) return noStore(r, 400);
  if (r.did === 'lockdown') await logAdmin(env.ARCADE, request, 'Lockdown turned on (NEXUS)');
  return noStore({ heard: heard || null, say: r.say, did: r.did || null }, 200, r.cookie ? { 'Set-Cookie': r.cookie } : {});
}
// While a change is waiting for an OK, "yes" / "do it" or "no" / "cancel" answers it (by voice or typed)
async function reply(env, request, said, pending) {
  const yn = pending ? answerOf(said) : null;
  if (yn !== null) return done(env, request, pending, yn, said);
  return noStore(await ask(env, said));
}
