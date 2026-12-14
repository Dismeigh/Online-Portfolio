// GET /api/turnstile: the public Turnstile site key, or null when the check is switched off (lib/turnstile.js).
import { siteKey } from '../../lib/turnstile.js';
export const onRequestGet = ({ env }) => new Response(JSON.stringify({ siteKey: siteKey(env) }), {
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
});
