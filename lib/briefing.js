// Morning briefing: one phone alert a day, at the hour you pick (Eastern), summing up what's waiting instead of many
// separate pings: inbox items, support replies due today, unpaid invoices, renewals this week, health warnings,
// last night's stream and anything scheduled to change today. The full version is a card on the Overview tab,
// each line linking to where it's handled. Settings: site_settings 'briefing:settings' { on, hour } (backed up).
// Sent on the first site visit after that hour (Pages has no timer; a visit is the alarm clock), once a day.
const DAY = 86400000;
const parts = t => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', hourCycle: 'h23' }).formatToParts(t).map(p => [p.type, p.value]));
const dayOf = t => { const p = parts(t); return `${p.year}-${p.month}-${p.day}`; };
const usd = c => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
const json = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function cleanBriefing(v) { const h = Math.round(Number(v?.hour)); return { on: v?.on === true, hour: h >= 0 && h <= 23 ? h : 8 }; }
export async function getBriefingSettings(db) { try { return cleanBriefing(JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'briefing:settings'").first())?.value || 'null') || {}); } catch { return cleanBriefing({}); } }
const put = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();

// Everything for today's briefing: { title, body (short, for the alert), lines: [{ text, tab, focus?, level }] }
export async function buildBriefing(env, now = Date.now()) {
  const db = env.ARCADE, lines = [], short = [];
  const add = (text, tab, level = 'info', focus = '') => lines.push({ text, tab, level, focus });
  // midnight Eastern tonight (5 AM UTC in winter, 4 AM in summer)
  const today = dayOf(now), endOfDay = (() => { const p = parts(now); const t = Date.UTC(+p.year, +p.month - 1, +p.day + 1, 5); return parts(t).hour === '1' ? t - 3600000 : t; })();
  // Inbox: requests, questions, suggestions, reviews, client changes
  try {
    const { inboxTables, inboxBoard } = await import('./inbox.js'); await inboxTables(db);
    const ib = await inboxBoard(db, now);
    if (ib.count) {
      const kinds = {}; for (const it of ib.items) kinds[it.kind] = (kinds[it.kind] || 0) + 1;
      const fresh = ib.items.filter(it => Date.parse(it.at) > now - DAY).length;
      add(`${plural(ib.count, 'thing')} in your inbox${fresh ? ` (${fresh} new since yesterday)` : ''}: ${Object.entries(kinds).map(([k, n]) => `${n} ${k.toLowerCase()}${n === 1 ? '' : 's'}`).join(', ')}`, 'overview', fresh ? 'todo' : 'info');
      short.push(`${ib.count} in your inbox`);
    }
  } catch {}
  // Support desk
  try {
    const { supportBoard } = await import('./support.js');
    const s = await supportBoard(db, now), open = s.tickets.filter(t => t.status === 'open');
    const late = open.filter(t => t.overdue).length, dueToday = open.filter(t => !t.overdue && Date.parse(t.due) <= endOfDay).length;
    if (open.length) { add(`${plural(open.length, 'support request')} waiting${late ? `, ${late} late` : ''}${dueToday ? `, ${dueToday} due today` : ''}`, 'clients', late ? 'urgent' : dueToday ? 'todo' : 'info', open[0] ? `sup-${open[0].id}` : ''); short.push(late ? `${late} support late` : dueToday ? `${dueToday} support due today` : `${open.length} support open`); }
  } catch {}
  // Unpaid invoices (projects and monthly care)
  try {
    const jobs = (await db.prepare("SELECT client, invoice FROM jobs WHERE invoice IS NOT NULL AND inv_token IS NOT NULL").all()).results || [];
    let n = 0, owed = 0;
    // what's still owed on each: the whole thing, or what's left after a paid deposit
    for (const j of jobs) { const inv = json(j.invoice, null); if (!inv || inv.status === 'paid') continue; const total = (inv.items || []).reduce((a, i) => a + (Number(i.cents) || 0), 0); const due = inv.status === 'deposit' ? total - Math.round(total * (inv.deposit || 0) / 100) : total; if (due > 0) { n++; owed += due; } }
    const care = await db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(cents), 0) AS c FROM care_bills WHERE status = 'unpaid' AND token IS NOT NULL").first().catch(() => null);
    n += care?.n || 0; owed += care?.c || 0;
    if (n) { add(`${plural(n, 'unpaid invoice')}, ${usd(owed)} in all`, 'clients', 'todo'); short.push(`${usd(owed)} unpaid`); }
  } catch {}
  // Renewals in the next 7 days
  try {
    const { upcomingRenewals } = await import('./care.js');
    const soon = (await upcomingRenewals(db, now)).filter(r => r.days <= 7);
    if (soon.length) add(`Renewing this week: ${soon.slice(0, 3).map(r => `${r.client}'s ${r.what} (${r.days === 0 ? 'today' : `in ${r.days} day${r.days === 1 ? '' : 's'}`}${r.who === 'me' ? ', you pay' : ''})`).join('; ')}${soon.length > 3 ? `, and ${soon.length - 3} more` : ''}`, 'clients', 'todo', `job-${soon[0].id}`);
  } catch {}
  // Health lights that aren't green
  try {
    const { healthReport } = await import('./health.js');
    const bad = (await healthReport(env)).checks.filter(c => c.state !== 'ok');
    if (bad.length) { add(`Site health: ${bad.map(c => `${c.name} (${c.detail})`).join('; ')}`, 'overview', bad.some(c => c.state === 'down') ? 'urgent' : 'todo'); short.push(`${plural(bad.length, 'health warning')}`); }
  } catch {}
  // Last night's stream
  try {
    const { nightFacts } = await import('./catchup.js');
    const f = await nightFacts(env, dayOf(now - DAY), now);
    if (f?.streamed && f.day === dayOf(now - DAY)) {
      const mins = f.games.reduce((a, g) => a + g.minutes, 0), bits = [];
      if (mins) bits.push(`${Math.floor(mins / 60) ? `${Math.floor(mins / 60)}h ` : ''}${mins % 60 ? `${mins % 60}m` : ''}`.trim());
      if (f.games[0]) bits.push(f.games.map(g => g.game).slice(0, 2).join(' + '));
      if (f.follows) bits.push(`+${plural(f.follows, 'follower')}`);
      if (f.deaths) bits.push(plural(f.deaths, 'death'));
      add(`Last night's stream${f.nightNo ? ` (#${f.nightNo})` : ''}: ${bits.join(', ') || 'logged'}`, 'streams');
      short.push(`stream: ${bits.slice(0, 2).join(', ')}`);
    }
  } catch {}
  // Scheduled to change today
  try {
    const { scheduleBoard } = await import('./scheduled.js');
    const s = await scheduleBoard(env, now), todays = s.coming.filter(x => Date.parse(x.at) <= endOfDay);
    if (todays.length) add(`Scheduled today: ${todays.map(x => `${new Date(x.at).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })} ${x.name}`).join('; ')}`, 'site');
  } catch {}
  const title = lines.length ? `Morning briefing: ${plural(lines.filter(l => l.level !== 'info').length, 'thing')} to handle` : 'Morning briefing: all clear';
  const body = short.length ? short.join(' · ') : 'Nothing waiting. Enjoy your day!';
  return { day: today, at: new Date(now).toISOString(), title: lines.length && !lines.some(l => l.level !== 'info') ? 'Morning briefing' : title, body, lines };
}

// Once a day, on the first visit after the hour you picked
export async function maybeBriefing(env, now = Date.now()) {
  try {
    const db = env.ARCADE; if (!db) return;
    const s = await getBriefingSettings(db); if (!s.on) return;
    const p = parts(now); if (Number(p.hour) < s.hour) return;
    const day = dayOf(now);
    await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('briefing:day', '')").run();
    const claim = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'briefing:day' AND value != ?").bind(day, day).run();
    if (!claim.meta?.changes) return;
    await sendBriefing(env, now);
  } catch {}
}
export async function sendBriefing(env, now = Date.now(), onlyEndpoint) {
  const b = await buildBriefing(env, now);
  await put(env.ARCADE, 'briefing:last', JSON.stringify(b));
  const { alert } = await import('./push.js');
  await alert(env, 'briefing', { title: b.title, body: b.body, tab: 'overview', focus: '' }, onlyEndpoint);
  return b;
}
export async function lastBriefing(db) { try { return JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'briefing:last'").first())?.value || 'null'); } catch { return null; } }
// Turning it on adds "Morning briefing" to every device that gets alerts now (each can untick it in its own settings)
export async function saveBriefingSettings(db, v) {
  const s = cleanBriefing(v), was = await getBriefingSettings(db);
  await put(db, 'briefing:settings', JSON.stringify(s));
  if (s.on && !was.on) {
    const subs = (await db.prepare('SELECT endpoint, kinds FROM push_subs').all().catch(() => ({ results: [] }))).results || [];
    for (const r of subs) { const k = json(r.kinds, []); if (!k.includes('briefing')) await db.prepare('UPDATE push_subs SET kinds = ? WHERE endpoint = ?').bind(JSON.stringify([...k, 'briefing']), r.endpoint).run(); }
  }
  return s;
}
