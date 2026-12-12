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

// Support desk heads-ups: checked at most every 10 minutes (on a normal page visit). One phone alert for requests whose
// reply is due within 2 hours or already late; each request is mentioned once. See supportNudges in support.js.
export async function maybeSupportNudge(env, now = Date.now()) {
  try {
    const db = env.ARCADE; if (!db) return;
    const slot = String(Math.floor(now / 600000));
    await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('support:nudge_at', '')").run();
    const claim = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'support:nudge_at' AND value != ?").bind(slot, slot).run();
    if (!claim.meta?.changes) return;
    const { supportNudges } = await import('./support.js');
    const due = await supportNudges(db, now);
    if (!due.length) return;
    const late = due.filter(d => d.late).length;
    await alert(env, 'quote', {
      title: due.length === 1 ? `${due[0].client}: reply ${due[0].late ? 'is late' : 'due within 2 hours'}` : `${due.length} support replies ${late ? 'due or late' : 'due soon'}`,
      body: due.slice(0, 4).map(d => `${d.client}: ${d.kind}`).join(' · ') + '. Reply from the Clients tab.',
      tab: 'clients', focus: `sup-${due[0].id}`,
    });
  } catch {}
}
