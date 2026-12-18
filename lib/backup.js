// Backup and restore of everything typed into the dashboard: content sections, site settings, the Ko-fi goal and past
// goals, arcade targets, notes and Ship's Log entries. Never included: passwords, two-step keys, the alert key, visitor
// data or IP addresses. Every restored value goes through the same cleaning as a normal dashboard save.
import { cleanPrefs } from './games.js';
import { CAT_NAME, CAT_IP } from '../functions/api/log/index.js';
import { cleanClipGames } from './clipslots.js';
import { cleanEdits, cleanPicks } from './comic.js';
import { cleanTermsBackup } from './terms.js';
import { supportTables, cleanPromise, cleanTicketBackup } from './support.js';
import { cleanCare, parseRenewals, cleanBooking } from './care.js';
import { cleanLayout } from './layout.js';
import { cleanQueue } from './scheduled.js';
import { cleanBriefing } from './briefing.js';
import { twitchTables } from './twitchevents.js';
import { cleanRules } from './automations.js';
import { cleanFulltime } from './fulltime.js';
import { auditRows, restoreAudit } from './audit.js';
import { journeyTables, changeJourney } from './journey.js';
import { transmissionTables, changeTransmission } from './transmissions.js';
import { trailerAdmin, saveTrailer } from './trailer.js';
import { statSettings, saveStat } from './creatorstat.js';
import { signalSettings, changeSignal } from './signal.js';
import { CONTENT, readContent, saveContent, saveSite, siteSettings, bannerPresets } from './content.js';
import { goalSettings, kofiTables } from './kofi.js';
import { listNotes } from './notes.js';
import { clientTables, changeClients, cleanInvoice, cleanAgreement, cleanProposal, parseMilestones } from './clients.js';
import { clipSettings, saveClips } from './clips.js';
import { cleanName, cleanMessage, LOG_NAME_MAX } from './guestbook.js';
import { TARGET_DEFAULTS, TARGET_LIMITS, tuning } from './arcade.js';
import { streamTables, listStreams, cleanStream } from './streams.js';
import { askTables, A_MAX } from './ask.js';
import { collabSetting } from './content.js';
import { checklist, changeChecklist } from './checklist.js';
import { statTables, changeStats } from './streamstats.js';
import { sponsorTables, changeDeal } from './sponsors.js';
import { taxSettings, saveTax } from './tax.js';
import { caseTables, changeCase } from './cases.js';
import { debutSettings, saveDebut } from './debut.js';
import { quietSettings, cleanQuiet } from './push.js';
import { cleanGoals } from './goals.js';
import { getDeaths } from './deaths.js';
import { nightTables } from './gamenights.js';
import { totTables } from './thisorthat.js';
import { ghostTables } from './ghosts.js';

export const SECTIONS = ['content', 'site', 'goal', 'arcade', 'notes', 'guestbook', 'jobs', 'streams', 'ask', 'extras'];
// Every site_settings key, and whether backups keep it. tests/backup-coverage.test.mjs fails when code uses a key
// that isn't listed here, so a new feature can't quietly be left out of backups.
export const BACKED_UP_KEYS = ['admin_notes', 'journey:next', 'creatorstat', 'signal', 'trailer', 'trailer:vtt', 'studio:presets', 'arcade:targets', 'checklist:items', 'content:*', 'goals:weekly', 'golive:auto', 'golive:message', 'streak:public', 'dispatch:notes', 'wordsearch:blocked', 'games:prefs', 'clips:games', 'comic:edits', 'dispatch:comic', 'terms', 'support:promise', 'booking', 'dash:layout', 'schedule:queue', 'briefing:settings', 'kofi_goal', 'kofi_past',
  'push_quiet', 'site:banner', 'site:banner_presets', 'site:banner_queue', 'site:capacity', 'site:collab', 'site:commissions', 'site:debut', 'site:gear', 'site:livebar',
  'site:look', 'site:now', 'streams:past', 'deaths', 'kill:*', 'tax:settings', 'twitch:counts', 'auto:rules', 'fulltime:settings'];
// Not backed up on purpose: secrets, running state, caches, timers and things the site rebuilds by itself
// (ghost:hidden and ghost:lockmins go with the chat guesses, which aren't backed up; streams:cancels, streams:late and streams:renames only matter for the next few days or weeks and point at stream ids that a restore would change)
export const SKIPPED_KEYS = ['visitor_salt', 'dw:tick', 'dw:tidy', 'dw:eaterr', 'dw:eatstep', 'dw:eatlog', 'dw:osmdown', 'dw:places:*', 'dw:logos', 'dw:wx', 'dw:sitter:*', 'dw:spots:*', 'dw:spotlog', 'dw:hook:*', 'dw:spotsearch:*', 'auto:log', 'auto:last', 'auto:stream', 'auto:game', 'auto:offseen', 'auto:pushadded', 'auto:schedfired', 'coach:last', 'stepup:*', 'sess:*', 'lockdown', 'secdigest:*', 'seal:salt', 'nexus:*', 'audit:alerted', 'audit:head', 'decoy:scans', 'decoy:alerted', 'coach:week', 'coach:kindadded', 'coach:trying', 'coach:off', 'spike:win', 'spike:last', 'spike:kindadded', 'beat:finished', 'twitch:es', 'twitch:es_secret', 'twitch:es_state', 'twitch:es_error', 'twitch:es_last', 'twitch:es_revoked', 'twitch:es_revoked_alert', 'briefing:day', 'briefing:last', 'stash:alerts', 'schedule:tick', 'secrets:age', 'offsite:at', 'support:nudge_at', 'pluto:hide', 'push_vapid', 'push_last_login', 'push_held', 'push_snooze', 'push_recap_week', 'push_report_month', 'golive:armed', 'golive:job',
  'golive:check', 'golive:claim', 'viewer:job:*', 'streams:cancels', 'streams:late', 'streams:renames', 'credits:roll', 'ghost:window', 'ghost:lockmins', 'ghost:hidden', 'autobackup:at', 'backup:*', 'health:*', 'errors:alert_at', 'search:handled', 'visits:milestone', 'past_months',
  'content_at:*', 'backlog:playing_since', 'goals:history', 'log:shield', 'log:cat:*', 'cat:*', 'clipvote:winners', 'checklist:state', 'arcade:reset:*', 'site:maintenance', 'schema:*', 'admin_*', 'tax:reminded', 'invoice:nudge_day', 'csp:alert_at', 'linkcheck:*', 'dispatch:photos', 'wordsearch:seen'];
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const longText = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
const num = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
const put = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const get = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;

export async function makeBackup(env, origin) {
  const db = env.ARCADE;
  await kofiTables(db);
  const content = {};
  for (const name of Object.keys(CONTENT)) content[name] = (await readContent(env, name, origin))[CONTENT[name][0]];
  const s = await siteSettings(db);
  let past = []; try { past = JSON.parse((await get(db, 'kofi_past')) || '[]'); } catch {}
  const presets = await bannerPresets(db);
  const clips = await clipSettings(db);
  await clientTables(db);
  const expenses = (await db.prepare('SELECT day, amount_cents, category, note FROM expenses ORDER BY day').all().catch(() => ({ results: [] }))).results;
  const auditions = (await db.prepare('SELECT project, role, sent, deadline, status, link, notes FROM auditions ORDER BY id').all().catch(() => ({ results: [] }))).results;
  const jobs = (await db.prepare('SELECT client, contact, service, price, stage, due, notes, client_note, invoice, agreement, rounds, changes, proposal, intake, milestones, care, renewals, at FROM jobs ORDER BY at').all().catch(() => ({ results: [] }))).results.map(j => ({ ...j, invoice: j.invoice ? JSON.parse(j.invoice) : null, agreement: j.agreement ? JSON.parse(j.agreement) : null, changes: j.changes ? JSON.parse(j.changes) : [], proposal: j.proposal ? JSON.parse(j.proposal) : null, intake: j.intake ? JSON.parse(j.intake) : null, milestones: j.milestones ? JSON.parse(j.milestones) : [], care: j.care ? JSON.parse(j.care) : null, renewals: j.renewals ? JSON.parse(j.renewals) : [] }));
  const payments = (await db.prepare('SELECT p.day, p.amount_cents, p.method, p.note, j.client, j.at AS job_at FROM payments p LEFT JOIN jobs j ON j.id = p.job_id ORDER BY p.day').all().catch(() => ({ results: [] }))).results;
  const careBills = (await db.prepare('SELECT b.month, b.number, b.issued, b.cents, b.label, b.status, b.paid_day, j.client, j.at AS job_at FROM care_bills b JOIN jobs j ON j.id = b.job_id ORDER BY b.month').all().catch(() => ({ results: [] }))).results;
  const support = (await db.prepare('SELECT t.at, t.due, t.kind, t.message, t.plan, t.status, t.reply, t.replied, t.closed, j.client, j.at AS job_at FROM support_tickets t JOIN jobs j ON j.id = t.job_id ORDER BY t.at').all().catch(() => ({ results: [] }))).results;
  const guestbook = (await db.prepare('SELECT name, message, created_at, hidden, pinned, stamp, bday FROM guestbook ORDER BY created_at').all().catch(() => ({ results: [] }))).results;
  await streamTables(db); await askTables(db);
  const streams = (await listStreams(db)).map(x => ({ title: x.title, date: x.start.slice(0, 10), time: x.start.slice(11, 16), minutes: x.minutes, repeat: x.repeat, days: x.days, until: x.until, skips: x.skips, link: x.link, note: x.note }));
  let pastStreams = []; try { pastStreams = JSON.parse((await get(db, 'streams:past')) || '[]'); } catch {}
  const ask = (await db.prepare('SELECT q, name, at, answer, answered_at, hidden FROM questions WHERE answered_at IS NOT NULL ORDER BY answered_at').all()).results;
  return {
    app: 'dismeigh-dashboard-backup', version: 1, at: new Date().toISOString(),
    content,
    site: { banner: s.banner, look: s.look, now: s.now, commissions: s.commissions, presets, clips, collab: await collabSetting(db), gear: s.gear === true },
    goal: { current: await goalSettings(db), past },
    arcade: { targets: (await tuning(db)).targets },
    notes: (await listNotes(db)).notes,
    guestbook,
    jobs,
    payments,
    support,
    careBills,
    expenses,
    auditions,
    caseStudies: await caseTables(db).then(() => db.prepare('SELECT title, tag, summary, points, link, review, published, results FROM case_studies ORDER BY at').all()).then(r => r.results.map(c => ({ ...c, review: c.review ? JSON.parse(c.review) : null, results: c.results ? JSON.parse(c.results) : null }))).catch(() => []),
    sponsorDeals: await sponsorTables(db).then(() => db.prepare('SELECT name, package, start_day AS start, end_day, link, code, segments, note FROM sponsor_deals ORDER BY id').all()).then(r => r.results.map(({ end_day, segments, ...d }) => ({ ...d, end: end_day, segments: JSON.parse(segments || '[]') }))).catch(() => []),
    streamStats: await statTables(db).then(() => db.prepare('SELECT day, title, minutes, avg, peak, follows, subs, chatters, views, note FROM stream_stats ORDER BY day').all()).then(r => r.results).catch(() => []),
    auditTrail: await auditRows(db).catch(() => []),
    transmissions: await transmissionTables(db).then(() => db.prepare('SELECT slug, title, summary, body, category, published, publish_at FROM transmissions ORDER BY id').all()).then(r => r.results).catch(() => []),
    journey: await journeyTables(db).then(() => db.prepare('SELECT title, subtitle, when_text, sort_date, category, summary, story, pages, links, video, audio, featured, published FROM journey_items ORDER BY sort, id').all()).then(r => r.results.map(j => ({ ...j, pages: JSON.parse(j.pages || '[]'), links: JSON.parse(j.links || '[]') }))).catch(() => []),
    twitchRaids: await twitchTables(db).then(() => db.prepare('SELECT at, login, name, viewers FROM twitch_raids ORDER BY at').all()).then(r => r.results).catch(() => []),
    twitchCounts: await (async () => { try { return JSON.parse((await get(db, 'twitch:counts')) || 'null'); } catch { return null; } })(),
    streams, pastStreams, checklist: (await checklist(db)).items.map(x => x.text),
    ask,
    // Added Nov 30, 2026: settings from newer features
    extras: {
      capacity: s.capacity ?? await get(db, 'site:capacity').then(v => JSON.parse(v || 'null')).catch(() => null),
      liveBar: s.liveBar !== false,
      bannerQueue: await get(db, 'site:banner_queue').then(v => JSON.parse(v || '[]')).catch(() => []),
      debut: await debutSettings(db),
      quiet: await quietSettings(db).then(({ snooze, ...q }) => q).catch(() => null),
      goals: await get(db, 'goals:weekly').then(v => JSON.parse(v || 'null')).catch(() => null),
      golive: { auto: (await get(db, 'golive:auto')) !== '0', message: (await get(db, 'golive:message')) || '' },
      creatorStat: await statSettings(db).catch(() => null),
      signal: await signalSettings(db).catch(() => null),
      journeyNext: await get(db, 'journey:next').then(v => JSON.parse(v || 'null')).catch(() => null),
      trailer: await trailerAdmin(db).then(({ trailer: t }) => ({ title: t.title, description: t.description, placement: t.placement, youtube: t.youtube, transcript: t.transcript, captions: t.captions, on: t.on && !t.hasUpload })).catch(() => null),
      streakPublic: (await get(db, 'streak:public')) === '1',
      dispatchNotes: await (async () => { try { return JSON.parse((await get(db, 'dispatch:notes')) || 'null'); } catch { return null; } })(),
      wordsRemoved: await (async () => { try { return JSON.parse((await get(db, 'wordsearch:blocked')) || 'null'); } catch { return null; } })(),
      terms: await (async () => { try { return JSON.parse((await get(db, 'terms')) || 'null'); } catch { return null; } })(),
      scheduled: await (async () => { try { return JSON.parse((await get(db, 'schedule:queue')) || '[]'); } catch { return []; } })(),
      briefing: await (async () => { try { return JSON.parse((await get(db, 'briefing:settings')) || 'null'); } catch { return null; } })(),
      automations: await (async () => { try { return JSON.parse((await get(db, 'auto:rules')) || 'null'); } catch { return null; } })(),
      fulltime: await (async () => { try { const v = JSON.parse((await get(db, 'fulltime:settings')) || 'null'); return v && { ...v, target: v.target / 100, subValue: v.subValue / 100, other: v.other / 100 }; } catch { return null; } })(),
      dashLayout: await (async () => { try { return JSON.parse((await get(db, 'dash:layout')) || 'null'); } catch { return null; } })(),
      booking: await (async () => { try { return JSON.parse((await get(db, 'booking')) || 'null'); } catch { return null; } })(),
      supportPromise: await (async () => { try { return JSON.parse((await get(db, 'support:promise')) || 'null'); } catch { return null; } })(),
      comicPicks: await (async () => { try { return JSON.parse((await get(db, 'dispatch:comic')) || 'null'); } catch { return null; } })(),
      comicEdits: await (async () => { try { return JSON.parse((await get(db, 'comic:edits')) || 'null'); } catch { return null; } })(),
      clipGames: await (async () => { try { return JSON.parse((await get(db, 'clips:games')) || 'null'); } catch { return null; } })(),
      gamePrefs: await (async () => { try { return JSON.parse((await get(db, 'games:prefs')) || 'null'); } catch { return null; } })(),
      deaths: await getDeaths(db).then(d => ({ runs: d.runs, home: d.home })).catch(() => null),
      kill: await get(db, 'kill:switches').then(v => JSON.parse(v || '{}')).catch(() => ({})),
      tax: await taxSettings(db).catch(() => null),
      // Game nights (no sign-up names: those are viewer data) and the Hall of Fame
      gameNights: await nightTables(db).then(() => db.prepare('SELECT title, game, at, minutes, slots, note, open FROM game_nights ORDER BY at').all()).then(r => r.results).catch(() => []),
      // This or that questions with final totals (never individual votes)
      // Your Choice votes that have ended (the question, games and totals; never individual votes)
      thisOrThat: await totTables(db).then(async () => ({ polls: (await db.prepare("SELECT prompt, options, counts, winner, ended, stream_date FROM tot_polls WHERE status = 'done' ORDER BY ended").all()).results })).catch(() => null),
      // Ghost tracker rounds (chat guesses aren't included: those are viewers' names)
      ghostRounds: await ghostTables(db).then(() => db.prepare('SELECT at, ghost, guess, map, level, died, money, crew, chat_top FROM ghost_rounds ORDER BY id').all()).then(r => r.results).catch(() => []),
      hallOfFame: await nightTables(db).then(() => db.prepare('SELECT game, at, winner, moment FROM game_champs ORDER BY at').all()).then(r => r.results).catch(() => []),
    },
  };
}

// A job by client name and when it was made. Matched in code, not SQL, since client names can be encrypted (lib/fieldcrypt.js).
async function findJob(db, client, at) {
  const name = String(client ?? '').slice(0, 80);
  const rows = (await db.prepare('SELECT id, client FROM jobs WHERE at = ?').bind(at).all()).results || [];
  return rows.find(r => String(r.client ?? '').slice(0, 80) === name) || null;
}
export async function restoreBackup(env, b, only) {
  if (b?.app !== 'dismeigh-dashboard-backup' || b?.version !== 1) return { error: 'That isn’t a dashboard backup file.' };
  const db = env.ARCADE, want = new Set((Array.isArray(only) && only.length ? only : SECTIONS).filter(x => SECTIONS.includes(x)));
  const done = [];
  await kofiTables(db);
  if (want.has('content') && b.content && typeof b.content === 'object') {
    for (const name of Object.keys(CONTENT)) if (Object.hasOwn(b.content, name)) await saveContent(env, name, b.content[name]);
    done.push('content');
  }
  if (want.has('site') && b.site) {
    const s = b.site;
    await saveSite(db, s.banner ? { what: 'banner', ...s.banner } : { what: 'banner', text: '' });
    await saveSite(db, { what: 'look', mode: s.look?.mode || 'auto', until: s.look?.until });
    await saveSite(db, s.now ? { what: 'now', ...s.now } : { what: 'now', text: '' });
    if (s.commissions) await saveSite(db, { what: 'commissions', ...s.commissions });
    if (Array.isArray(s.presets)) await saveSite(db, { what: 'presets', presets: s.presets });
    if (s.clips) await saveClips(db, s.clips);
    if (s.collab) await saveSite(db, { what: 'collab', ...s.collab });
    if (typeof s.gear === 'boolean') await saveSite(db, { what: 'gear', on: s.gear });
    done.push('site settings');
  }
  if (want.has('goal') && b.goal) {
    const g = b.goal.current || {};
    await put(db, 'kofi_goal', JSON.stringify({
      on: g.on === true, title: text(g.title, 80), blurb: text(g.blurb, 200), target: num(g.target, 0, 10000000), start: num(g.start, 0, 10000000),
      since: Number(g.since) > 0 ? num(g.since, 0, Date.now()) : null, memberships: g.memberships !== false, garage: g.garage === true,
    }));
    const past = (Array.isArray(b.goal.past) ? b.goal.past : []).slice(0, 30).map(p => ({
      id: num(p?.id, 0, Number.MAX_SAFE_INTEGER), title: text(p?.title, 80), raised: num(p?.raised, 0, 10000000), target: num(p?.target, 0, 10000000),
      ended: num(p?.ended, 0, Date.now()), place: ['home', 'garage', 'none'].includes(p?.place) ? p.place : 'none',
    })).filter(p => p.title);
    await put(db, 'kofi_past', JSON.stringify(past));
    done.push('Ko-fi goal');
  }
  if (want.has('arcade') && b.arcade?.targets) {
    const t = {};
    for (const g of Object.keys(TARGET_DEFAULTS)) { const [lo, hi] = TARGET_LIMITS[g]; t[g] = num(b.arcade.targets[g] ?? TARGET_DEFAULTS[g], lo, hi); }
    await put(db, 'arcade:targets', JSON.stringify(t));
    done.push('arcade targets');
  }
  if (want.has('notes') && Array.isArray(b.notes)) {
    const notes = b.notes.slice(0, 300).map(n => ({
      id: num(n?.id, 1, Number.MAX_SAFE_INTEGER), cat: ['stream', 'quote', 'other'].includes(n?.cat) ? n.cat : 'other',
      text: longText(n?.text, 1000), done: n?.done === true, at: num(n?.at, 0, Date.now()), ...(n?.edited ? { edited: num(n.edited, 0, Date.now()) } : {}),
    })).filter(n => n.text);
    await put(db, 'admin_notes', JSON.stringify(notes));
    done.push('notes');
  }
  if (want.has('guestbook') && Array.isArray(b.guestbook)) {
    // Adds entries that aren't already there (same name, message and time); never deletes any
    let added = 0;
    for (const e of b.guestbook.slice(0, 2000)) {
      const cat = e?.name === CAT_NAME;  // Pluto's own entries: his name doesn't follow the rules for visitors' names
      const n = cat ? { name: CAT_NAME } : cleanName(e?.name, LOG_NAME_MAX), m = cat ? { message: String(e?.message ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300) } : cleanMessage(e?.message), at = num(e?.created_at, 0, Date.now());
      if (n.error || m.error || !at) continue;
      const name = n.name, message = m.message;
      const exists = await db.prepare('SELECT 1 FROM guestbook WHERE name = ? AND message = ? AND created_at = ?').bind(name, message, at).first();
      if (exists) continue;
      await db.prepare('INSERT INTO guestbook (name, message, ip, created_at, hidden, pinned, stamp, bday) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(name, message, cat ? CAT_IP : 'restored', at, e?.hidden ? 1 : 0, e?.pinned ? 1 : 0, /^[a-z]{2,12}$/.test(e?.stamp || '') ? e.stamp : '', Math.max(0, Math.min(3000, Math.round(Number(e?.bday) || 0)))).run();
      added++;
    }
    done.push(`Ship’s Log (${added} added)`);
  }
  if (want.has('jobs') && Array.isArray(b.jobs)) {
    // Adds jobs that aren't already on the board (same client and start time); never deletes any
    await clientTables(db); let added = 0;
    for (const j of b.jobs.slice(0, 300)) {
      const at = num(j?.at, 0, Date.now());
      if (!at || await findJob(db, j?.client, at)) continue;
      const r = await changeClients(db, { action: 'jobSave', ...j });
      if (r.ok) {
        const inv = j.invoice ? JSON.stringify(cleanInvoice(j.invoice)) : null;
        const agr = j.agreement ? JSON.stringify({ ...cleanAgreement(j.agreement), made: j.agreement.made, signed: j.agreement.signed ? { name: String(j.agreement.signed.name).slice(0, 80), at: String(j.agreement.signed.at).slice(0, 30), ...(j.agreement.signed.terms ? { terms: { version: num(j.agreement.signed.terms.version, 1, 9999), updated: String(j.agreement.signed.terms.updated ?? '').slice(0, 10) } } : {}) } : null }) : null;  // keeps the terms version they signed
        const rounds = j?.rounds == null ? null : Math.max(0, Math.min(10, Math.round(Number(j.rounds)) || 0));
        const changes = Array.isArray(j?.changes) && j.changes.length ? JSON.stringify(j.changes.slice(0, 30).map(c => ({ at: num(c?.at, 0, Date.now()), text: String(c?.text ?? '').slice(0, 2000), done: c?.done === true, extra: c?.extra === true }))) : null;
        const prop = j?.proposal && typeof j.proposal === 'object' ? JSON.stringify({ ...cleanProposal(j.proposal), made: j.proposal.made, accepted: j.proposal.accepted ? { option: num(j.proposal.accepted.option, 0, 2), name: String(j.proposal.accepted.name ?? '').slice(0, 80), at: String(j.proposal.accepted.at ?? '').slice(0, 30) } : null }) : null;
        const intake = j?.intake && typeof j.intake === 'object' ? JSON.stringify({ on: j.intake.on === true, answers: Object.fromEntries(Object.entries(j.intake.answers || {}).slice(0, 12).map(([k, v]) => [String(k).slice(0, 20), String(v ?? '').slice(0, 1000)])), at: num(j.intake.at, 0, Date.now()) || null }) : null;
        const ms = Array.isArray(j?.milestones) && j.milestones.length ? JSON.stringify(parseMilestones(j.milestones.map(m => `${m?.done ? 'x ' : ''}${m?.name ?? ''} | ${m?.date ?? ''}`).join('\n'))) : null;
        await db.prepare('UPDATE jobs SET at = ?, client_note = ?, invoice = ?, agreement = ?, rounds = ?, changes = ?, proposal = ?, intake = ?, milestones = ? WHERE id = (SELECT MAX(id) FROM jobs)').bind(at, String(j?.client_note ?? '').slice(0, 600), inv, agr, rounds, changes, prop, intake, ms).run(); added++;
        const care = j?.care ? cleanCare({ ...j.care, amount: (Number(j.care.cents) || 0) / 100, on: j.care.on === true }) : null;
        const rn = Array.isArray(j?.renewals) ? parseRenewals(j.renewals.map(r => `${r?.what} | ${r?.date} | ${r?.who} | ${r?.repeat}`).join('\n')) : [];
        await db.prepare('UPDATE jobs SET care = ?, renewals = ? WHERE id = (SELECT MAX(id) FROM jobs)').bind(care ? JSON.stringify(care) : null, rn.length ? JSON.stringify(rn) : null).run();
      }
    }
    // Payments: added if the same date, amount and method aren't already there
    let pAdded = 0;
    for (const p of (Array.isArray(b.payments) ? b.payments : []).slice(0, 2000)) {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(p?.day || '') ? p.day : null, c = num(p?.amount_cents, 0, 1e9);
      if (!day || !c || await db.prepare('SELECT 1 FROM payments WHERE day = ? AND amount_cents = ? AND method = ?').bind(day, c, String(p?.method)).first()) continue;
      const job = p.client ? await findJob(db, p.client, num(p.job_at, 0, Date.now())) : null;
      await changeClients(db, { action: 'payAdd', job_id: job?.id, amount: (c / 100).toFixed(2), day, method: p.method, note: p.note }); pAdded++;
    }
    let bAdded = 0;  // monthly care-plan bills go back with their job (links stay off until turned on)
    for (const raw of (Array.isArray(b.careBills) ? b.careBills : []).slice(0, 2000)) {
      const month = /^\d{4}-\d{2}$/.test(raw?.month || '') ? raw.month : null, c = num(raw?.cents, 0, 1e8);
      if (!month || !c || !raw.client) continue;
      const job = await findJob(db, raw.client, num(raw.job_at, 0, Date.now()));
      if (!job) continue;
      const r = await db.prepare('INSERT OR IGNORE INTO care_bills (job_id, month, number, issued, cents, label, status, paid_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(job.id, month, String(raw.number ?? '').slice(0, 30) || `DT-${month}`, /^\d{4}-\d{2}-\d{2}$/.test(raw.issued || '') ? raw.issued : `${month}-01`, c, String(raw.label ?? '').slice(0, 120) || 'Monthly care', raw.status === 'paid' ? 'paid' : 'unpaid', /^\d{4}-\d{2}-\d{2}$/.test(raw.paid_day || '') ? raw.paid_day : null).run();
      if (r.meta?.changes) bAdded++;
    }
    let tAdded = 0;  // support requests go back with their job (same client and start time)
    if (Array.isArray(b.support) && b.support.length) {
      await supportTables(db);
      for (const raw of b.support.slice(0, 2000)) {
        const t = cleanTicketBackup(raw); if (!t || !raw.client) continue;
        const job = await findJob(db, raw.client, num(raw.job_at, 0, Date.now()));
        if (!job || await db.prepare('SELECT 1 FROM support_tickets WHERE job_id = ? AND at = ?').bind(job.id, t.at).first()) continue;
        await db.prepare('INSERT INTO support_tickets (job_id, at, kind, message, plan, due, status, reply, replied, closed, nudged) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)').bind(job.id, t.at, t.kind, t.message, t.plan, t.due, t.status, t.reply, t.replied, t.closed).run(); tAdded++;
      }
    }
    let eAdded = 0, aAdded = 0;
    for (const e of (Array.isArray(b.expenses) ? b.expenses : []).slice(0, 2000)) {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(e?.day || '') ? e.day : null, c = num(e?.amount_cents, 0, 1e9);
      if (!day || !c || await db.prepare('SELECT 1 FROM expenses WHERE day = ? AND amount_cents = ? AND note = ?').bind(day, c, String(e?.note ?? '').slice(0, 120)).first()) continue;
      if ((await changeClients(db, { action: 'expAdd', amount: (c / 100).toFixed(2), day, category: e.category, note: e.note })).ok) eAdded++;
    }
    for (const a of (Array.isArray(b.auditions) ? b.auditions : []).slice(0, 300)) {
      if (!a?.project || await db.prepare('SELECT 1 FROM auditions WHERE project = ? AND COALESCE(role, \'\') = ?').bind(String(a.project).slice(0, 80), String(a.role ?? '').slice(0, 80)).first()) continue;
      if ((await changeClients(db, { action: 'audSave', ...a, id: 0 })).ok) aAdded++;
    }
    // Sponsor deals: added if their short link isn't taken (they get a fresh private report link)
    let sAdded = 0;
    await sponsorTables(db);
    for (const d of (Array.isArray(b.sponsorDeals) ? b.sponsorDeals : []).slice(0, 100)) {
      if (await db.prepare('SELECT 1 FROM sponsor_deals WHERE code = ?').bind(String(d?.code ?? '')).first()) continue;
      if ((await changeDeal(db, { action: 'save', ...d, id: 0 })).ok) sAdded++;
    }
    // Journey milestones (text only, like case studies; pictures live in R2). Added at the end, skipping titles already there.
    await journeyTables(db);
    for (const j of (Array.isArray(b.journey) ? b.journey : []).slice(0, 150)) {
      if (!j?.title || await db.prepare('SELECT 1 FROM journey_items WHERE title = ?').bind(String(j.title).slice(0, 90)).first()) continue;
      await changeJourney({ ARCADE: db }, { action: 'save', id: 0, title: j.title, subtitle: j.subtitle, when: j.when_text, sortDate: j.sort_date, category: j.category, summary: j.summary, story: j.story,
        pages: j.pages, links: j.links, video: j.video, audio: j.audio, featured: !!j.featured, published: !!j.published });
    }
    // Transmissions (text only; covers live in R2). Added back with their address and date, skipping addresses already there.
    await transmissionTables(db);
    for (const t of (Array.isArray(b.transmissions) ? b.transmissions : []).slice(0, 500)) {
      if (!t?.title || !/^[a-z0-9-]{1,60}$/.test(String(t.slug || '')) || await db.prepare('SELECT 1 FROM transmissions WHERE slug = ?').bind(t.slug).first()) continue;
      const r = await changeTransmission({ ARCADE: db }, { action: 'save', id: 0, title: t.title, slug: t.slug, summary: t.summary, body: t.body, category: t.category, published: false });
      if (r.ok) await db.prepare('UPDATE transmissions SET published = ?, publish_at = ? WHERE id = ?').bind(t.published && t.body ? 1 : 0, Math.max(0, Math.round(Number(t.publish_at)) || 0), r.id).run();
    }
    // Case studies (text only; pictures live in R2 and aren't in backups)
    let cAdded = 0;
    await caseTables(db);
    for (const c of (Array.isArray(b.caseStudies) ? b.caseStudies : []).slice(0, 50)) {
      if (!c?.title || await db.prepare('SELECT 1 FROM case_studies WHERE title = ?').bind(String(c.title).slice(0, 60)).first()) continue;
      if ((await changeCase({ ARCADE: db }, { action: 'save', title: c.title, tag: c.tag, summary: c.summary, points: c.points, link: c.link })).ok) {
        const rv = c.review && typeof c.review === 'object' ? JSON.stringify({ rating: num(c.review.rating, 1, 5), text: String(c.review.text ?? '').slice(0, 400), name: String(c.review.name ?? '').slice(0, 40) }) : null;
        await db.prepare('UPDATE case_studies SET review = ?, published = ?, sort = ? WHERE id = (SELECT MAX(id) FROM case_studies)').bind(rv, c.published ? 1 : 0, c.published ? Date.now() : 0).run(); cAdded++;
        if (c.results && typeof c.results === 'object') { const m = /^\d{4}-\d{2}-\d{2}$/.test(c.results.measured || '') ? c.results.measured : null; const n = v => (Number.isInteger(v) && v >= 0 && v <= 100 ? v : null); if (m) await db.prepare('UPDATE case_studies SET results = ? WHERE id = (SELECT MAX(id) FROM case_studies)').bind(JSON.stringify({ measured: m, performance: n(c.results.performance), accessibility: n(c.results.accessibility), bestPractices: n(c.results.bestPractices), seo: n(c.results.seo), load: String(c.results.load ?? '').slice(0, 16), firstPaint: String(c.results.firstPaint ?? '').slice(0, 16) })).run(); }  // measured scores
      }
    }
    done.push(`jobs (${added} added)`, `payments (${pAdded} added)`, `support requests (${tAdded} added)`, `care invoices (${bAdded} added)`, `expenses (${eAdded} added)`, `auditions (${aAdded} added)`, `sponsor deals (${sAdded} added)`, `case studies (${cAdded} added)`);
  }
  if (want.has('streams') && Array.isArray(b.streams)) {
    await streamTables(db); let added = 0;
    for (const x of b.streams.slice(0, 200)) {
      const c = cleanStream(x); if (c.error) continue;
      if (await db.prepare('SELECT 1 FROM streams WHERE title = ? AND start = ?').bind(c.title, c.start).first()) continue;
      await db.prepare('INSERT INTO streams (title, start, minutes, repeat, days, until, skips, link, note, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(c.title, c.start, c.minutes, c.repeat, c.days, c.until, c.skips, c.link, c.note, Date.now()).run(); added++;
    }
    if (Array.isArray(b.pastStreams) && b.pastStreams.length) {
      const past = b.pastStreams.slice(-3000).map(p => ({ t: text(p?.t, 80) || 'Stream', s: num(p?.s, 0, Date.now()), e: num(p?.e, 0, Date.now()) })).filter(p => p.s > 0);
      await put(db, 'streams:past', JSON.stringify(past));
    }
    if (Array.isArray(b.streamStats)) {
      await statTables(db);
      for (const x of b.streamStats.slice(0, 2000)) {
        if (await db.prepare('SELECT 1 FROM stream_stats WHERE day = ? AND COALESCE(peak, -1) = COALESCE(?, -1) AND COALESCE(avg, -1) = COALESCE(?, -1)').bind(String(x?.day ?? ''), x?.peak ?? null, x?.avg ?? null).first()) continue;
        await changeStats(db, { action: 'save', ...x });
      }
    }
    if (Array.isArray(b.twitchRaids)) {  // raid log (live Twitch events)
      await twitchTables(db);
      for (const r of b.twitchRaids.slice(0, 5000)) {
        const at = Number(r?.at), login = String(r?.login ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 30);
        if (!Number.isFinite(at) || !login || await db.prepare('SELECT 1 FROM twitch_raids WHERE at = ? AND login = ?').bind(at, login).first()) continue;
        await db.prepare('INSERT INTO twitch_raids (at, login, name, viewers) VALUES (?, ?, ?, ?)').bind(at, login, String(r?.name ?? login).replace(/[\u0000-\u001f<>]/g, '').slice(0, 30) || login, Math.max(0, Math.min(1e6, Math.round(Number(r?.viewers)) || 0))).run();
      }
    }
    if (b.twitchCounts && typeof b.twitchCounts === 'object' && !Array.isArray(b.twitchCounts)) {  // follower/sub counts per day (numbers only)
      const clean = {}, num = v => Math.max(0, Math.min(1e7, Math.round(Number(v)) || 0));
      for (const [d, c] of Object.entries(b.twitchCounts).slice(0, 800)) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && c && typeof c === 'object') clean[d] = { follows: num(c.follows), subs: num(c.subs), gifts: num(c.gifts), raids: num(c.raids), bits: num(c.bits) };
      let mine = {}; try { mine = JSON.parse((await get(db, 'twitch:counts')) || '{}') || {}; } catch {}
      await put(db, 'twitch:counts', JSON.stringify({ ...clean, ...mine }));
    }
    if (Array.isArray(b.checklist) && b.checklist.length) await changeChecklist(db, { action: 'items', items: b.checklist.map(t => ({ text: t })) });
    done.push(`streams (${added} added)`);
  }
  if (want.has('ask') && Array.isArray(b.ask)) {
    await askTables(db); let added = 0;
    for (const q of b.ask.slice(0, 500)) {
      const qq = text(q?.q, 280), a = longText(q?.answer, A_MAX); if (!qq || !a) continue;
      if (await db.prepare('SELECT 1 FROM questions WHERE q = ?').bind(qq).first()) continue;
      const at = num(q?.at, 0, Date.now()), aa = num(q?.answered_at, 0, Date.now()) || Date.now();
      await db.prepare('INSERT INTO questions (q, name, at, answer, answered_at, hidden) VALUES (?, ?, ?, ?, ?, ?)').bind(qq, text(q?.name, 20), at || aa, a, aa, q?.hidden ? 1 : 0).run(); added++;
    }
    done.push(`answered questions (${added} added)`);
  }
  if (want.has('extras') && Array.isArray(b.auditTrail)) { const n = await restoreAudit(db, b.auditTrail); if (n) done.push(`audit trail (${n} entries)`); }  // exactly as it was, only into an empty trail
  if (want.has('extras') && b.extras && typeof b.extras === 'object') {
    const x = b.extras;
    if (x.capacity) await saveSite(db, { what: 'capacity', ...x.capacity });
    if (typeof x.liveBar === 'boolean') await saveSite(db, { what: 'livebar', on: x.liveBar });
    if (Array.isArray(x.bannerQueue)) {
      const q = x.bannerQueue.slice(0, 20).map(e => ({ text: text(e?.text, 140), link: String(e?.link ?? '').startsWith('/') ? text(e.link, 120).replace(/^\/\/+/, '/') : /^https:\/\//.test(String(e?.link ?? '')) ? text(e.link, 300) : '',
        from: num(e?.from, 0, Date.now() + 90 * 86400000), until: Number(e?.until) > 0 ? num(e.until, 0, Date.now() + 180 * 86400000) : null, id: num(e?.id, 1, Number.MAX_SAFE_INTEGER) }))
        .filter(e => e.text && e.from > Date.now());
      await put(db, 'site:banner_queue', JSON.stringify(q));
    }
    if (x.debut) await saveDebut(db, x.debut);
    if (x.tax) await saveTax(db, x.tax);
    if (x.quiet) await put(db, 'push_quiet', JSON.stringify(cleanQuiet(x.quiet)));
    if (x.goals) await put(db, 'goals:weekly', JSON.stringify(cleanGoals(x.goals)));
    if (typeof x.streakPublic === 'boolean') await put(db, 'streak:public', x.streakPublic ? '1' : '0');
    if (x.dispatchNotes && typeof x.dispatchNotes === 'object') {  // editor's notes for The Dismeigh Dispatch
      const keep = {}; for (const [m, t] of Object.entries(x.dispatchNotes).slice(0, 120)) if (/^\d{4}-\d{2}$/.test(m) && typeof t === 'string') keep[m] = t.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, 600);
      await put(db, 'dispatch:notes', JSON.stringify(keep));
    }
    if (x.terms && typeof x.terms === 'object') { const t = cleanTermsBackup(x.terms); if (t) await put(db, 'terms', JSON.stringify(t)); }  // terms of service and older versions
    if (Array.isArray(x.scheduled)) await put(db, 'schedule:queue', JSON.stringify(cleanQueue(x.scheduled).filter(q => !q.done)));  // scheduled changes still to come
    if (x.briefing && typeof x.briefing === 'object') await put(db, 'briefing:settings', JSON.stringify(cleanBriefing(x.briefing)));  // morning briefing time
    if (Array.isArray(x.automations)) await put(db, 'auto:rules', JSON.stringify(cleanRules(x.automations)));  // automations
    if (x.fulltime && typeof x.fulltime === 'object') await put(db, 'fulltime:settings', JSON.stringify(cleanFulltime(x.fulltime)));  // path to full-time
    if (x.dashLayout && typeof x.dashLayout === 'object') await put(db, 'dash:layout', JSON.stringify(cleanLayout(x.dashLayout)));  // dashboard card layout
    if (x.booking && typeof x.booking === 'object') await put(db, 'booking', JSON.stringify(cleanBooking(x.booking)));  // Now booking on the Work page
    if (x.supportPromise && typeof x.supportPromise === 'object') await put(db, 'support:promise', JSON.stringify(cleanPromise(x.supportPromise)));  // support reply times
    if (x.comicPicks && typeof x.comicPicks === 'object') await put(db, 'dispatch:comic', JSON.stringify(cleanPicks(x.comicPicks)));  // comic of the month picks
    if (x.comicEdits && typeof x.comicEdits === 'object') await put(db, 'comic:edits', JSON.stringify(cleanEdits(x.comicEdits)));  // Pluto's comic: reworded or hidden strips
    if (x.clipGames && typeof x.clipGames === 'object') await put(db, 'clips:games', JSON.stringify(cleanClipGames(x.clipGames)));  // which game each clip shows
    if (x.gamePrefs && typeof x.gamePrefs === 'object') await put(db, 'games:prefs', JSON.stringify(cleanPrefs(x.gamePrefs)));  // Game library: off-stream hours, hidden, merged, notes
    if (Array.isArray(x.wordsRemoved)) await put(db, 'wordsearch:blocked', JSON.stringify([...new Set(x.wordsRemoved.map(w => String(w).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 11)).filter(w => w.length >= 3))].slice(0, 2000)));  // word search words Dismeigh removed
    if (x.golive) { await put(db, 'golive:auto', x.golive.auto === false ? '0' : '1'); await put(db, 'golive:message', text(x.golive.message, 120)); }
    if (x.trailer && typeof x.trailer === 'object') await saveTrailer({ ARCADE: db }, { action: 'save', ...x.trailer, on: !!x.trailer.on && !!x.trailer.youtube }).catch(() => {});  // an uploaded video isn't in backups: switched off until it's added again
    if (x.signal && typeof x.signal === 'object') { await changeSignal(db, { action: 'settings', ...x.signal }).catch(() => {}); for (const id of (Array.isArray(x.signal.hidden) ? x.signal.hidden : []).slice(-300)) await changeSignal(db, { action: 'hide', id }).catch(() => {}); }
    if (x.creatorStat && typeof x.creatorStat === 'object') await saveStat(db, x.creatorStat).catch(() => {});
    if (x.journeyNext && typeof x.journeyNext === 'object') await changeJourney({ ARCADE: db }, { action: 'next', on: x.journeyNext.on !== false, title: x.journeyNext.title, text: x.journeyNext.text });
    if (x.deaths && Array.isArray(x.deaths.runs)) {
      const d = await getDeaths(db);
      d.runs = x.deaths.runs.slice(0, 20).map(r => ({ game: text(r?.game, 60), count: num(r?.count, 0, 99999), since: num(r?.since, 0, Date.now()), ended: num(r?.ended, 0, Date.now()) })).filter(r => r.game);
      d.home = x.deaths.home === true;
      await put(db, 'deaths', JSON.stringify(d));
    }
    if (x.kill && typeof x.kill === 'object') {
      const { cleanKill } = await import('./kill.js');
      await put(db, 'kill:switches', JSON.stringify(cleanKill(x.kill)));
    }
    await nightTables(db);
    let nights = 0, champs = 0;
    for (const n of (Array.isArray(x.gameNights) ? x.gameNights : []).slice(0, 200)) {
      const game = text(n?.game, 40), at = num(n?.at, 0, Date.now() + 180 * 86400000); if (!game || !at) continue;
      if (await db.prepare('SELECT 1 FROM game_nights WHERE game = ? AND at = ?').bind(game, at).first()) continue;
      await db.prepare('INSERT INTO game_nights (title, game, at, minutes, slots, note, open, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(text(n?.title, 60) || 'Crew game night', game, at, num(n?.minutes, 15, 600), num(n?.slots, 1, 50), text(n?.note, 160), n?.open === 0 || n?.open === false ? 0 : 1, Date.now()).run(); nights++;
    }
    for (const c of (Array.isArray(x.hallOfFame) ? x.hallOfFame : []).slice(0, 200)) {
      const game = text(c?.game, 40), at = num(c?.at, 0, Date.now() + 180 * 86400000); if (!game || !at) continue;
      if (await db.prepare('SELECT 1 FROM game_champs WHERE game = ? AND at = ?').bind(game, at).first()) continue;
      const night = await db.prepare('SELECT id FROM game_nights WHERE game = ? AND at = ?').bind(game, at).first();
      await db.prepare('INSERT INTO game_champs (night, game, at, winner, moment, created) VALUES (?, ?, ?, ?, ?, ?)').bind(night?.id ?? null, game, at, text(c?.winner, 32), text(c?.moment, 140), Date.now()).run(); champs++;
    }
    let tots = 0;
    if (x.thisOrThat && typeof x.thisOrThat === 'object') {
      await totTables(db);
      for (const p of (Array.isArray(x.thisOrThat.polls) ? x.thisOrThat.polls : []).slice(0, 200)) {
        let options = []; let counts = [];
        try { options = JSON.parse(p?.options || '[]').map(o => text(o, 40)).filter(Boolean).slice(0, 4); counts = JSON.parse(p?.counts || '[]').map(n => num(n, 0, 1e7)).slice(0, 4); } catch {}
        const prompt = text(p?.prompt, 80), ended = num(p?.ended, 0, Date.now()); if (!prompt || options.length < 2 || !ended) continue;
        if (await db.prepare('SELECT 1 FROM tot_polls WHERE prompt = ? AND ended = ?').bind(prompt, ended).first()) continue;
        await db.prepare("INSERT INTO tot_polls (prompt, a, b, options, counts, winner, status, started, closes, ended, stream_date) VALUES (?, ?, ?, ?, ?, ?, 'done', ?, ?, ?, ?)")
          .bind(prompt, options[0], options[1], JSON.stringify(options), JSON.stringify(counts), options.includes(p?.winner) ? p.winner : '', ended, ended, ended, /^\d{4}-\d{2}-\d{2}$/.test(p?.stream_date || '') ? p.stream_date : '').run(); tots++;
      }
    }
    let ghostsAdded = 0;
    if (Array.isArray(x.ghostRounds)) {
      const { GHOSTS, LEVELS } = await import('./ghosts.js'); await ghostTables(db);
      for (const g of x.ghostRounds.slice(0, 5000)) {
        const at = num(g?.at, 0, Date.now()); if (!at || !GHOSTS.includes(g?.ghost)) continue;
        if (await db.prepare('SELECT 1 FROM ghost_rounds WHERE at = ? AND ghost = ?').bind(at, g.ghost).first()) continue;
        let crew = []; try { crew = JSON.parse(g.crew || '[]').map(n => text(n, 30)).filter(Boolean).slice(0, 6); } catch {}
        await db.prepare('INSERT INTO ghost_rounds (at, ghost, guess, map, level, died, money, crew, chat_top) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(at, g.ghost, GHOSTS.includes(g.guess) ? g.guess : '', text(g.map, 40), LEVELS.includes(g.level) ? g.level : '', g.died ? 1 : 0, num(g.money, 0, 1e6), JSON.stringify(crew), GHOSTS.includes(g.chat_top) ? g.chat_top : '').run(); ghostsAdded++;
      }
    }
    done.push(`newer settings (debut, quiet hours, goals, death runs, ${nights} game nights, ${champs} Hall of Fame, ${tots} Your Choice votes, ${ghostsAdded} ghost rounds)`);
  }
  return { ok: true, done };
}
