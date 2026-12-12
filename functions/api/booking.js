// GET /api/booking -> the Work page's "Now booking" line (off unless turned on in the dashboard). See lib/care.js.
import { bookingStatus } from '../../lib/care.js';
import { clientTables } from '../../lib/clients.js';
export async function onRequestGet({ env }) {
  try {
    await clientTables(env.ARCADE);
    return Response.json(await bookingStatus(env.ARCADE), { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch { return Response.json({ on: false }, { headers: { 'Cache-Control': 'public, max-age=60' } }); }
}
