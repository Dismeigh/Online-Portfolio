// GET /api/patches -> { earned, next, count }: the Flight jacket's mission patches. Public data only. See lib/patches.js.
import { guard, json } from '../../lib/arcade.js';
import { patches } from '../../lib/patches.js';
export const onRequestGet = guard(async ({ env }) => {
  const r = json(await patches(env));
  r.headers.set('Cache-Control', 'public, max-age=300'); return r;
});
