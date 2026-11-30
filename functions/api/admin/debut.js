// Dashboard: VTuber debut kit. GET -> { debut (everything), preview (what the public would get if it were on) }; POST saves.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { debutSettings, saveDebut, publicDebut } from '../../../lib/debut.js';
const out = d => ({ debut: d, preview: publicDebut({ ...d, on: true }) });
export const onRequestGet = adminOnly(async ({ env }) => noStore(out(await debutSettings(env.ARCADE))));
export const onRequestPost = adminOnly(async ({ env, request }) => noStore(out(await saveDebut(env.ARCADE, await request.json().catch(() => ({}))))));
