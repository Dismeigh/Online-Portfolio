// GET /api/checkup/web?url= -> the website check, asked by the site itself (only used when Google says "busy" to the
// visitor's browser and a PAGESPEED_KEY is set). See lib/checkups.js.
import { visitorKey } from '../../../lib/arcade.js';
import { serverCheck } from '../../../lib/checkups.js';
export async function onRequestGet({ request, env }) {
  const who = env.ARCADE ? await visitorKey(request, env).catch(() => 'x') : 'x';
  const { status, body } = await serverCheck(env, new URL(request.url).searchParams.get('url'), who);
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
