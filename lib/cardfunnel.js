// Business card funnel: what people do after scanning the card's QR (it opens /card/).
// Only a count per thing per day is kept. Nothing about the visitor is sent or stored. The browser remembers that it
// came from the card (localStorage "dm-card": the time of the scan and which of these it already counted, for 30 days),
// so each thing is counted once per phone and only for card scanners.
export const PICKS = { home: 'Just checking me out', work: 'Hire me', voice: 'Voice acting', press: 'Sponsors & collabs', save: 'Saved my contact' };
export const ACTIONS = { quote: 'Sent a quote request', collab: 'Sent a collab request', sponsor: 'Asked about a sponsorship', alerts: 'Turned on stream alerts', twitch: 'Tapped Twitch', discord: 'Tapped Discord' };
const EVENTS = new Set([...Object.keys(PICKS), ...Object.keys(ACTIONS)]);
const DAY = 86400000;
const dayKey = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(t));

let ready = false;
export async function cardTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS card_events (day TEXT NOT NULL, event TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, event))').run();
  ready = true;
}
export async function countCardEvent(db, raw) {
  const e = String(raw ?? '');
  if (!EVENTS.has(e)) return false;
  await db.prepare('INSERT INTO card_events (day, event, n) VALUES (?, ?, 1) ON CONFLICT(day, event) DO UPDATE SET n = n + 1').bind(dayKey(Date.now()), e).run();
  if (Math.random() < 0.01) await db.prepare('DELETE FROM card_events WHERE day < ?').bind(dayKey(Date.now() - 400 * DAY)).run();
  return true;
}
// Dashboard: scans (visits to /card/), which path people picked, and what they did after
export async function cardBoard(db, days) {
  const from = dayKey(Date.now() - (days - 1) * DAY);
  const rows = (await db.prepare('SELECT event, SUM(n) AS n FROM card_events WHERE day >= ? GROUP BY event').bind(from).all()).results || [];
  const got = Object.fromEntries(rows.map(r => [r.event, r.n]));
  let scans = 0, first = null;
  try { scans = (await db.prepare("SELECT SUM(n) AS n FROM page_views WHERE path = '/card/' AND day >= ?").bind(from).first())?.n || 0; } catch {}
  try { first = (await db.prepare("SELECT MIN(day) AS d FROM page_views WHERE path = '/card/'").first())?.d || null; } catch {}
  const list = names => Object.entries(names).map(([key, name]) => ({ key, name, n: got[key] || 0 }));
  return { days, scans, first, picks: list(PICKS), actions: list(ACTIONS) };
}
