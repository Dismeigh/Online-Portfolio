// DayWeaver "Hey Siri" shortcuts. Each of you can make keys (one per phone or watch, up to 5) in Settings → Siri &
// Shortcuts. An iPhone Shortcut sends one small request with the key in its Authorization header (never in a link), and
// gets back one sentence for Siri to say. A key can only do these few things as the person who made it: add groceries,
// running late (and back on time), fed a pet, mood, made it home, and read today's summary. It can't read or change anything else, and it
// can be turned off at any time. Keys are stored only as a hash; the key itself is shown once, when it's made.
import { json } from './dayweave.js';
import { FIT_CAN, understandFit, fitHook, fitHealth, isFitOwner } from './dayweave-fit.js';

const MAX_KEYS = 5, PER_DAY = 300;
const clean = s => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))))].map(b => b.toString(16).padStart(2, '0')).join('');
const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function hookTables(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS dw_hooks (id TEXT PRIMARY KEY, h TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)').run();
}

// Everything the one shortcut understands, shown on the Siri & Shortcuts screen. Each example is checked by the tests
// against understand(), so this list can't drift from what actually works.
export const CAN = [
  { do: 'grocery', icon: '🛒', title: 'Add to the grocery list', what: 'Adds each item; skips ones already on the list.', say: ['add milk and eggs', 'we need paper towels', 'bananas on the shopping list', 'we’re out of coffee'] },
  { do: 'late', icon: '⏰', title: 'Running late', what: 'Tells your partner how late you’ll be.', say: ['running 15 minutes late', 'I’ll be about twenty minutes late', 'running late by half an hour'] },
  { do: 'ontime', icon: '✅', title: 'Back on time', what: 'Cancels your running-late alert.', say: ['back on time', 'cancel running late', 'I’m not late anymore'] },
  { do: 'omw', icon: '🚗', title: 'On my way home', what: 'Your partner sees you’re on the way, with your arrival time if you say how long.', say: ['on my way home', 'on my way, 20 minutes', 'leaving work now'] },
  { do: 'home', icon: '🏠', title: 'Made it home', what: 'Lets your partner know you got home safe.', say: ['made it home', 'I’m home', 'home safe'] },
  { do: 'fed', icon: '🍽️', title: 'Fed the pets', what: 'Marks them fed — and tells you if someone already did. Add “again” to feed anyway.', say: ['fed the pets', 'fed Pluto', 'fed Pluto again'] },
  { do: 'mood', icon: '🌤️', title: 'Your mood', what: 'Sets today’s mood weather; a rough day lets your partner know to go easy.', say: ['great day', 'okay day', 'rough day', 'I need extra love'] },
  { do: 'tell', icon: '💌', title: 'Tell your partner something', what: 'Sends it to their phone as a love note — written to them (“her” becomes “you”).', say: ['tell her I’m proud of her', 'tell him he’s doing great', 'let her know I love her'] },
  { do: 'send', icon: '🤗', title: 'Send a hug, kiss or love', what: 'A one-tap “thinking of you” they can send back.', say: ['send her a hug', 'send him a kiss', 'send some love'] },
  { do: 'today', icon: '📅', title: 'What’s today', what: 'Reads both shifts, plans, dinner, the grocery count and any pet not fed yet.', say: ['what’s today', 'what’s on today'] },
  { do: 'tomorrow', icon: '🌙', title: 'What’s tomorrow', what: 'Bedtime briefing: shifts, plans, calendar, dinner, leftovers, chores, feeding times, weather.', say: ['what’s tomorrow', 'what’s the plan for tomorrow'] },
];
// ---------- members: list, make, turn off ----------
export async function hookKeys(env, me) {
  const db = env.ARCADE; await hookTables(db);
  return json({ keys: (await db.prepare('SELECT id, name, created, used FROM dw_hooks WHERE user_id = ? ORDER BY created').bind(me.id).all()).results, can: await isFitOwner(db, me.id) ? [...CAN, ...FIT_CAN] : CAN });  // Fitness phrases are listed only for the member who has it
}
export async function hookKeyNew(env, me, b) {
  const db = env.ARCADE; await hookTables(db);
  const name = clean(b?.name).slice(0, 30) || 'My iPhone';
  if ((await db.prepare('SELECT COUNT(*) AS n FROM dw_hooks WHERE user_id = ?').bind(me.id).first()).n >= MAX_KEYS) return json({ error: `That’s ${MAX_KEYS} keys — turn one off first.` }, 400);
  const key = 'dwk_' + b64u(crypto.getRandomValues(new Uint8Array(24))), id = b64u(crypto.getRandomValues(new Uint8Array(9)));
  await db.prepare('INSERT INTO dw_hooks (id, h, user_id, name, created) VALUES (?, ?, ?, ?, ?)').bind(id, await sha(key), me.id, name, Date.now()).run();
  return json({ ok: true, id, name, key });
}
export async function hookKeyOff(env, me, b) {
  const db = env.ARCADE; await hookTables(db);
  await db.prepare('DELETE FROM dw_hooks WHERE id = ? AND user_id = ?').bind(String(b?.id || ''), me.id).run();
  return json({ ok: true });
}

// ---------- the shortcut's request ----------
const say = (text, status = 200) => json({ say: text }, status);
async function spend(db, keyId) {
  const k = `dw:hook:${keyId}:${new Date().toISOString().slice(0, 10)}`;
  await db.prepare("INSERT INTO site_settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)").bind(k).run();
  return Number((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value || 0) <= PER_DAY;
}
const t12 = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ.v });
const TZ = { v: 'America/New_York' };
const MOODS = [[/stormy|storm|gentle|awful|terrible|really rough|extra love|need (some )?love|need a hug/i, 'stormy'], [/rain|rough|bad|hard|tough/i, 'rainy'], [/okay|ok|fine|meh|partly|alright/i, 'partly'], [/great|good|sunny|amazing|awesome|happy/i, 'sunny']];
const MOOD_SAY = { sunny: 'a great day ☀️', partly: 'an okay day ⛅', rainy: 'a rough day 🌧️', stormy: 'a day for extra love ⛈️' };

export async function hook(env, request) {  // b is reassigned when one shortcut does everything
  const db = env.ARCADE; await hookTables(db);
  const m = String(request.headers.get('Authorization') || '').match(/^Bearer\s+(dwk_[A-Za-z0-9_-]{30,40})$/);
  if (!m) return say('This shortcut needs its DayWeaver key. Open DayWeaver → Us → Siri & Shortcuts.', 401);
  const row = await db.prepare('SELECT k.id, k.user_id, u.name FROM dw_hooks k JOIN dw_users u ON u.id = k.user_id WHERE k.h = ?').bind(await sha(m[1])).first();
  if (!row) return say('That DayWeaver key was turned off. Make a new one in DayWeaver → Us → Siri & Shortcuts.', 401);
  if (!(await spend(db, row.id))) return say('That’s a lot of shortcuts for one day. Try again tomorrow.', 429);
  if (Number(request.headers.get('Content-Length') || 0) > 16000) return say('That was too long.', 413);
  let b = {}; try { b = JSON.parse((await request.text()).slice(0, 16000) || '{}') || {}; } catch { return say('I didn’t understand that.', 400); }
  if (String(b.do || '') !== 'share' && JSON.stringify(b).length > 4000) return say('That was too long.', 413);  // only a share may be long
  await db.prepare('UPDATE dw_hooks SET used = ? WHERE id = ?').bind(Date.now(), row.id).run();
  try { const r = await db.prepare("SELECT v FROM dw_household WHERE k = 'timezone'").first(); if (r?.v) { new Intl.DateTimeFormat('en-US', { timeZone: r.v }); TZ.v = r.v; } } catch {}
  const me = { id: row.user_id, name: row.name }, D = await import('./dayweave-data.js');
  const saveIt = async (kind, item) => { const r = await D.saveItem(env, me, { kind, item }); const j = await r.json(); if (r.status !== 200) throw new Error(j.error || 'That didn’t work.'); return j.item; };
  // one shortcut for everything: "Hey Siri, DayWeaver" → whatever you say is worked out here
  if (String(b.do || '').toLowerCase() === 'say') {
    const pets = (await db.prepare("SELECT data FROM dw_items WHERE kind = 'pet' AND deleted = 0").all()).results.map(r => { try { return JSON.parse(r.data).name; } catch { return ''; } }).filter(Boolean);
    const pn = (await partner(db, row.user_id))?.name || '';
    const p = understand(b.text, pets, pn) || await understandAI(env, b.text, pets);
    if (!p) return say('Sorry, I didn’t catch that. Try “add milk”, “running 15 minutes late”, “fed the pets”, “rough day”, “made it home” or “what’s today”.', 400);
    if (p.ask) return say(p.ask, 400);
    b = p;
  }
  const what = String(b.do || '').toLowerCase();
  try {
    if (what === 'health') {  // Apple Health numbers from the Fitness owner's nightly shortcut
      const r = await fitHealth(env, me, b, D.saveItem, await D.hhToday(db));
      if (r === null) return say('Sorry, I didn’t catch that. Try “add milk”, “running 15 minutes late”, “fed the pets”, “rough day”, “made it home” or “what’s today”.', 400);
      return say(r);
    }
    if (what === 'fitlog' || what === 'fitweigh') {  // Fitness: only its owner; for anyone else it's as if it wasn't understood
      const r = await fitHook(env, me, b.do === what ? { ...b, ...(what === 'fitlog' ? { what: clean(b.what ?? b.text).toLowerCase(), qty: Number(b.qty) || 1, usual: !!b.usual } : { weight: Number(b.weight ?? String(b.text || '').match(/\d+(?:\.\d)?/)?.[0]) }) } : b, D.saveItem, await D.hhToday(db));
      if (r === null) return say('Sorry, I didn’t catch that. Try “add milk”, “running 15 minutes late”, “fed the pets”, “rough day”, “made it home” or “what’s today”.', 400);
      return say(r);
    }
    if (what === 'grocery') {
      const names = clean(b.text).split(/,|\band\b|\n/i).map(x => clean(x).slice(0, 50)).filter(Boolean).slice(0, 15);
      if (!names.length) return say('What should I add?', 400);
      const have = (await db.prepare("SELECT data FROM dw_items WHERE kind = 'gitem' AND deleted = 0").all()).results.map(r => { try { return JSON.parse(r.data); } catch { return {}; } }).filter(g => !g.done).map(g => String(g.name || '').toLowerCase());
      const added = [], already = [];
      for (const n of names) { if (have.includes(n.toLowerCase())) { already.push(n); continue; } await saveIt('gitem', { name: n }); added.push(n); have.push(n.toLowerCase()); }
      return say([added.length ? `Added ${list(added)} to groceries.` : '', already.length ? `${list(already)} ${already.length > 1 ? 'are' : 'is'} already on the list.` : ''].filter(Boolean).join(' '));
    }
    if (what === 'late') {
      const minutes = Math.round(Number(String(b.minutes ?? b.text ?? '').match(/\d+/)?.[0]));
      if (!(minutes >= 1 && minutes <= 600)) return say('How many minutes late?', 400);
      await saveIt('late', { minutes, message: clean(b.message).slice(0, 140) });
      const p = await partner(db, me.id); return say(p ? `Okay — ${p.name} knows you’re running ${minutes} minutes late. Say “back on time” to cancel.` : `Okay — you’re marked ${minutes} minutes late. Say “back on time” to cancel.`);
    }
    if (what === 'ontime') {
      const cur = await db.prepare("SELECT id, version, data FROM dw_items WHERE kind = 'late' AND owner = ? AND deleted = 0 ORDER BY updated DESC LIMIT 1").bind(me.id).first();
      const d = cur ? JSON.parse(cur.data) : null;
      if (!d || d.cancelled || d.until <= Date.now()) return say('You’re not marked as running late.');
      await saveIt('late', { id: cur.id, version: cur.version, minutes: d.minutes, arrive: d.arrive, message: d.message, until: Date.now() + 600000, cancelled: true });
      const p = await partner(db, me.id); return say(p ? `Done — ${p.name} knows you’re back on time.` : 'Done — you’re back on time.');
    }
    if (what === 'home') {
      // from an automation (joining home Wi-Fi): only counts after a work shift, and only once
      if (b.auto === true || b.auto === 'true') {
        const sh = await recentShift(db, me.id, Date.now());
        if (!sh || Date.now() < sh.end - 30 * 60000 || Date.now() > sh.end + 8 * 3600000) return say('No shift just ended, so nothing was sent.');
        const st = await db.prepare("SELECT data, updated FROM dw_items WHERE kind = 'status' AND owner = ? AND deleted = 0 AND updated <= ? ORDER BY updated DESC LIMIT 1").bind(me.id, Date.now()).first();
        if (st && JSON.parse(st.data).state === 'home' && st.updated > sh.end - 30 * 60000) return say('Already marked home.');
      }
      await saveIt('status', { state: 'home', until: Date.now() + 3 * 3600000 }); const p = await partner(db, me.id); return say(p ? `Glad you’re home. ${p.name} has been told.` : 'Glad you’re home.');
    }
    // on my way: only the drive time (from your phone) is sent, never where you are
    if (what === 'omw') {
      const raw = Number(String(b.minutes ?? '').match(/\d+(\.\d+)?/)?.[0]), minutes = raw > 0 && raw <= 600 ? Math.round(raw) : 0, now = Date.now();
      let lateBy = 0; const sh = (b.fromWork === true || b.fromWork === 'true') ? await recentShift(db, me.id, now) : null;
      if (sh && now - sh.end >= 20 * 60000 && now - sh.end <= 6 * 3600000) lateBy = Math.round((now - sh.end) / 60000);
      const eta = minutes ? t12(now + minutes * 60000) : '';
      await saveIt('status', { state: 'driving', text: `On the way home${eta ? ` · ~${eta}` : ''}`.slice(0, 60), until: now + ((minutes || 45) + 30) * 60000 });
      const p = await partner(db, me.id);
      if (p) { const { notify, ruleOn, prefsOf } = await import('./dayweave-notify.js'), pu = await db.prepare('SELECT id, prefs FROM dw_users WHERE id = ?').bind(p.id).first();
        if (ruleOn(prefsOf(pu), 'onMyWay')) await notify(env, p.id, { cat: 'safe', title: lateBy ? `🚗 ${me.name} left work ${hm(lateBy)} late` : `🚗 ${me.name} is on the way home`, body: minutes ? `Home in about ${minutes} min (~${eta})` : 'Heading home now', act: 'go', arg: 'home', k: `omw:${me.id}:${Math.floor(now / 600000)}` }).catch(() => {}); }
      return say(`${p ? `${p.name} knows you’re on the way` : 'Marked on the way'}${eta ? `, home around ${eta}` : ''}.${lateBy ? ` You left ${hm(lateBy)} after your shift.` : ''}`);
    }
    if (what === 'mood') {
      const w = (MOODS.find(([re]) => re.test(String(b.text || b.mood || ''))) || [])[1]; if (!w) return say('How’s your day: great, okay, rough, or really rough?', 400);
      const today = await D.hhToday(db), cur = (await db.prepare("SELECT id, version FROM dw_items WHERE kind = 'mood' AND owner = ? AND date = ? AND deleted = 0 ORDER BY updated DESC LIMIT 1").bind(me.id, today).first());
      await saveIt('mood', { date: today, weather: w, note: clean(b.note).slice(0, 80), ...(cur ? { id: cur.id, version: cur.version } : {}) });
      const p = await partner(db, me.id); return say(`Got it — ${MOOD_SAY[w]}.${['rainy', 'stormy'].includes(w) && p ? ` ${p.name} will know to go easy.` : ''}`);
    }
    if (what === 'fed') {
      const pets = (await db.prepare("SELECT id, data FROM dw_items WHERE kind = 'pet' AND deleted = 0").all()).results.map(r => { try { return { id: r.id, ...JSON.parse(r.data) }; } catch { return null; } }).filter(Boolean);
      if (!pets.length) return say('There are no pets in DayWeaver yet.', 400);
      const q = clean(b.pet || b.text).toLowerCase(), pick = q ? pets.filter(p => q.includes(String(p.name).toLowerCase()) || String(p.name).toLowerCase().includes(q)) : pets.length === 1 ? pets : [];
      if (!pick.length) return say(`Which pet? ${list(pets.map(p => p.name), 'or')}.`, 400);
      const { recordFeed } = await import('./dayweave-pets.js'), out = [];
      for (const p of pick) {
        const r = await recordFeed(db, p.id, { by: me.id }, b.again === true || /\bagain\b/i.test(String(b.text || '')));
        if (r.error) { out.push(`${p.name} couldn’t be marked.`); continue; }
        if (r.already) { const who = r.already.sitter || (r.already.by === me.id ? 'you' : partnerName(await partner(db, me.id))); out.push(`${p.name} was already fed at ${t12(r.already.at)} by ${who}. Say “fed ${p.name} again” if they really need more.`); }
        else out.push(`${p.name} is marked fed.`);
      }
      return say(out.join(' '));
    }
    if (what === 'tell' || what === 'send') {
      const p = await partner(db, me.id); if (!p) return say('Your partner hasn’t joined DayWeaver yet.', 400);
      const recent = await db.prepare("SELECT COUNT(*) AS n, MAX(at) AS last FROM dw_inbox WHERE user_id = ? AND cat = 'pulse' AND k LIKE ? AND at > ?").bind(p.id, `pulse:${me.id}:%`, Date.now() - 864e5).first();
      if (recent.last && Date.now() - recent.last < 15000) return say('Sent — give it a moment before the next one.', 429);
      if (recent.n >= 60) return say('That’s a lot of love for one day. Try again tomorrow.', 429);
      const { notify } = await import('./dayweave-notify.js');
      if (what === 'send') { const w = SENDS[String(b.what || '').toLowerCase()] || SENDS.love;
        await notify(env, p.id, { cat: 'pulse', title: `${w[0]} ${me.name} ${w[1]}`, body: 'Tap to send one back.', act: 'pulseBack', k: `pulse:${me.id}:${Date.now()}` });
        return say(`Sent ${p.name} ${w[2]}.`); }
      const msg = clean(b.text).slice(0, 200); if (msg.length < 2) return say('What should I tell her?', 400);
      const nice = msg.charAt(0).toUpperCase() + msg.slice(1);
      await notify(env, p.id, { cat: 'pulse', title: `💌 ${me.name}: “${nice.slice(0, 70)}${nice.length > 70 ? '…' : ''}”`, body: nice.length > 70 ? nice : 'Tap to send a 💜 back.', act: 'pulseBack', k: `pulse:${me.id}:${Date.now()}` });
      return say(`Sent to ${p.name}: “${nice}”`);
    }
    if (what === 'share') { const { shareInbound } = await import('./dayweave-share.js'), r = await shareInbound(env, me, b); return say(r.say, r.status || 200); }
    if (what === 'today') return say(await todaySummary(db, me, D));
    if (what === 'tomorrow') return say(await tomorrowSummary(env, db, me, D));
    return say('I can add groceries, say you’re running late or back on time or on the way, mark a pet fed, set your mood, say you made it home, or tell you about today or tomorrow.', 400);
  } catch (e) { return say(String(e.message || 'That didn’t work.').slice(0, 200), 400); }
}
const list = (a, and = 'and') => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${and} ${a.at(-1)}`;
async function partner(db, id) { return db.prepare('SELECT id, name FROM dw_users WHERE id != ? LIMIT 1').bind(id).first(); }
const partnerName = p => p ? p.name : 'Your partner';
async function todaySummary(db, me, D) {
  const today = await D.hhToday(db), p = await partner(db, me.id), rows = kind => db.prepare('SELECT owner, data FROM dw_items WHERE kind = ? AND deleted = 0 AND (date = ? OR date = \'\')').bind(kind, today).all().then(r => r.results.map(x => { try { return { owner: x.owner, ...JSON.parse(x.data) }; } catch { return null; } }).filter(Boolean));
  const t = hm => { const [h, mm] = hm.split(':').map(Number); return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };
  const shiftLine = (uid, who) => { return rows('shift').then(l => { const s = l.filter(x => x.owner === uid && x.date === today); if (!s.length) return ''; const w = s.find(x => x.start); return w ? `${who} work${who === 'You' ? '' : 's'} ${t(w.start)} to ${t(w.end)}.` : `${who} ${who === 'You' ? 'are' : 'is'} off today.`; }); };
  const parts = [await shiftLine(me.id, 'You'), p ? await shiftLine(p.id, p.name) : ''];
  const plans = (await rows('plan')).filter(x => x.date === today && x.status !== 'done' && x.status !== 'skipped'); if (plans.length) parts.push(`Plans: ${list(plans.slice(0, 3).map(x => x.title))}.`);
  const meals = (await rows('meal')).filter(x => x.date === today && x.slot === 'dinner'); if (meals.length) parts.push(`Dinner is ${meals[0].name}.`);
  const sur = (await db.prepare("SELECT owner, data FROM dw_items WHERE kind = 'surprise' AND deleted = 0").all()).results.map(r => { try { return { owner: r.owner, ...JSON.parse(r.data) }; } catch { return null; } }).filter(x => x && x.date === today);
  for (const s of sur) parts.push(s.owner === me.id ? `Your surprise is today at ${t(s.time)}.` : Date.now() < s.revealAt ? `${p ? p.name : 'Someone'} has a surprise for you today at ${t(s.time)}.` : `Your surprise today: ${s.title}.`);
  const groceries = (await db.prepare("SELECT data FROM dw_items WHERE kind = 'gitem' AND deleted = 0").all()).results.filter(r => { try { return !JSON.parse(r.data).done; } catch { return false; } }).length;
  if (groceries) parts.push(`${groceries} thing${groceries > 1 ? 's' : ''} on the grocery list.`);
  const { lastFeedFor, feedSlot } = await import('./dayweave-pets.js'), { localNow } = await import('./dayweave-notify.js'), L = localNow(TZ.v);
  const pets = (await db.prepare("SELECT data FROM dw_items WHERE kind = 'pet' AND deleted = 0").all()).results.map(r => { try { return JSON.parse(r.data); } catch { return null; } }).filter(Boolean);
  const unfed = pets.filter(x => (x.feedTimes || []).length && !lastFeedFor(x, feedSlot(x.feedTimes, L.iso, L.min), Date.now())).map(x => x.name);
  if (unfed.length) parts.push(`${list(unfed)} ${unfed.length > 1 ? 'haven’t' : 'hasn’t'} been fed for this meal yet.`);
  const out = parts.filter(Boolean).join(' ');
  return out || 'Nothing planned in DayWeaver for today.';
}

// ---------- understanding what you said ----------
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, 'forty five': 45, fifty: 50, sixty: 60, 'half an hour': 30, 'an hour': 60, 'a few': 5, 'a couple': 5 };
function minutesIn(t) {
  const h = t.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?)\b/); if (h) return Math.round(Number(h[1]) * 60);
  const n = t.match(/(\d+)/); if (n) return Number(n[1]);
  for (const [w, v] of Object.entries(NUM).sort((a, b) => b[0].length - a[0].length)) if (new RegExp(`\\b${w}\\b`).test(t)) return v;
  return 0;
}
export function understand(raw, pets = [], partnerName = '') {
  const t = clean(raw).toLowerCase().replace(/[‘’ʼ`]/g, "'").replace(/[.!?]+$/, '').replace(/^(?:(?:hey|ok|okay)\s+siri,?\s+|siri,?\s+)?(?:day ?weaver?,?\s+)?/, '').trim(); if (!t) return null;
  { const f = understandFit(t); if (f) return f; }  // "log a protein shake", "weigh in 172" (Fitness; refused in hook() unless it's yours)
  // messages for your partner: "tell her I'm proud of her", "send him a hug"
  const who = `(?:her|him|them|my (?:girlfriend|boyfriend|partner|wife|husband|fianc[eé]e?)|babe|baby${partnerName ? '|' + partnerName.toLowerCase().replace(/[^a-z0-9 ]/g, '') : ''})`;
  const sendM = t.match(new RegExp(`^(?:send|give)\\s+(?:${who}\\s+)?(?:a\\s+|some\\s+|big\\s+|a big\\s+)*(hugs?|kiss(?:es)?|love|smooch|high five)(?:\\s+(?:to\\s+)?${who})?$`));
  if (sendM) { const w = sendM[1]; return { do: 'send', what: w.startsWith('hug') ? 'hug' : w.startsWith('kiss') ? 'kiss' : w }; }
  const tellM = t.match(new RegExp(`^(?:tell|text|let)\\s+${who}\\s+(?:know\\s+)?(?:that\\s+)?(.+)$`));
  if (tellM && tellM[1]) return { do: 'tell', text: toYou(tellM[1].replace(/^to\s+/, '')) };
  if (/\btomorrow\b/.test(t) && /\b(what'?s|what is|whats|what do|plan|briefing|look|bedtime|for)\b|^tomorrow\??$/.test(t)) return { do: 'tomorrow' };
  if (/\b(what'?s|what is|whats)\b.*\b(today|tonight|the plan|happening|on)\b|^today\??$|\bmy day look\b|\bwhat do we have\b/.test(t)) return { do: 'today' };
  if (/\b(on my way|omw|heading home|headed home|leaving work|leaving now|coming home|on the way home)\b/.test(t)) { const m = minutesIn(t); return { do: 'omw', minutes: m || '', fromWork: /\bwork\b/.test(t) }; }
  if (/\b(on time|not late|no longer late|not running late)\b|\b(cancel|stop|clear|undo|never ?mind|forget)\b.*\blate\b/.test(t)) return { do: 'ontime' };
  if (/\b(running|run|be|i'?m|i am|gonna be|going to be|will be|we'?re|we are)\b.*\blate\b|\blate by\b/.test(t) && !/\blate night\b/.test(t)) { const m = minutesIn(t); return m ? { do: 'late', minutes: m } : { ask: 'How many minutes late? Try “running 15 minutes late”.' }; }
  if (/\b(made it|got|i'?m|i am|just got|back)\s+(back\s+)?home\b|\bhome safe\b|\bsafe(ly)? home\b/.test(t)) return { do: 'home' };
  if (/\b(fed|feed|gave .* food)\b/.test(t)) {
    const named = pets.filter(n => t.includes(n.toLowerCase()));
    const all = /\b(all|everyone|everybody|the pets|pets|both|them)\b/.test(t);
    return { do: 'fed', pet: named.length ? named.join(' ') : all ? pets.join(' ') : pets.length === 1 ? pets[0] : '', again: /\bagain\b/.test(t) };
  }
  if (/extra love|need (some )?love|need a hug/.test(t)) return { do: 'mood', text: 'extra love' };
  if (/\b(day|feeling|feel|mood)\b/.test(t) && /\b(great|good|amazing|awesome|happy|okay|ok|fine|meh|alright|rough|bad|hard|tough|awful|terrible|stormy|gentle|sunny|rainy)\b|extra love|need a hug/.test(t)) return { do: 'mood', text: t };
  const g = t.match(/^(?:please\s+)?(?:add|put|we need|we're out of|we are out of|out of|get|buy|pick up|grab)\s+(.+?)(?:\s+(?:to|on|onto)\s+(?:the\s+|our\s+)?(?:grocery|groceries|shopping)?\s*(?:list|cart))?$/);
  if (g && g[1]) return { do: 'grocery', text: g[1].replace(/\s+(?:to|on)\s+(?:the|our)\s+list$/, '') };
  const g2 = t.match(/^(.+?)\s+(?:to|on)\s+(?:the\s+|our\s+)?(?:grocery|groceries|shopping)\s*(?:list)?$/); if (g2) return { do: 'grocery', text: g2[1] };
  return null;
}
// anything the simple rules miss: a small AI model picks one of the six actions (or none)
async function understandAI(env, raw, pets) {
  const text = clean(raw).slice(0, 200); if (!text || !env.AI || typeof env.AI.run !== 'function') return null;
  try {
    const r = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', { messages: [
      { role: 'system', content: 'Turn what a person said to their couples planner into JSON. Actions: {"do":"grocery","text":"items, comma separated"} | {"do":"late","minutes":N} | {"do":"ontime"} (no longer late / cancel running late) | {"do":"fed","pet":"pet names or empty"} | {"do":"mood","text":"great|okay|rough|extra love"} | {"do":"home"} | {"do":"omw","minutes":N} (on the way home) | {"do":"tell","text":"the message, written to the partner"} | {"do":"send","what":"hug|kiss|love"} | {"do":"today"} | {"do":"tomorrow"} | {"do":"none"}. Reply with JSON only.' },
      { role: 'user', content: `Pets: ${pets.join(', ') || 'none'}. They said: "${text}"` }], max_tokens: 80, temperature: 0 });
    const m = String(r?.response ?? '').match(/\{[\s\S]*\}/); if (!m) return null;
    const j = JSON.parse(m[0]); if (!['grocery', 'late', 'ontime', 'omw', 'fed', 'mood', 'home', 'today', 'tomorrow', 'tell', 'send'].includes(j.do)) return null;
    return { do: j.do, text: String(j.text || '').slice(0, 200), minutes: Number(j.minutes) || 0, pet: String(j.pet || '').slice(0, 100), what: String(j.what || '').slice(0, 20) };
  } catch { return null; }
}

// ---------- shifts, in the household's time zone ----------
const hm = m => m >= 60 ? `${Math.floor(m / 60)} hr${m >= 120 ? 's' : ''}${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
function msAt(iso, hhmm, tz) {  // a wall-clock time in tz → ms
  const guess = Date.parse(`${iso}T${hhmm}:00Z`), off = d => { const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(d)), g = t => Number(p.find(x => x.type === t).value); return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - d; };
  const first = guess - off(guess); return guess - off(first);
}
const addD = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// the work shift that most recently ended (or is ending) for this person: { start, end } in ms, or null
async function recentShift(db, uid, now) {
  const { localNow } = await import('./dayweave-notify.js'), L = localNow(TZ.v, now), days = [L.iso, addD(L.iso, -1)];
  const rows = (await db.prepare("SELECT data FROM dw_items WHERE kind = 'shift' AND owner = ? AND deleted = 0 AND date IN (?, ?)").bind(uid, ...days).all()).results.map(r => { try { return JSON.parse(r.data); } catch { return null; } }).filter(x => x && ['scheduled', 'completed'].includes(x.status) && x.start && x.end);
  const list = rows.map(x => ({ start: msAt(x.date, x.start, TZ.v), end: msAt(x.overnight ? addD(x.date, 1) : x.date, x.end, TZ.v) })).filter(x => x.end <= now + 2 * 3600000).sort((a, b) => b.end - a.end);
  return list[0] || null;
}
// ---------- bedtime briefing: tomorrow ----------
async function tomorrowSummary(env, db, me, D) {
  const today = await D.hhToday(db), tom = addD(today, 1), p = await partner(db, me.id), all = async kind => (await db.prepare('SELECT owner, data FROM dw_items WHERE kind = ? AND deleted = 0').bind(kind).all()).results.map(x => { try { return { owner: x.owner, ...JSON.parse(x.data) }; } catch { return null; } }).filter(Boolean);
  const t = hm2 => { const [h, mm] = hm2.split(':').map(Number); return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };
  const shifts = (await all('shift')).filter(x => x.date === tom), sh = (uid, who) => { const s = shifts.filter(x => x.owner === uid); if (!s.length) return ''; const w = s.find(x => x.start && ['scheduled', 'completed'].includes(x.status)); return w ? `${who} work${who === 'You' ? '' : 's'} ${t(w.start)} to ${t(w.end)}.` : `${who} ${who === 'You' ? 'are' : 'is'} off.`; };
  const parts = [`Tomorrow:`, sh(me.id, 'You'), p ? sh(p.id, p.name) : ''];
  const plans = (await all('plan')).filter(x => x.date === tom && !['done', 'skipped'].includes(x.status)); if (plans.length) parts.push(`Plans: ${list(plans.slice(0, 3).map(x => x.title))}.`);
  const evs = (await all('event')).filter(x => x.date === tom && !(x.visibility === 'private' && x.owner !== me.id)); if (evs.length) parts.push(`On the calendar: ${list(evs.slice(0, 3).map(x => x.start ? `${x.title} at ${t(x.start)}` : x.title))}.`);
  const din = (await all('meal')).find(x => x.date === tom && x.slot === 'dinner'); if (din) parts.push(`Dinner is ${din.name}.`);
  const left = (await all('leftover')).filter(x => x.status === 'open' && x.expires <= tom); if (left.length) parts.push(`Eat by tomorrow: ${list(left.map(x => x.name))}.`);
  const chores = (await all('task')).filter(x => !x.done && x.due === tom); if (chores.length) parts.push(`${chores.length} chore${chores.length > 1 ? 's' : ''} due: ${list(chores.slice(0, 3).map(x => x.title))}.`);
  const sur = (await all('surprise')).filter(x => x.date === tom); for (const x of sur) parts.push(x.owner === me.id ? `Your surprise is tomorrow at ${t(x.time)}.` : Date.now() < x.revealAt ? `${p ? p.name : 'Someone'} has a surprise for you at ${t(x.time)} — keep it free.` : `Your surprise: ${x.title}.`);
  const pets = (await all('pet')).filter(x => (x.feedTimes || []).length); if (pets.length) { const times = [...new Set(pets.flatMap(x => x.feedTimes))].sort(); parts.push(`Feeding at ${list(times.map(t))}.`); }
  try { const { forecast, outlook, isOutdoor } = await import('./dayweave-weather.js'), fc = await forecast(db), o = outlook(fc, tom, 'anytime');
    if (o && o.temp != null) { const wetPlan = plans.find(x => isOutdoor(x, null)), oo = wetPlan ? outlook(fc, tom, wetPlan.part) : null; parts.push(`Weather: around ${Math.round(o.temp)}°${o.rain >= 50 ? `, ${o.rain}% chance of rain` : ''}.${oo && oo.rain >= 50 ? ` Rain may hit ${wetPlan.title}.` : ''}`); } } catch {}
  const out = parts.filter(Boolean); return out.length > 1 ? out.join(' ') : 'Nothing planned for tomorrow yet.';
}

// what you asked to send, and how it lands: [emoji, their notification, what Siri says]
const SENDS = { hug: ['🤗', 'sent you a hug', 'a hug'], kiss: ['😘', 'sent you a kiss', 'a kiss'], love: ['💜', 'sent you some love', 'some love'], smooch: ['😘', 'sent you a smooch', 'a smooch'], 'high five': ['🙌', 'sent you a high five', 'a high five'] };
// "I'm proud of her" → "I'm proud of you": the message is said about them, so it's read to them as "you"
export function toYou(s) {
  return String(s).replace(/\b(she|he|they) (is|was|are)\b/g, (m, a, v) => `you ${v === 'was' ? 'were' : 'are'}`).replace(/\b(she|he|they)'?(s|re)\b/g, "you're")
    .replace(/\b(she|he|they) (has|have)\b/g, 'you have').replace(/\b(she|he|they) (looks|does|did|needs|wants|deserves|makes)\b/g, (m, a, v) => `you ${v === 'looks' ? 'look' : v === 'does' ? 'do' : v === 'needs' ? 'need' : v === 'wants' ? 'want' : v === 'deserves' ? 'deserve' : v === 'makes' ? 'make' : v}`)
    .replace(/\b(she|he|they)\b/g, 'you').replace(/\b(her|him|them)(self|selves)\b/g, 'yourself').replace(/\b(hers|his|theirs)\b(?=\s*[.,!?]|$)/g, 'yours').replace(/\b(her|his|their)\b(?=\s+\w)/g, 'your').replace(/\b(her|him|them)\b/g, 'you').replace(/\bi\b/g, 'I').replace(/\bi'/g, "I'");
}
