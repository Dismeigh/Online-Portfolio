// Weekly security digest (dashboard, Security tab): every Sunday from 5 PM Eastern, one alert that sums up the week:
// security-trap hits, failed sign-ins, sensitive dashboard changes, keys due for a change, whether the audit trail is
// still sealed, whether Lockdown is on, and the latest ZAP scan and OpenSSF Scorecard results for the site's code.
// A grade on top: "All clear", "Worth a look" or "Act now", with the reasons.
// Stored: site_settings 'secdigest:last' (the latest digest), 'secdigest:week' (claim), 'secdigest:off'.
// Numbers and the site's own events only; no visitor addresses. The two outside checks read public data about the
// site's code (GitHub's public Actions list and api.securityscorecards.dev) and send nothing about anyone.
const DAY = 86400000, WEEK = 7 * DAY;
const REPO = 'Dismeigh/Online-Portfolio';
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const json = (v, d) => { try { return (v ? JSON.parse(v) : d) ?? d; } catch { return d; } };
const parts = t => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'long', hour: 'numeric', hourCycle: 'h23' }).formatToParts(t).map(p => [p.type, p.value]));
const dayOf = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function outside(env, url) {
  if (env.SECDIGEST_OUTSIDE === 'off') return null;  // tests and offline dev
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'denizen-dismeigh-security-digest', Accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
async function zapResult(env) {
  const d = await outside(env, `https://api.github.com/repos/${REPO}/actions/workflows/zap.yml/runs?per_page=10&branch=main&status=completed`);
  const runs = (d?.workflow_runs || []).filter(r => r.conclusion && r.conclusion !== 'cancelled' && r.conclusion !== 'skipped');
  if (!runs.length) return null;
  const full = runs.find(r => r.event === 'schedule' || r.event === 'workflow_dispatch'), last = runs[0];
  const pick = r => r && { ok: r.conclusion === 'success', at: r.updated_at || r.created_at, url: r.html_url };
  return { last: pick(last), full: pick(full) };
}
async function scorecard(env) {
  const d = await outside(env, `https://api.securityscorecards.dev/projects/github.com/${REPO}`);
  if (!d || typeof d.score !== 'number') return null;
  const low = (d.checks || []).filter(c => typeof c.score === 'number' && c.score >= 0 && c.score < 5).map(c => c.name).slice(0, 6);
  return { score: d.score, date: d.date || null, low };
}

export async function buildDigest(env, now = Date.now()) {
  const db = env.ARCADE, since = now - WEEK;
  const { decoyBoard } = await import('./decoys.js');
  const dec = await decoyBoard(db, now).catch(() => ({ week: 0, targeted: [], blocked: [] }));
  const targeted = (dec.targeted || []).filter(t => Date.parse(t.at) > since).length;
  const log = (await db.prepare('SELECT event FROM admin_log WHERE at > ?').bind(since).all().catch(() => ({ results: [] }))).results || [];
  const failed = log.filter(l => /wrong|blocked/i.test(l.event)).length, signins = log.filter(l => /^Logged in/.test(l.event)).length;
  const blockedSignin = log.filter(l => /^Blocked/.test(l.event)).length;
  const { auditTables, verifyChain } = await import('./audit.js'); await auditTables(db);
  const sens = (await db.prepare('SELECT summary, sensitive FROM admin_audit WHERE at > ? AND sensitive != \'\' ORDER BY at DESC').bind(since).all().catch(() => ({ results: [] }))).results || [];
  const chain = await verifyChain(db).catch(() => ({ ok: false, why: 'could not be checked' }));
  const { keyAges } = await import('./secretage.js');
  const keys = await keyAges(env, now).catch(() => ({ keys: [] }));
  const soon = (keys.keys || []).filter(k => k.set && k.due && Date.parse(`${k.due}T12:00:00Z`) <= now + 14 * DAY).map(k => ({ label: k.label, due: k.due, overdue: !!k.overdue }));
  const { lockdownState } = await import('./lockdown.js');
  const lock = await lockdownState(db, true).catch(() => ({ on: false }));
  const [zap, card] = await Promise.all([zapResult(env), scorecard(env)]);

  const act = [], look = [];
  if (!chain.ok) act.push(`The audit trail is broken: ${chain.why}.`);
  if (targeted) act.push(`${s(targeted, 'hit')} on bait only findable by reading the site's source. Someone is poking at you specifically.`);
  if (failed >= 10) act.push(`${s(failed, 'failed dashboard sign-in')} this week.`);
  else if (failed) look.push(`${s(failed, 'failed dashboard sign-in')} this week.`);
  if (soon.some(k => k.overdue)) act.push(`Overdue to change: ${soon.filter(k => k.overdue).map(k => k.label).join(', ')}.`);
  if (soon.some(k => !k.overdue)) look.push(`Due in the next 2 weeks: ${soon.filter(k => !k.overdue).map(k => k.label).join(', ')}.`);
  if (sens.length) look.push(`${s(sens.length, 'sensitive change')} on the dashboard (payment links, backups, sign-in settings). Make sure they were all you.`);
  if (zap?.last && !zap.last.ok) look.push('The latest ZAP scan found something.');
  if (zap?.full && !zap.full.ok) act.push('The last full ZAP attack scan failed.');
  if (card && card.score < 6) look.push(`Scorecard is ${card.score}/10.`);
  if (lock.on) look.push('Lockdown is still on.');
  const grade = act.length ? 'act' : look.length ? 'look' : 'clear';
  return {
    at: new Date(now).toISOString(), grade, act, look,
    numbers: { scans: dec.week || 0, targeted, blockedNow: (dec.blocked || []).length, signins, failed, blockedSignin, sensitive: sens.length },
    sensitive: sens.slice(0, 8).map(x => x.summary), chain: { ok: !!chain.ok, count: chain.count || 0, why: chain.why || null }, keys: soon, lockdown: !!lock.on,
    zap, scorecard: card,
  };
}
export const digestLine = d => {
  const tail = `${s(d.numbers.scans, 'scanner probe')} caught, ${s(d.numbers.failed, 'failed sign-in')}, audit trail ${d.chain.ok ? 'sealed' : 'BROKEN'}.`;
  let head = `${d.grade === 'clear' ? 'All clear.' : d.grade === 'act' ? 'Act now:' : 'Worth a look:'} ${[...d.act, ...d.look].slice(0, 3).join(' ')}`.replace(/\s+/g, ' ').trim();
  const room = 300 - tail.length - 1;
  if (head.length > room) head = `${head.slice(0, room - 1).replace(/\s+\S*$/, '')}\u2026`;
  return `${head} ${tail}`;
};

// Sunday from 5 PM Eastern, once a week; driven by the once-a-minute check (lib/scheduled.js)
export async function maybeDigest(env, now = Date.now()) {
  try {
    const db = env.ARCADE; if (!db) return;
    const p = parts(now); if (p.weekday !== 'Sunday' || Number(p.hour) < 17) return;
    if ((await getS(db, 'secdigest:off')) === '1') return;
    const wk = dayOf(now);
    await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('secdigest:week', '')").run();
    const claim = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'secdigest:week' AND value != ?").bind(wk, wk).run();
    if (!claim.meta?.changes) return;
    const d = await buildDigest(env, now);
    await putS(db, 'secdigest:last', JSON.stringify(d));
    if (!(await getS(db, 'secdigest:kindadded'))) {  // first digest: switch this alert on for every device that gets alerts
      await putS(db, 'secdigest:kindadded', '1');
      const subs = (await db.prepare('SELECT endpoint, kinds FROM push_subs').all().catch(() => ({ results: [] }))).results || [];
      for (const x of subs) { const k = json(x.kinds, []); if (!k.includes('security')) await db.prepare('UPDATE push_subs SET kinds = ? WHERE endpoint = ?').bind(JSON.stringify([...k, 'security']), x.endpoint).run(); }
    }
    const { alert } = await import('./push.js');
    await alert(env, 'security', { title: d.grade === 'act' ? 'Weekly security check: act now' : 'Weekly security check', body: digestLine(d), tab: 'security' });
  } catch {}
}
export async function digestBoard(env, { fresh = false } = {}, now = Date.now()) {
  const db = env.ARCADE;
  let d = json(await getS(db, 'secdigest:last'), null);
  if (fresh || !d) { d = await buildDigest(env, now); await putS(db, 'secdigest:last', JSON.stringify(d)); }
  return { digest: d, off: (await getS(db, 'secdigest:off')) === '1' };
}
