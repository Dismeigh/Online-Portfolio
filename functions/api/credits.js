// GET /api/credits -> { roll }: when Dismeigh last tapped "Roll credits" in the dashboard (a time, nothing else).
// The end-of-stream credits overlay checks this every few seconds and rolls when it changes.
import { guard, json } from '../../lib/arcade.js';
export const onRequestGet = guard(async ({ env }) => {
  const v = (await env.ARCADE.prepare("SELECT value FROM site_settings WHERE key = 'credits:roll'").first())?.value;
  const r = json({ roll: Number(v) || 0 });
  r.headers.set('Cache-Control', 'no-store');
  return r;
});
