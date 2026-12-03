// Dashboard: the stream calendar (Streams tab). GET -> { streams, upcoming, pastCount, canImport }; POST { action, ... }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { streamTables, streamBoard, changeStreams, importOld } from '../../../lib/streams.js';
import { goliveTables, startPing, workAlert } from '../../../lib/golive.js';
const alertCount = async env => { try { await goliveTables(env.ARCADE); return (await env.ARCADE.prepare("SELECT COUNT(*) AS n FROM viewer_subs WHERE topics LIKE '%,live,%'").first())?.n || 0; } catch { return 0; } };
export const onRequestGet = adminOnly(async ({ env }) => noStore({ ...(await streamBoard(env)), alertCount: await alertCount(env) }));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await streamTables(env.ARCADE);
  const b = await request.json().catch(() => ({}));
  const r = b?.action === 'import' ? await importOld(env) : await changeStreams(env.ARCADE, b);
  if (r.error) return noStore(r, 400);
  // Cancelling can also send a heads-up to viewers who turned on live alerts
  let told = null;
  if (b.action === 'cancel' && b.tell === true) {
    await goliveTables(env.ARCADE);
    const st = await env.ARCADE.prepare('SELECT title FROM streams WHERE id = ?').bind(Math.round(Number(b.id)) || 0).first();
    const day = new Date(`${b.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    const note = String(b.note ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    told = await startPing(env, 'cancel', { message: `${day}\u2019s stream (${st?.title || 'stream'}) is cancelled.${note ? ` ${note}` : ''}` });
    if (told.ok) await workAlert(env).catch(() => {});
  }
  if (b.action === 'late' && b.tell === true) {
    await goliveTables(env.ARCADE);
    const st = await env.ARCADE.prepare('SELECT title, start FROM streams WHERE id = ?').bind(Math.round(Number(b.id)) || 0).first();
    const t = (st?.start || 'T20:00').split('T')[1], at = new Date(Date.parse(`${b.date}T${t}:00Z`) + Number(b.minutes) * 60000);
    const clock = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).replace(':00', '');
    const note = String(b.note ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    told = await startPing(env, 'late', { message: `Running ${b.minutes} minutes late: ${st?.title || 'the stream'} starts at ${clock} Eastern.${note ? ` ${note}` : ''}` });
    if (told.ok) await workAlert(env).catch(() => {});
  }
  return noStore({ ...r, told, ...(await streamBoard(env)), alertCount: await alertCount(env) });
});
