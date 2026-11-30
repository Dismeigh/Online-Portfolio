// GET /api/debut -> { debut } (null while the page is off). Model image, credits and VOD only after the reveal.
import { guard, json } from '../../lib/arcade.js';
import { debutSettings, publicDebut } from '../../lib/debut.js';
export const onRequestGet = guard(async ({ env }) => {
  const d = publicDebut(await debutSettings(env.ARCADE));
  const r = json({ debut: d }, d ? 200 : 404); r.headers.set('Cache-Control', 'no-store'); return r;
});
