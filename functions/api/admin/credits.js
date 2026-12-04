// Dashboard: "Roll credits" button (Streams tab, Stream overlays). Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
export const onRequestPost = adminOnly(async ({ env }) => {
  const at = Date.now();
  await env.ARCADE.prepare("INSERT INTO site_settings (key, value) VALUES ('credits:roll', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(at)).run();
  return noStore({ ok: true, roll: at });
});
