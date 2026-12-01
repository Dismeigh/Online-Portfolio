// Unpaid invoice nudges: at most once a day (on a normal page visit), one phone alert ("quote" kind) listing invoices
// that have been unpaid for 5+ days. Each invoice is mentioned again only every 5 days. See invoiceNudges in clients.js.
import { clientTables, invoiceNudges } from './clients.js';
import { alert } from './push.js';
const usd = c => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export async function maybeInvoiceNudge(env, now = Date.now()) {
  try {
    const db = env.ARCADE; if (!db) return;
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(now));
    await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('invoice:nudge_day', '')").run();
    const claim = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'invoice:nudge_day' AND value != ?").bind(day, day).run();
    if (!claim.meta?.changes) return;
    await clientTables(db);
    const due = await invoiceNudges(db, now);
    if (!due.length) return;
    const first = due[0];
    await alert(env, 'quote', {
      title: due.length === 1 ? `${first.client}: ${first.what} unpaid for ${first.days} days` : `${due.length} invoices still unpaid`,
      body: due.slice(0, 4).map(d => `${d.client}: ${usd(d.owed)} ${d.what}, ${d.days} days`).join(' · ') + '. Their client page shows a pay reminder.',
      tab: 'clients', focus: `job-${first.id}`,
    });
  } catch {}
}
