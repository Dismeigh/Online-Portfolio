import {traceDDL,startTrace,finishTrace} from './dayweave-diagnostics.js';
import {planning,checkWatches} from './dayweave-planning.js';
export function planTogether(ctx,body){
  return planning(ctx,body,{notify,local:async db=>localNow(await tzOf(db)),
    data:db=>items(db,['shift','meal','task','plan','event','favor','surprise'])});
}
import '../dist/dayweave/rest.js';
// DayWeaver Phase 5: notification center, phone notifications (Web Push, end-to-end encrypted with the site's own
// push code), reminders and automations, daily digest, weekly planning/recap prompts, and the calendar feed.
// Reminders run from a timed check (GET /api/dw/tick, pinged by GitHub Actions and also on app use),
// so they arrive even when neither of you has DayWeaver open. Every reminder has a dedupe key: it can only ever be
// sent once. Surprise Mode is never read here (it's encrypted), and the other person's private events only count
// as "busy".
import { forecast, outlook, isOutdoor, isIndoor } from './dayweave-weather.js';
import { json } from './dayweave.js';
import { cleanSub, sendOne, publicKey } from './push.js';

export async function notifyTables(db) {
  await db.batch([
    ...traceDDL.map(sql=>db.prepare(sql)),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_push (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created INTEGER NOT NULL)'),
    db.prepare("CREATE TABLE IF NOT EXISTS dw_inbox (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, cat TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', act TEXT NOT NULL DEFAULT '', arg TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0, snooze INTEGER NOT NULL DEFAULT 0, k TEXT NOT NULL)"),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS dw_inbox_key ON dw_inbox (user_id, k)'),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_sent (user_id TEXT NOT NULL, k TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, k))'),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_autolog (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, rule TEXT NOT NULL, user_id TEXT NOT NULL, result TEXT NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_ics (h TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER NOT NULL)'),
  ]);
}

// ---------- preferences ----------
export const CATS = { releases: 'DayWeaver version updates', schedule: 'Work schedules', events: 'Calendar events', meals: 'Meals and groceries', chores: 'Chores and routines', pantry: 'Pantry and supplies', together: 'Dates and time together', occasions: 'Anniversaries, birthdays and countdowns', pets: 'Pet care', vehicles: 'Vehicles', travel: 'Travel', late: 'Running late', safe: 'Safe home check-ins', pulse: 'Pulses (thinking of you)', digest: 'Daily digest', weekly: 'Weekly planning and recap', ideas: 'Suggestions' };
export const RULES = {
  partnerSchedule: ['schedule', 'When my partner changes their work schedule', true],
  shiftSoon: ['schedule', 'An hour before my shift starts', false],
  eventSoon: ['events', '30 minutes before an event', true],
  dateAdded: ['together', 'When my partner plans a date night', true],
  freeTonight: ['ideas', 'When we’re both free tonight and nothing’s planned (3:30 PM)', true],
  dinnerReady: ['meals', 'Remind me to start a planned dinner', false],
  noDinner: ['meals', 'When no dinner is planned yet (3 PM)', true],
  missingIngredients: ['meals', 'When planned meals need ingredients we don’t have (6 PM)', true],
  taskDue: ['chores', 'When a chore of mine is due (its time, or 9 AM)', true],
  routineTime: ['chores', 'At a routine’s reminder time', true],
  expiring: ['pantry', 'Food expiring soon, with recipes that use it (9 AM)', true],
  lowStock: ['pantry', 'Supplies running low (9 AM)', true],
  occasions: ['occasions', 'Anniversary, birthdays and countdowns (a week and a day before)', true],
  vehicles: ['vehicles', 'Vehicle maintenance and renewals coming due (Mondays)', true],
  trips: ['travel', 'Trips coming up, with packing (a week, two days and the day before)', true],
  weeklyWeave: ['weekly', 'Plan the week together (Sundays, 10 AM)', true],
  weeklyRecap: ['weekly', 'Our week in review (Sundays, 7 PM)', true],
  moodRough: ['together', 'When my partner says their day is rough', true],
  qaAnswer: ['together', 'When my partner answers or reacts to the daily question', true],
  qaDaily: ['together', 'Today’s question, if I haven’t answered yet (6 PM)', true],
  rainClash: ['together', 'When a planned date clashes with a new shift', true],
  rainFree: ['together', 'When we’re both free for a rain check', true],
  planClash: ['together', 'When work clashes with a plan, event or surprise', true],
  planWeather: ['together', 'Rain coming for an outdoor loose plan (3 PM that day)', true],
  planSunset: ['together', 'Sunset reminder for an outdoor plan tonight', true],
  leftoverSoon: ['meals', 'Leftovers to eat by tomorrow (5 PM, the day before)', true],
  safeAsk: ['safe', 'Ask me to check in if I haven’t said I’m home 45 min after my shift', true],
  safePartner: ['safe', 'Tell me if my partner hasn’t checked in 90 min after their shift', false],
  safeHome: ['safe', 'When my partner says they made it home', true],
  onMyWay: ['safe', 'When my partner is on the way home (with their drive time)', true],
  petComplete: ['pets', 'Everyone is fed · who fed each pet and when', true],
  petFeed: ['pets', 'A pet hasn’t been fed 30 minutes after feeding time', true],
};
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
export function cleanNotify(n, old = {}) {
  n = n && typeof n === 'object' ? n : {};
  const out = { cats: { ...(old.cats || {}) }, rules: { ...(old.rules || {}) }, quiet: { ...(old.quiet || { on: false, from: '22:00', to: '07:00' }) }, digest: old.digest ?? '07:30', preview: old.preview || 'full' };
  if (n.cats && typeof n.cats === 'object') for (const k of Object.keys(CATS)) if (k in n.cats) out.cats[k] = !!n.cats[k];
  if (n.rules && typeof n.rules === 'object') for (const k of Object.keys(RULES)) if (k in n.rules) out.rules[k] = !!n.rules[k];
  out.bundle='bundle' in n?n.bundle===true:old.bundle!==false;
  for(const flag of ['workQuiet','importantPass'])out[flag]=flag in n?n[flag]===true:old[flag]===true;
  if (n.quiet && typeof n.quiet === 'object') out.quiet = { on: !!n.quiet.on, from: HM.test(n.quiet.from) ? n.quiet.from : out.quiet.from, to: HM.test(n.quiet.to) ? n.quiet.to : out.quiet.to };
  out.dinnerTime=HM.test(n.dinnerTime) ? n.dinnerTime : old.dinnerTime || '17:00';
  if ('digest' in n) out.digest = n.digest === '' ? '' : HM.test(String(n.digest)) ? n.digest : out.digest;
  if ('preview' in n) out.preview = n.preview === 'private' ? 'private' : 'full';
  out.briefing='briefing' in n?(HM.test(n.briefing)?n.briefing:''):(old.briefing||'');
  return out;
}
export const prefsOf = u => { let p = {}; try { p = typeof u.prefs === 'string' ? JSON.parse(u.prefs) : (u.prefs || {}); } catch {} return cleanNotify({}, p.notify || {}); };
export const ruleOn = (n, r) => (r in n.rules ? n.rules[r] : RULES[r][2]) && n.cats[RULES[r][0]] !== false;
const catOn = (n, c) => n.cats[c] !== false;

// ---------- household time ----------
async function tzOf(db) { try { const r = await db.prepare("SELECT v FROM dw_household WHERE k = 'timezone'").first(); if (r?.v) { new Intl.DateTimeFormat('en-US', { timeZone: r.v }); return r.v; } } catch {} return 'America/New_York'; }
export function localNow(tz, now = Date.now()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false }).formatToParts(new Date(now));
  const g = t => f.find(x => x.type === t)?.value || '';
  const iso = `${g('year')}-${g('month')}-${g('day')}`, min = (Number(g('hour')) % 24) * 60 + Number(g('minute'));
  return { iso, min, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday')) };
}
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
const tmin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
const tfmt = m => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60, ap = h < 12 ? 'AM' : 'PM', hh = h % 12 || 12; return mm ? `${hh}:${String(mm).padStart(2, '0')} ${ap}` : `${hh} ${ap}`; };
const dayName = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' });
const inQuiet = (q, min) => { if (!q.on) return false; const a = tmin(q.from), b = tmin(q.to); return a === b ? false : a < b ? min >= a && min < b : min >= a || min < b; };

// Offer the same choices in the bell and on platforms that support push buttons.
// Private previews never put notification details or actions onto the lock screen.
function choices(m) {
  const key = m.k || '';
  if(key.startsWith('petfeed:')&&m.arg)return [['fed','Mark fed'],['snooze','Snooze']];
  if (key.startsWith('task:')) return [['complete','Complete'],['snooze','Snooze']];
  if (key.startsWith('dinner:')) return [['cook','Start cooking'],['delay','Delay']];
  if (key.startsWith('late:') && !key.includes(':cancel:')) return [['ack','Acknowledge'],['adjust','Adjust dinner']];
  if (key.startsWith('date:') && m.arg) return [['accept','Accept'],['suggest','Suggest another time']];
  if (key.startsWith('request:') || (key.startsWith('miss:') && m.arg)) return [['add','Add to list'],['have','Already have it']];
  return [];
}
function bundleKey(n,m){
  if(n.bundle===false||!['meals','schedule','events','together','travel'].includes(m.cat)||choices(m).length||m.k?.startsWith('request:'))return '';
  const topic=m.cat==='together'&&m.k?.startsWith('verse:')?'love':m.cat;
  return topic+'-'+Math.floor(m.at/900000);
}
function phoneNotice(n,m,id) {
  const base={bundle:bundleKey(n,m),at:m.at,due:m.due,url:`/dayweave/#n=${id}`,tag:`dw-${id}`};
  return n.preview==='private' ? {...base,title:'DayWeaver',body:'You have something new.'} :
    {...base,title:m.title,body:m.body||'',actions:choices(m).map(([action,title])=>({action,title}))};
}
async function respond(env,me,id,b) {
  const db=env.ARCADE;
  const row=await db.prepare('SELECT * FROM dw_inbox WHERE id = ? AND user_id = ?').bind(id,me.id).first();
  if(!row || !choices(row).some(([a])=>a===b.reply))return json({error:'This action is no longer available.'},400);
  const other=(await users(db)).find(u=>u.id!==me.id);
  if(!other)return json({error:'No partner connected.'},400);
  let message, detail=row.body, act='go',arg='home';
  if(b.reply==='ack') message='saw your running-late update';
  else if(b.reply==='have'||b.reply==='add'){
    message=b.reply==='have'?'already has this':'added this to groceries';
    act='openGroceries'; detail=row.arg;
    if(!row.k.startsWith('request:'))return json({error:'Not a grocery request.'},400);
  } else if(b.reply==='accept'||b.reply==='suggest'){
    const event=(await items(db,['event'])).event.find(e=>e.id===row.arg && e.owner===other.id && e.visibility!=='private' && e.category==='date');
    if(!event)return json({error:'This date is no longer available.'},400);
    act='eventOpen'; arg=event.id;
    message='accepted your date'; detail=event.title+' · '+dayName(event.date);
    if(b.reply==='suggest'){
      const date=String(b.date||''),time=String(b.time||'');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||addDays(date,0)!==date||!HM.test(time))return json({error:'Pick a date and time.'},400);
      message='suggested another time';detail=event.title+' · '+dayName(date)+' at '+tfmt(tmin(time));
    }
  } else return json({error:'Unknown reply.'},400);
  const sent=await notify(env,other.id,{cat:row.cat,title:me.name+' '+message,body:detail,act,arg,k:'reply:'+me.id+':'+id});
  if(!sent)return json({error:'Already answered or your partner has this category off.'},409);
  await db.prepare('UPDATE dw_inbox SET read=1 WHERE user_id=? AND id=?').bind(me.id,id).run();
  return json({ok:true});
}
function sleepPrefs(user) {
  try { return (typeof user.prefs === 'string' ? JSON.parse(user.prefs) : user.prefs)?.sleep; }
  catch { return null; }
}
export function duringShift(shifts,id,iso,min){
  return shifts.some(s=>s.owner===id&&s.status==='scheduled'&&s.start&&s.end&&
    ((s.date===iso&&min>=tmin(s.start)&&(s.overnight||min<tmin(s.end)))||
    (s.overnight&&s.date===addDays(iso,-1)&&min<tmin(s.end))));
}
async function quietForSleep(db,user,at,notice) {
  const p=sleepPrefs(user);
  const n=prefsOf(user);
  const important=['schedule','events','security'].includes(notice.cat)||choices(notice).length;
  const work=n.workQuiet&&!(n.importantPass&&important);
  if(!p?.quiet&&!work)return false;
  const {iso,min}=localNow(await tzOf(db),at);
  const shifts=!work&&p?.mode==='manual'?[]:(await items(db,['shift'])).shift;
  if(work&&duringShift(shifts,user.id,iso,min))return true;
  if(!p?.quiet)return false;
  return DWRest.windows(p,shifts,user.id,iso).some(w=>w.from<=min && min<w.to);
}
async function resendDue(env,u,n,now,min) {
  const db=env.ARCADE;
  const due=(await db.prepare('SELECT * FROM dw_inbox WHERE user_id=? AND read=0 AND snooze>0 AND snooze<=? LIMIT 30').bind(u.id,now).all()).results;
  for(const row of due){
    if(row.k.startsWith('petfeed:')){
      row.title=await refreshFeeding(db,row.k);
      if(!row.title)continue;
    }
    const claim=await db.prepare('UPDATE dw_inbox SET snooze=0, at=? WHERE id=? AND user_id=? AND snooze=? AND read=0').bind(now,row.id,u.id,row.snooze).run();
    if(claim.meta?.changes && catOn(n,row.cat) && (row.cat==='late'||(!inQuiet(n.quiet,min) && !await quietForSleep(db,u,now,row))))await pushTo(env,u.id,phoneNotice(n,{...row,at:now},row.id));
  }
}

// ---------- send ----------
// A separate per-member key keeps completion independent of overdue reminders.
export async function feedingComplete(env,slot,tz){
  const db=env.ARCADE;
  const pets=(await items(db,['pet'])).pet.filter(p=>p.feedTimes?.includes(slot.time));
  const records=pets.map(p=>({name:p.name,feed:p.fed?.filter(f=>f.slot===slot.key).at(-1)}));
  if(!records.length||records.some(r=>!r.feed))return;
  const members=await users(db);
  const rows=records.sort((a,b)=>a.feed.at-b.feed.at).map(({name,feed})=>{
    const by=feed.sitter?feed.sitter+' (sitter)':members.find(u=>u.id===feed.by)?.name||'Household member';
    const stamp=localNow(tz,feed.at);
    return [name,by,(stamp.iso===slot.key.slice(0,10)?'':stamp.iso+' ')+tfmt(stamp.min)];
  });
  const arg=JSON.stringify({slot:slot.key,rows});
  const meal=tfmt(tmin(slot.time));
  const title=meal+' feeding complete · '+rows.length+' of '+rows.length+' fed';
  const body=rows.map(([name,by,time])=>name+' · '+by+' · '+time).join('\n');
  await Promise.allSettled(members.filter(u=>ruleOn(prefsOf(u),'petComplete')).map(u=>
    notify(env,u.id,{cat:'pets',title,body,act:arg.length<=8000?'feedingSummary':'openPets',
      arg:arg.length<=8000?arg:'',k:'petcomplete:'+slot.key})));
}
async function users(db) { return (await db.prepare('SELECT id, name, prefs FROM dw_users').all()).results; }
// Add to someone's notification center (once per key) and, unless it's quiet hours or turned off, to their phones
export async function notify(env, uid, m, opt = {}) {
  const db = env.ARCADE; await notifyTables(db);
  const u = await db.prepare('SELECT id, prefs FROM dw_users WHERE id = ?').bind(uid).first(); if (!u) return false;
  const n = prefsOf(u); if (!catOn(n, m.cat)) return false;
  const k = String(m.k || `${m.cat}:${Date.now()}:${Math.random()}`).slice(0, 200);
  // the "already sent" record lives apart from the bell, so clearing a notification never makes it come back
  const once = await db.prepare('INSERT OR IGNORE INTO dw_sent (user_id, k, at) VALUES (?, ?, ?)').bind(uid, k, Date.now()).run();
  if (!once.meta?.changes) return false;
  const at=Date.now();
  const r = await db.prepare('INSERT OR IGNORE INTO dw_inbox (user_id, cat, title, body, act, arg, at, k) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(uid, m.cat, String(m.title).slice(0, 120), String(m.body || '').slice(0, 400), m.act || '', String(m.arg || '').slice(0,['pulseRead','feedingSummary'].includes(m.act)?8000:200), at, k).run();
  if (!r.meta?.changes) return false;  // already sent
  const id = r.meta.last_row_id;
  if(k.startsWith('petfeed:')){
    const title=await refreshFeeding(db,k);
    if(!title)return false;
    m={...m,title};
  }
  const min = opt.min ?? localNow(await tzOf(db)).min;
  if (m.cat !== 'late' && (inQuiet(n.quiet, min) || await quietForSleep(db,u,opt.at ?? Date.now(),m))) {await startTrace(db,uid,phoneNotice(n,{...m,at},id),'Quiet hours, shifts or sleep').catch(()=>{});await log(db,'push',uid,'Inbox only · quiet hours, shifts or sleep').catch(()=>{});return true;}
  await pushTo(env, uid, phoneNotice(n,{...m,at},id));
  return true;
}
// Keep only a trace token and subscription generation in the retry record.
// Re-read the inbox, account and preferences before the final attempt.
async function queueRetry(db,uid,sub,token,status){
 const device=await db.prepare('SELECT rowid AS rid,created FROM dw_push WHERE user_id=? AND endpoint=? AND auth=?').bind(uid,sub.endpoint,sub.auth).first();
 if(!device)return;
 const now=Date.now();
 await db.prepare('INSERT OR IGNORE INTO site_settings(key,value) VALUES(?,?)').bind('dw:retry:'+token,JSON.stringify({...device,due:now+(status===429?120000:30000),expires:now+300000})).run();
 await log(db,'push',uid,'Temporary failure · retry scheduled');
}
async function retryDue(env,now){
 const db=env.ARCADE;
 const jobs=(await db.prepare("SELECT key,value FROM site_settings WHERE key LIKE 'dw:retry:%' LIMIT 25").all()).results;
 for(const job of jobs){
   const {rid,created,due,expires}=JSON.parse(job.value);
   if(now<due)continue;
   const token=job.key.slice(9);
   const claim=await db.prepare('DELETE FROM site_settings WHERE key=? AND value=?').bind(job.key,job.value).run();
   if(!claim.meta.changes||now>expires)continue;
   const row=await db.prepare("SELECT i.*,t.due AS scheduled FROM dw_trace t JOIN dw_inbox i ON i.id=t.nid AND i.user_id=t.uid WHERE t.token=? AND t.accepted IS NULL AND t.received IS NULL AND t.opened IS NULL AND i.read=0 AND i.snooze<=?").bind(token,now).first();
   if(!row)continue;
   const u=await db.prepare('SELECT id,prefs FROM dw_users WHERE id=?').bind(row.user_id).first();
   if(!u)continue;
   const sub=await db.prepare('SELECT endpoint,p256dh,auth FROM dw_push WHERE user_id=? AND rowid=? AND created=?').bind(u.id,rid,created).first();
   if(!sub)continue;
   const n=prefsOf(u);
   if(!catOn(n,row.cat)||row.cat!=='late'&&(inQuiet(n.quiet,localNow(await tzOf(db),now).min)||await quietForSleep(db,u,now,row)))continue;
   if(row.k.startsWith('petfeed:')){
     row.title=await refreshFeeding(db,row.k);
     if(!row.title)continue;
   }
   await deliverPhone(env,u.id,sub,phoneNotice(n,{...row,due:row.scheduled,at:now},row.id),true);
 }
}

// When the push service drops someone's last phone, say so in their bell and tell the other person once a day, so a
// silent phone gets noticed in hours, not days. Only the fact that alerts aren't reaching the phone is shared.
async function phoneLost(env,uid){
  const db=env.ARCADE;
  if((await db.prepare('SELECT COUNT(*) AS n FROM dw_push WHERE user_id=?').bind(uid).first()).n)return;
  const me=await db.prepare('SELECT name FROM dw_users WHERE id=?').bind(uid).first();if(!me)return;
  const day=new Date().toISOString().slice(0,10);
  await notify(env,uid,{cat:'system',k:`phonelost:${uid}:${day}`,title:'📵 Notifications stopped reaching your phone',body:'Open DayWeaver on your phone and it reconnects on its own. If it doesn’t, tap the bell, then Notification settings.',act:'openNotifySettings'});
  for(const o of (await db.prepare('SELECT id FROM dw_users WHERE id<>?').bind(uid).all()).results)
    await notify(env,o.id,{cat:'system',k:`phonelost:${uid}:${day}`,title:`📵 ${me.name}’s phone isn’t getting DayWeaver notifications`,body:`It reconnects on its own when ${me.name} opens DayWeaver. If it doesn’t, the bell › Notification settings turns it back on.`});
}
async function deliverPhone(env,uid,sub,msg,retry=false) {
  const token=await startTrace(env.ARCADE,uid,msg,'Submitted',sub.endpoint).catch(()=>null);
  if(token)msg={...msg,token};
  let status=0;
  for(let i=0;i<(retry?1:2);i++){
    try {status=await sendOne(env,sub,msg,'dw_push')} catch {status=0}
    if(status>=200 && status<300){
      await finishTrace(env.ARCADE,token,status).catch(()=>{});
      await log(env.ARCADE,'push',uid,'Accepted by push service'+(i?' after retry':'')).catch(()=>{});
      return true;
    }
    if(status===404 || status===410){
      await env.ARCADE.prepare('DELETE FROM dw_push WHERE endpoint=? AND user_id=? AND auth=?').bind(sub.endpoint,uid,sub.auth).run();
      await phoneLost(env,uid).catch(()=>{});
      break;
    }
    if(status && status<500 && status!==408)break;
    if(!retry&&!i)await new Promise(resolve=>setTimeout(resolve,400));
  }
  await finishTrace(env.ARCADE,token,status).catch(()=>{});
  if(!retry&&token&&/^dw-\d+$/.test(msg.tag)&&(!status||status===408||status===429||status>=500))
    await queueRetry(env.ARCADE,uid,sub,token,status).catch(()=>{});
  await log(env.ARCADE,'push',uid,'Phone delivery failed · '+([410,404].includes(status)?'phone registration expired':status===429?'rate limited':status>=500?'temporary provider error':status||'connection error')).catch(()=>{});
  return false;
}
async function pushTo(env, uid, msg) {
  if (typeof fetch !== 'function') return;
  const subs = (await env.ARCADE.prepare('SELECT endpoint, p256dh, auth FROM dw_push WHERE user_id = ?').bind(uid).all()).results;
  if(!subs.length)await startTrace(env.ARCADE,uid,msg,'No connected phone').catch(()=>{});
  if(!subs.length)await log(env.ARCADE,'push',uid,'Inbox only · no connected phone').catch(()=>{});
  await Promise.allSettled(subs.map(sub=>deliverPhone(env,uid,sub,msg)));
}

function feedingTitle(names,total){
  const who=names.length>2?names.slice(0,-1).join(', ')+' and '+names.at(-1):names.join(' and ');
  const prefix=total>names.length?(total-names.length)+' of '+total+' fed · ':'';
  return prefix+who+(names.length>1?' haven’t':' hasn’t')+' been fed';
}
// A reminder belongs to the whole household. Keep the dedupe key when it is resolved.
export async function refreshFeeding(db,key){
  const time=key.slice(-5),slot=key.slice(8);
  const pets=(await items(db,['pet'])).pet;
  const hungry=pets.filter(p=>p.feedTimes?.includes(time)&&!p.fed?.some(f=>f.slot===slot)).map(p=>p.name);
  if(!hungry.length){
    await db.prepare('DELETE FROM dw_inbox WHERE k=?').bind(key).run();
    return '';
  }
  const title=feedingTitle(hungry,pets.filter(p=>p.feedTimes?.includes(time)).length).slice(0,120);
  await db.prepare('UPDATE dw_inbox SET title=? WHERE k=? AND title<>?').bind(title,key,title).run();
  return title;
}

// ---------- API: notification center and devices ----------
export async function inbox(env, me) {
  const db = env.ARCADE; await notifyTables(db); const now = Date.now();
  const feeds=await db.prepare("SELECT DISTINCT k FROM dw_inbox WHERE user_id=? AND k LIKE 'petfeed:%' AND (read=0 OR snooze>0) LIMIT 20").bind(me.id).all();
  for(const row of feeds.results)await refreshFeeding(db,row.k);
  const items = (await db.prepare('SELECT id, cat, title, body, act, arg, at, read, snooze, k FROM dw_inbox WHERE user_id = ? AND snooze <= ? ORDER BY at DESC LIMIT 100').bind(me.id, now).all()).results;
  const settings=cleanNotify({},me.prefs.notify||{});
  for (const item of items) {
    item.bundle=bundleKey(settings,item);
    item.choices = item.read ? [] : choices(item);
    if(item.k.startsWith('request:'))item.request=true;
    delete item.k;
  }
  return json({ items, unread: items.filter(i => !i.read).length, cats: CATS, rules: Object.fromEntries(Object.entries(RULES).map(([k, [c, label, on]]) => [k, { cat: c, label, on }])), notify: cleanNotify({}, me.prefs.notify || {}), key: await publicKey(env).catch(() => ''), devices: (await db.prepare('SELECT COUNT(*) AS n FROM dw_push WHERE user_id = ?').bind(me.id).first()).n });
}
export async function unreadCount(db, uid) { try { return (await db.prepare('SELECT COUNT(*) AS n FROM dw_inbox WHERE user_id = ? AND read = 0 AND snooze <= ?').bind(uid, Date.now()).first()).n; } catch { return 0; } }
export async function inboxAct(env, me, b) {
  const db = env.ARCADE; await notifyTables(db);
  if (b?.requestItem) {
    const item=String(b.requestItem).trim().slice(0,60);
    const partner=(await users(db)).find(u=>u.id!==me.id);
    if(!partner||!item)return json({error:'Enter an item and connect your partner first.'},400);
    const sent=await notify(env,partner.id,{cat:'meals',title:me.name+' requested groceries',body:item,act:'openGroceries',arg:item,k:'request:'+me.id+':'+localNow(await tzOf(db)).iso+':'+item.toLowerCase()});
    return sent?json({ok:true}):json({error:'Already requested today or meal alerts are off.'},409);
  }
  if (b?.all) { await db.prepare('UPDATE dw_inbox SET read = 1 WHERE user_id = ?').bind(me.id).run(); return json({ ok: true }); }
  if (b?.clearAll) { await db.prepare('DELETE FROM dw_inbox WHERE user_id = ? AND snooze <= ?').bind(me.id, Date.now()).run(); return json({ ok: true }); }
  const id = Number(b?.id); if (!id) return json({ error: 'Bad request.' }, 400);
  if (b.reply) return respond(env,me,id,b);
  if (b.snooze) { const until = Math.min(Date.now() + 7 * 864e5, Math.max(Date.now() + 60000, Number(b.snooze) || 0)); await db.prepare('UPDATE dw_inbox SET snooze = ?, read = 0 WHERE id = ? AND user_id = ?').bind(until, id, me.id).run(); return json({ ok: true }); }
  if (b.remove) { await db.prepare('DELETE FROM dw_inbox WHERE id = ? AND user_id = ?').bind(id, me.id).run(); return json({ ok: true }); }
  await db.prepare('UPDATE dw_inbox SET read = ? WHERE id = ? AND user_id = ?').bind(b.read === false ? 0 : 1, id, me.id).run();
  return json({ ok: true });
}
export async function pushDevice(env, me, b) {
  const db = env.ARCADE; await notifyTables(db);
  if (b?.off) { await db.prepare('DELETE FROM dw_push WHERE endpoint = ? AND user_id = ?').bind(String(b.endpoint || ''), me.id).run(); return json({ ok: true }); }
  const s = cleanSub(b?.sub); if (!s) return json({ error: 'That device can’t get notifications.' }, 400);
  const known=await db.prepare('SELECT user_id FROM dw_push WHERE endpoint=?').bind(s.endpoint).first();
  if(b.refresh){
    if(known?.user_id!==me.id)return json({registered:false});
    await db.prepare('UPDATE dw_push SET p256dh=?,auth=? WHERE endpoint=? AND user_id=? AND (p256dh<>? OR auth<>?)').bind(s.p256dh,s.auth,s.endpoint,me.id,s.p256dh,s.auth).run();
    let trouble='';
    try{
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s.endpoint));
      const suffix=Array.from(new Uint8Array(hash,0,3),x=>x.toString(16).padStart(2,'0')).join('');
      const now=Date.now(),last=Number((await db.prepare("SELECT value FROM site_settings WHERE key='dw:background'").first())?.value);
      const recent=(await db.prepare("SELECT outcome,submitted,accepted,received FROM dw_trace t JOIN dw_delivery d ON d.token=t.token WHERE t.uid=? AND substr(d.device,-6)=? AND t.checked>? ORDER BY t.checked DESC LIMIT 5").bind(me.id,suffix,now-86400000).all()).results;
      if(last&&now-last>600000)trouble='Background scheduler delayed';
      else if(recent.filter(r=>r.outcome.startsWith('Failed')).length>=2)trouble='Repeated push failures';
      else if(recent.filter(r=>r.received&&r.received-r.submitted>60000).length>=2)trouble='Repeated push delays';
      else if(recent.filter(r=>r.accepted&&!r.received&&now-r.accepted>300000).length>=2)trouble='Missing device confirmations';
    }catch{}
    return json({registered:true,trouble});
  }
  if (known?.user_id!==me.id && (await db.prepare('SELECT COUNT(*) AS n FROM dw_push WHERE user_id = ?').bind(me.id).first()).n >= 10) await db.prepare('DELETE FROM dw_push WHERE endpoint IN (SELECT endpoint FROM dw_push WHERE user_id = ? ORDER BY created LIMIT 1)').bind(me.id).run();
  await db.prepare('INSERT INTO dw_push (endpoint, user_id, p256dh, auth, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth').bind(s.endpoint, me.id, s.p256dh, s.auth, Date.now()).run();
  if(b.test){
    const ok=await deliverPhone(env,me.id,s,{title:'DayWeaver test',body:'Phone notifications are working on this device.',url:'/dayweave/',tag:'dw-device-test'});
    if(!ok)return json({error:'Push service did not accept the test. Try turning notifications off and back on for this phone.'},502);
  }
  return json({ok:true,registered:true});

}
export async function autoHistory(env, me) {
  const db = env.ARCADE; await notifyTables(db);
  return json({ log: (await db.prepare('SELECT at, rule, result FROM dw_autolog WHERE user_id = ? ORDER BY id DESC LIMIT 60').bind(me.id).all()).results });
}

// ---------- events that happen right away (called after saves) ----------
export async function onSaved(env, me, kind, d, wasNew) {
  // a new or moved shift, plan, event or surprise: check the next three weeks for clashes right away (works before a partner joins too)
  if (['shift', 'event', 'plan', 'surprise'].includes(kind)) { const { clashNotify } = await import('./dayweave-clash.js'); await clashNotify(env); }
  try {
    const db = env.ARCADE, other = await db.prepare('SELECT id, prefs FROM dw_users WHERE id != ? LIMIT 1').bind(me.id).first(); if (!other) return;
    if(kind==='favor'){
      if(d.state==='later')return;
      const verb={pending:'sent you a request',accepted:'accepted your request',declined:'can’t do it today',done:'marked it done',withdrawn:'withdrew a request'}[d.state];
      return notify(env,other.id,{cat:'chores',title:me.name+' '+verb,body:d.title,act:'favors',arg:d.id,k:'favor:'+d.id+':'+d.version});
    }
    const n = prefsOf(other), day = localNow(await tzOf(db)).iso;  // change notes: at most once a day per person
    if (kind === 'late') {
      if (d.cancelled) return notify(env, other.id, { cat: 'late', title: `${me.name} is back on time`, body: 'The running-late alert was cancelled.', act: 'go', arg: 'home', k: `late:${d.id}:cancel:${d.version || 0}` });
      return notify(env, other.id, { cat: 'late', title: `${me.name} is running ${d.minutes} min late`, body: [d.arrive ? `Arriving around ${tfmt(tmin(d.arrive))}` : '', d.message].filter(Boolean).join(' · '), act: 'go', arg: 'home', k: `late:${d.id}:${d.version || 0}` });
    }
    if (kind === 'mood' && ['rainy', 'stormy'].includes(d.weather) && ruleOn(n, 'moodRough')) return notify(env, other.id, { cat: 'together', title: d.weather === 'stormy' ? `⛈️ ${me.name} needs extra love today` : `🌧️ ${me.name}’s day is rough`, body: d.note ? `“${d.note}” — maybe check in?` : 'Maybe check in?', act: 'moodCare', k: `mood:${me.id}:${day}:${d.weather}` });
    if (kind === 'status' && d.state === 'home' && ruleOn(n, 'safeHome')) return notify(env, other.id, { cat: 'safe', title: `🏠 ${me.name} made it home`, body: d.text || '', act: 'go', arg: 'home', k: `home:${me.id}:${day}` });
    if (kind === 'surprise' && wasNew) return notify(env, other.id, { cat: 'together', title: `🎁 ${me.name} is planning a surprise for you`, body: `${dayName(d.date)} at ${tfmt(tmin(d.time))} — keep it free!`, act: 'surpriseOpen', arg: d.id, k: `surprise:${d.id}` });
    if (kind === 'handoff' && wasNew && d.tease) return notify(env, other.id, { cat: 'together', title: `${me.name} left you a note 💌`, body: `It unlocks ${d.label || 'later'}.`, act: 'go', arg: 'home', k: `handoff-tease:${d.id}` });
    if (kind === 'shift' && ruleOn(n, 'partnerSchedule')) return notify(env, other.id, { cat: 'schedule', title: `${me.name} updated ${d.scheduleFor===other.id?'your':'their'} work schedule`, body: d.date ? `Including ${dayName(d.date)}` : '', act: 'go', arg: 'calendar', k: `sched:${me.id}:${day}${d.scheduleFor===other.id?':managed':''}` });
    if (kind === 'plan' && wasNew && d.status === 'open' && ruleOn(n, 'dateAdded')) return notify(env, other.id, { cat: 'together', title: `${me.name} added a loose plan 💜`, body: `${d.title} · ${dayName(d.date)}${d.part && d.part !== 'anytime' ? `, ${d.part}` : ''}`, act: 'planOpen', arg: d.id, k: `plan:${d.id}` });
    if (kind === 'event' && d.category === 'date' && wasNew && d.visibility !== 'private' && ruleOn(n, 'dateAdded')) return notify(env, other.id, { cat: 'together', title: `${me.name} planned a date night 💜`, body: `${d.title} · ${dayName(d.date)}${d.start ? `, ${tfmt(tmin(d.start))}` : ''}`, act: 'eventOpen', arg: d.id, k: `date:${d.id}` });
  } catch {}
}

// ---------- the timed check ----------
async function items(db, kinds) {
  const out = {}; for (const k of kinds) out[k] = [];
  const rows = (await db.prepare(`SELECT id, kind, owner, updated, data FROM dw_items WHERE deleted = 0 AND kind IN (${kinds.map(() => '?').join(',')})`).bind(...kinds).all()).results;
  for (const r of rows) { try { out[r.kind].push({ id: r.id, owner: r.owner, ...JSON.parse(r.data), _at: r.updated }); } catch {} }
  return out;
}
const log = (db, rule, uid, result) => db.prepare('INSERT INTO dw_autolog (at, rule, user_id, result) VALUES (?, ?, ?, ?)').bind(Date.now(), rule, uid, String(result).slice(0, 300)).run();
// Free time together from confirmed schedules only (same rules as the app)
export function freeAfter5(D,iso,ids){
  if(ids.length!==2)return null;
  const day=DWMatch.calendar(D,ids.map(id=>({id,sleep:D.sleep?.get(id),buffers:D.buffers?.get(id)})),D.now).day(iso);
  return day.known?DWMatch.gaps(day.rows,1020,1380,120)[0]||null:null;
}
// rough hours for a loose plan's part of the day (minutes from midnight); "sometime" never clashes
const PART_MIN = { morning: [6 * 60, 12 * 60], afternoon: [12 * 60, 17 * 60], evening: [17 * 60, 21 * 60], tonight: [19 * 60, 23 * 60 + 30] };
const IN_WINDOW = (now, at, span = 180) => now >= at && now < at + span;
// Only the installed release can be announced. Concurrent checks use the same per-user key.
export const installedRelease='5.0.0';
export async function announceRelease(env) {
  const release=installedRelease, db=env.ARCADE, key='release:'+release;
  await notifyTables(db);
  const pending=await db.prepare('SELECT id FROM dw_users u WHERE NOT EXISTS (SELECT 1 FROM dw_sent WHERE user_id=u.id AND k=?)').bind(key).all();
  for(const u of pending.results)await notify(env,u.id,{cat:'releases',k:key,act:'dwUpdates',
    title:'DayWeaver v'+release+' is available',
    body:'Open the Update Center to see what changed and reload the app.'});
}
export async function runTick(env, nowMs = Date.now(), force = false) {
  const db = env.ARCADE; if (!db) return { ran: false };
  await notifyTables(db);
  const slot = String(Math.floor(nowMs / 60000));
  if (!force) {
    await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('dw:tick', '')").run();
    const c = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'dw:tick' AND value != ?").bind(slot, slot).run();
    if (!c.meta?.changes) return { ran: false };
  }
  try {
  const U = await users(db); if (!U.length) return { ran: true, sent: 0 };
  const tz = await tzOf(db), L = localNow(tz, nowMs), today = L.iso, tomorrow = addDays(today, 1);
  const WX = {};  // today's forecast, fetched at most once per tick and only if an outdoor plan needs it
  const D = await items(db, ['favor','shift', 'event', 'meal', 'recipe', 'gitem', 'task', 'routine', 'inv', 'countdown', 'travel', 'vehicle', 'pet', 'sitter', 'handoff', 'status', 'raincheck', 'leftover', 'plan', 'dateidea', 'surprise']);
  D.now=L;D.buffers=new Map(U.map(u=>[u.id,(typeof u.prefs==="string"?JSON.parse(u.prefs||"{}"):u.prefs)?.buffers]));
  D.sleep = new Map(U.map(u=>[u.id,sleepPrefs(u)]));
  const hh = {}; for (const r of (await db.prepare('SELECT k, v FROM dw_household').all()).results) hh[r.k] = r.v;
  let sent = 0;
  const dueAt=delta=>Math.floor(nowMs/60000)*60000-delta*60000;
  const send = async (u, rule, m) => { try { if (await notify(env, u.id, m, { min: L.min, at: nowMs })) { sent++; await log(db, rule, u.id, m.title); } } catch (e) { await log(db, rule, u.id, 'failed: ' + (e?.message || e)).catch(() => {}); } };
  try { await checkWatches(db,D,U,L,send); } catch(e) { console.warn('Schedule watch check failed',e.name); }
  const ids = U.map(u => u.id), nameOf = id => (U.find(u => u.id === id) || {}).name || '';
  for(const f of D.favor)if(f.state==='later'&&f.later<=nowMs&&nowMs-f.later<86400000){
    const user=U.find(u=>u.id===f.to);
    if(user)await send(user,'favor',{cat:'chores',title:'A request from '+nameOf(f.owner),body:f.title,act:'favors',arg:f.id,k:'favor-later:'+f.id+':'+f.later});
  }
  // shift-end notes: tell the recipient the moment one unlocks (always on; it's a message from the other person)
  // A household-local evening report uses only the pets included on this link.
  if(L.min>=22*60)for(const s of D.sitter){
    if(today<s.from||today>s.to)continue;
    const selected=D.pet.filter(p=>s.pets.includes(p.id));
    const meals=selected.flatMap(p=>(p.feedTimes||[]).map(time=>p.fed?.some(f=>f.slot===today+'@'+time)));
    const tasks=D.task.filter(t=>s.pets.includes(t.petId)&&(t.history?.at(-1)?.day===today||(!t.done&&t.due&&t.due<=today)));
    const photos=(s.log||[]).filter(x=>x.photo&&localNow(tz,x.at).iso===today).length;
    const check=s.checkins?.find(c=>c.day===today);
    const body=[meals.filter(Boolean).length+' of '+meals.length+' meals recorded',tasks.filter(t=>t.history?.at(-1)?.day===today).length+' of '+tasks.length+' tasks done',photos+' photos',check?'Checked in by '+check.name:'No check-in'].join(' · ');
    for(const u of U)await send(u,'sitterDaily',{cat:'pets',title:'Sitter summary · '+today,body,act:'openSitter',k:'sitterdaily:'+s.id+':'+today});
  }
  for (const h of D.handoff) if (h.unlockAt <= nowMs && h.unlockAt > nowMs - 6 * 3600000) { const u = U.find(x => x.id === h.to); if (u) await send(u, 'handoff', { cat: 'together', title: `💌 A note from ${nameOf(h.owner)}`, body: h.label || 'It just unlocked.', act: 'handoffOpen', arg: h.id, k: `handoff:${h.id}` }); }
  { const { clashNotify } = await import('./dayweave-clash.js'); await clashNotify(env, nowMs); }
  // surprises: each hint the moment it's let out, then the reveal (always on; they come from the other person)
  for (const x of D.surprise) { const u = U.find(y => y.id === x.to); if (!u) continue;
    for (const h of x.hints || []) if (h.at <= nowMs && h.at > nowMs - 6 * 3600000 && h.at < x.revealAt) await send(u, 'surpriseHint', { cat: 'together', title: `🎁 A new hint from ${nameOf(x.owner)}`, body: h.text, act: 'surpriseOpen', arg: x.id, k: `surprise-hint:${x.id}:${h.id}` });
    if (x.revealAt <= nowMs && x.revealAt > nowMs - 6 * 3600000) await send(u, 'surpriseReveal', { cat: 'together', title: `🎉 Surprise! ${x.title}`, body: [x.place, `${tfmt(tmin(x.time))}`].filter(Boolean).join(' · '), act: 'surpriseOpen', arg: x.id, k: `surprise-reveal:${x.id}` }); }
  for (const u of U) {
    const n = prefsOf(u), on = r => ruleOn(n, r), partner = U.find(x => x.id !== u.id);
    try { await resendDue(env,u,n,nowMs,L.min); } catch (e) { await log(db,'snooze',u.id,'failed').catch(()=>{}); }
    try {
      if(catOn(n,'together')&&String(u.prefs).includes('"little"')){
        try{await (await import('./dayweave-little.js')).morningLove(env,u,L,send)}catch(e){console.warn('Morning love unavailable',e.name)}
      }
      // feeding time + 30 min: any pet not marked fed for that meal (one note per meal, to both of you)
      if (on('petFeed')) { const pets = D.pet.filter(x => (x.feedTimes || []).length);
        for (const ft of [...new Set(pets.flatMap(x => x.feedTimes))]) { const minute=L.min<tmin(ft)?L.min+1440:L.min; if (!IN_WINDOW(minute,tmin(ft)+30,60)) continue;
          const slot = `${minute>=1440?addDays(today,-1):today}@${ft}`, hungry = pets.filter(x => x.feedTimes.includes(ft) && !(x.fed || []).some(f => f.slot === slot)).map(x => x.name);
          if (hungry.length) await send(u, 'petFeed', {due:dueAt(minute-tmin(ft)-30), cat: 'pets', title: feedingTitle(hungry,pets.filter(p=>p.feedTimes.includes(ft)).length), body: `${tfmt(tmin(ft))} feeding · mark each pet as fed after they eat`, act: 'openPets', arg: hungry.length===1?pets.find(p=>p.name===hungry[0]&&p.feedTimes.includes(ft)&&!p.fed?.some(f=>f.slot===slot))?.id||'':'', k: `petfeed:${slot}` }); } }
      if(n.briefing&&catOn(n,'digest')&&IN_WINDOW(L.min,tmin(n.briefing),120)){
        await send(u,'briefing',{due:dueAt(L.min-tmin(n.briefing)),cat:'digest',title:'Tomorrow · '+dayName(tomorrow),body:tomorrowText(D,U,u,tomorrow),act:'go',arg:'calendar',k:'briefing:'+tomorrow});
      }
      // daily question: a gentle nudge at 6 PM if you haven't answered (no streaks, so never more than this)
      if (on('qaDaily') && U.length > 1 && IN_WINDOW(L.min, 18 * 60)) {
        const { ensureToday } = await import('./dayweave-questions.js'), qid = await ensureToday(env, u.id);
        const q = await db.prepare('SELECT data FROM dw_items WHERE id = ?').bind(qid).first(), qd = q ? JSON.parse(q.data) : null;
        if (qd && !(qd.answers || {})[u.id]) await send(u, 'qaDaily', {due:dueAt(L.min-1080), cat: 'together', title: '💬 Today’s question', body: qd.text, act: 'openQA', arg: qid, k: `qa-daily:${qid}` });
      }
      // daily digest at the person's chosen time
      if (n.digest && catOn(n, 'digest') && IN_WINDOW(L.min, tmin(n.digest))) {
        const lines = [];
        for (const p of U) { const sh = D.shift.filter(s => s.owner === p.id && s.date === today).sort((a, b) => a.start.localeCompare(b.start)); lines.push(`${p.id === u.id ? 'You' : p.name}: ${sh.length ? sh.map(s => s.start ? `${tfmt(tmin(s.start))}–${tfmt(tmin(s.end))}` : ({ off: 'day off', pto: 'PTO', sick: 'sick day', vacation: 'vacation' }[s.status] || s.status)).join(', ') : 'not confirmed'}`); }
        { const off = d => { const sh = D.shift.filter(x => x.owner === u.id && x.date === d); return sh.length && sh.every(x => ['off', 'pto', 'vacation'].includes(x.status)); };
          if (!off(today)) for (let i = 1; i <= 14; i++) { const d = addDays(today, i); if (off(d)) { lines.push(i === 1 ? 'You’re off tomorrow 🎉' : `Next day off: ${dayName(d).split(',')[0]} (${i} days)`); break; } } }
        const dinner = D.meal.filter(m => m.date === today && m.slot === 'dinner').map(m => m.name);
        lines.push(`Dinner: ${dinner.length ? dinner.join(', ') : 'not planned'}`);
        const ev = D.event.filter(e => e.date === today && (e.owner === u.id || e.visibility !== 'private')); if (ev.length) lines.push(`${ev.length} on the calendar`);
        const due = D.task.filter(t => !t.done && t.due && t.due <= today && (t.assign !== 'person' || t.who === u.id) && (t.assign !== 'rotate' || t.who === u.id)); if (due.length) lines.push(`${due.length} chore${due.length === 1 ? '' : 's'} due${due.some(t => t.petId) ? ' (incl. pet care)' : ''}`);
        const free = freeAfter5(D, today, ids); if (free) lines.push(`Both free ${tfmt(free[0])}–${tfmt(free[1])}`);
        const soon = D.countdown.map(c => ({ c, d: c.annual ? (() => { let x = today.slice(0, 4) + c.date.slice(4); if (x < today) x = (Number(today.slice(0, 4)) + 1) + c.date.slice(4); return x; })() : c.date })).filter(x => x.d >= today && daysBetween(today, x.d) <= 7);
        if (soon.length) lines.push(soon.map(x => `${x.c.title} in ${daysBetween(today, x.d)}d`).join(', '));
        await send(u, 'digest', {due:dueAt(L.min-tmin(n.digest)), cat: 'digest', title: `Your day · ${dayName(today)}`, body: lines.join(' · '), act: 'dailyBrief', arg: '', k: `digest:${today}` });
      }
      // safe home: a shift that ended 45 min – 3 h ago with no "made it home" since
      { const yest = addDays(today, -1);
        for (const s of D.shift.filter(x => x.owner === u.id && ['scheduled', 'completed'].includes(x.status) && x.end && ((x.date === today && !x.overnight && tmin(x.end) > tmin(x.start)) || (x.date === yest && x.overnight)))) {
          const endMin = tmin(s.end), since = L.min - endMin; if (since < 45 || since >= 180) continue;
          const endedAt = nowMs - since * 60000, home = D.status.some(x => x.owner === u.id && x.state === 'home' && x._at >= endedAt);
          if (home) continue;
          if (on('safeAsk')) await send(u, 'safeAsk', { cat: 'safe', title: 'Did you get home okay? 🏠', body: partner ? `Tap to let ${partner.name} know.` : 'Tap to check in.', act: 'homeSafe', k: `safeask:${s.id}:${today}` });
          if (partner && since >= 90 && ruleOn(prefsOf(partner), 'safePartner')) await send(partner, 'safePartner', { cat: 'safe', title: `${u.name} hasn’t checked in yet`, body: `Their shift ended at ${tfmt(endMin)}. Maybe give them a call.`, act: 'go', arg: 'home', k: `safep:${s.id}:${today}` });
        } }
      // rain checks: a planned date now clashes with a confirmed shift -> ask the planner
      if (on('rainClash')) for (const e of D.event.filter(x => x.category === 'date' && x.owner === u.id && x.date >= today && x.date <= addDays(today, 21))) {
        const a = e.allDay ? 0 : tmin(e.start), z = e.allDay ? 1440 : Math.max(a + 30, tmin(e.end));
        const clash = D.shift.find(sh => ids.includes(sh.owner) && sh.date === e.date && ['scheduled', 'completed'].includes(sh.status) && sh.start && tmin(sh.start) < z && (sh.overnight ? 1440 : tmin(sh.end)) > a);
        if (clash) await send(u, 'rainClash', { cat: 'together', title: `“${e.title}” clashes with ${clash.owner === u.id ? 'your' : `${nameOf(clash.owner)}’s`} shift`, body: `${dayName(e.date)}: work ${tfmt(tmin(clash.start))}–${tfmt(tmin(clash.end))}. Make it a rain check?`, act: 'eventOpen', arg: e.id, k: `clash:${e.id}:${clash.id}:${clash.start}${clash.end}` });
      }
      // loose plans: "tonight" / "evening" etc. now overlaps a confirmed shift -> tell whoever added it
      // clashes: checked the moment a shift, plan, event or surprise is saved, and again on each check (lib/dayweave-clash.js)
      // weather for today's outdoor loose plans: a rain nudge at 3 PM (with an indoor idea to swap in), and a sunset reminder
      { const outdoorToday = D.plan.filter(p => p.status === 'open' && p.date === today && isOutdoor(p, D.dateidea.find(i => i.id === p.ideaId)));
        if (outdoorToday.length && (on('planWeather') || on('planSunset'))) {
          const fc = WX.fc !== undefined ? WX.fc : (WX.fc = await forecast(db).catch(() => null));
          for (const p of outdoorToday) {
            const o = outlook(fc, today, p.part); if (!o) continue;
            if (on('planWeather') && IN_WINDOW(L.min, 15 * 60) && o.rain >= 50 && p.part !== 'morning') {
              const swap = D.dateidea.filter(i => isIndoor(i) && i.category !== 'restaurant' && i.id !== p.ideaId).sort((a, b) => (b.setting === 'indoor') - (a.setting === 'indoor'))[0];  // ones you marked indoors first
              await send(u, 'planWeather', { cat: 'together', title: `🌧️ ${o.rain}% chance of rain around ${tfmt(o.rainAt * 60)}`, body: swap ? `Swap “${p.title}” for ${swap.title}?` : `“${p.title}” might get wet. Move it to another day?`, act: 'planOpen', arg: p.id, k: `wx:${p.id}:${today}` });
            }
            const sun = o.sunset ? tmin(o.sunset) : null;
            if (on('planSunset') && sun && ['evening', 'tonight', 'anytime'].includes(p.part) && (o.rain ?? 0) < 40 && IN_WINDOW(L.min, sun - 60, 30))
              await send(u, 'planSunset', { cat: 'together', title: `🌅 Sunset at ${tfmt(sun)}`, body: `A good time for “${p.title}”${o.temp != null ? ` — about ${o.temp}°F` : ''}.`, act: 'planOpen', arg: p.id, k: `sunset:${p.id}:${today}` });
          }
        } }
      // rain checks come back when you're both free (checked at 10 AM, at most once a week each)
      if (on('rainFree') && partner && IN_WINDOW(L.min, 600)) {
        const open = D.raincheck.filter(r => r.status === 'open');
        if (open.length) for (let i = 1; i <= 7; i++) { const d = addDays(today, i), f = freeAfter5(D, d, ids); if (!f || D.event.some(e => e.date === d && e.category === 'date')) continue;
          const r = open[Math.floor(nowMs / 864e5) % open.length];
          await send(u, 'rainFree', { cat: 'together', title: `You’re both free ${dayName(d).split(',')[0]} ☔→☀️`, body: `Want to finally do “${r.title}”?`, act: 'rainPlan', arg: `${r.id}|${d}|${f[0]}|${f[1]}`, k: `rainfree:${r.id}:${today.slice(0, 8)}${Math.floor(Number(today.slice(8)) / 7)}` }); break; }
      }
      // leftovers: at 5 PM, anything still in the fridge that should be eaten by tomorrow
      if (on('leftoverSoon') && IN_WINDOW(L.min, 17 * 60)) {
        const due = D.leftover.filter(x => x.status === 'open' && (x.servings ?? 1) > 0 && x.expires >= today && x.expires <= tomorrow);
        if (due.length) await send(u, 'leftoverSoon', {due:dueAt(L.min-1020), cat: 'meals', title: due.length === 1 ? `🔥 Eat the ${due[0].name} ${due[0].expires === today ? 'tonight' : 'by tomorrow'}` : `🔥 ${due.length} leftovers to eat by tomorrow`, body: due.map(x => x.name).slice(0, 4).join(', '), act: 'openLeftovers', k: `leftover:${today}` });
      }
      // shifts and events coming up
      if (on('shiftSoon')) for (const s of D.shift) if (s.owner === u.id && s.date === today && s.start && IN_WINDOW(L.min, tmin(s.start) - 60, 30)) await send(u, 'shiftSoon', {due:dueAt(L.min-tmin(s.start)+60), cat: 'schedule', title: `Work at ${tfmt(tmin(s.start))}`, body: s.workplace || '', act: 'go', arg: 'calendar', k: `shift:${s.id}:${today}` });
      if (on('eventSoon')) for (const e of D.event) if (e.date === today && !e.allDay && e.start && (e.owner === u.id || (e.visibility !== 'private' && ['shared', 'date'].includes(e.category))) && IN_WINDOW(L.min, tmin(e.start) - 30, 30)) await send(u, 'eventSoon', {due:dueAt(L.min-tmin(e.start)+30), cat: 'events', title: `${e.title} at ${tfmt(tmin(e.start))}`, body: e.location || '', act: 'eventOpen', arg: e.id, k: `event:${e.id}:${today}` });
      // chores and routines
      if (on('taskDue')) for (const t of D.task) {
        if (t.done || t.due !== today) continue;
        const mine = t.assign === 'both' || t.assign === 'either' || t.who === u.id; if (!mine) continue;
        if (IN_WINDOW(L.min, t.time ? tmin(t.time) : 540)) await send(u, 'taskDue', {due:dueAt(L.min-(t.time?tmin(t.time):540)), cat: t.petId ? 'pets' : 'chores', title: t.title, body: t.assign === 'rotate' ? 'Your turn today' : t.assign === 'both' ? 'For both of you' : 'Due today', act: 'taskOpen', arg: t.id, k: `task:${t.id}:${today}` });
      }
      if (on('routineTime')) for (const r of D.routine) if (r.time && (!r.who || r.who === u.id) && IN_WINDOW(L.min, tmin(r.time), 60)) {
        const fq = r.rule?.freq || 'daily'; if (fq === 'weekly' && r.rule.days?.length && !r.rule.days.includes(L.dow)) continue;
        if ((r.progress?.[today] || []).length >= (r.steps || []).length && r.steps?.length) continue;
        await send(u, 'routineTime', {due:dueAt(L.min-tmin(r.time)), cat: 'chores', title: `Time for: ${r.name}`, body: `${(r.steps || []).length} steps`, act: 'routineOpen', arg: r.id, k: `routine:${r.id}:${today}` });
      }
      if(on('dinnerReady') && IN_WINDOW(L.min,tmin(n.dinnerTime),30)) {
        for(const meal of D.meal.filter(m=>m.date===today && m.slot==='dinner' && (!m.who?.length || m.who.includes(u.id)))) {
          await send(u,'dinnerReady',{due:dueAt(L.min-tmin(n.dinnerTime)),cat:'meals',title:'Time to start dinner',body:meal.name,act:'mealOpen',arg:meal.id,k:`dinner:${meal.id}:${today}`});
        }
      }
      // meals and time together
      if (on('noDinner') && IN_WINDOW(L.min, 900) && !D.meal.some(m => m.date === today && m.slot === 'dinner')) await send(u, 'noDinner', {due:dueAt(L.min-900), cat: 'meals', title: 'No dinner planned yet', body: 'Want to pick something?', act: 'openRandom', k: `nodinner:${today}` });
      if (on('freeTonight') && partner && IN_WINDOW(L.min, 930) && !D.event.some(e => e.date === today && e.category === 'date')) { const f = freeAfter5(D, today, ids); if (f) await send(u, 'freeTonight', {due:dueAt(L.min-930), cat: 'ideas', title: `You and ${partner.name} are both free tonight`, body: `${tfmt(f[0])} – ${tfmt(f[1])}. Plan something together?`, act: 'openDates', k: `free:${today}` }); }
      if (on('missingIngredients') && IN_WINDOW(L.min, 1080)) {
        const have = new Set([...D.inv.filter(i => i.qty > 0).map(i => i.name.toLowerCase()), ...D.gitem.filter(g => !g.done).map(g => g.name.toLowerCase())]);
        for (const m of D.meal.filter(x => (x.date === today || x.date === tomorrow) && x.recipeId)) {
          const r = D.recipe.find(x => x.id === m.recipeId); if (!r) continue;
          const miss = (r.ingredients || []).filter(g => ![...have].some(h => h.includes(g.name.toLowerCase()) || g.name.toLowerCase().includes(h)));
          if (miss.length) await send(u, 'missingIngredients', { cat: 'meals', title: `${m.name} needs ${miss.length} thing${miss.length === 1 ? '' : 's'}`, body: miss.slice(0, 5).map(g => g.name).join(', '), act: 'openGroceries', arg: m.id, k: `miss:${m.id}:${m.date}` });
        }
      }
      // pantry
      if (on('expiring') && IN_WINDOW(L.min, 540)) for (const i of D.inv.filter(x => x.expires && x.qty > 0 && daysBetween(today, x.expires) >= 0 && daysBetween(today, x.expires) <= 2)) {
        const recipes = D.recipe.filter(r => (r.ingredients || []).some(g => g.name.toLowerCase().includes(i.name.toLowerCase()) || i.name.toLowerCase().includes(g.name.toLowerCase()))).slice(0, 3).map(r => r.name);
        await send(u, 'expiring', { cat: 'pantry', title: `${i.name} ${i.expires === today ? 'should be used today' : `expires ${dayName(i.expires).split(',')[0]}`}`, body: recipes.length ? `Recipes that use it: ${recipes.join(', ')}` : '', act: 'openInv', k: `exp:${i.id}:${i.expires}` });
      }
      if (on('lowStock') && IN_WINDOW(L.min, 540)) {
        const listed = new Set(D.gitem.filter(g => !g.done).map(g => g.name.toLowerCase()));
        const low = D.inv.filter(i => i.min != null && i.min > 0 && i.qty <= i.min && !listed.has(i.name.toLowerCase()));
        if (low.length) await send(u, 'lowStock', { cat: 'pantry', title: `${low.length} thing${low.length === 1 ? '' : 's'} running low`, body: `${low.slice(0, 5).map(i => i.name).join(', ')} — add to groceries?`, act: 'openInv', arg: low.every(i => i.area === 'home') ? 'home' : 'pantry', k: `low:${low.map(i => i.id).sort().join(',')}:${today.slice(0, 8)}${Math.floor(Number(today.slice(8)) / 3)}` });
      }
      // occasions
      if (on('occasions') && IN_WINDOW(L.min, 600)) {
        const ann = hh.anniversary;
        if (ann) { let next = today.slice(0, 4) + ann.slice(4); if (next < today) next = (Number(today.slice(0, 4)) + 1) + ann.slice(4); const d = daysBetween(today, next); if ([7, 1, 0].includes(d)) await send(u, 'occasions', { cat: 'occasions', title: d === 0 ? 'Happy anniversary! 💞' : `Your anniversary is ${d === 1 ? 'tomorrow' : 'in a week'}`, body: d === 0 ? '' : 'Plan something special? Surprise Mode keeps it secret.', act: d === 0 ? 'go' : 'openSurprise', arg: d === 0 ? 'us' : '', k: `ann:${next}:${d}` }); }
        for (const c of D.countdown) {
          let next = c.date; if (c.annual) { next = today.slice(0, 4) + c.date.slice(4); if (next < today) next = (Number(today.slice(0, 4)) + 1) + c.date.slice(4); }
          const d = daysBetween(today, next), lead = c.remind || (['birthday', 'anniversary'].includes(c.category) ? 7 : 0);
          if ((lead && d === lead) || (['birthday', 'anniversary'].includes(c.category) && d === 1) || d === 0) await send(u, 'occasions', { cat: 'occasions', title: d === 0 ? `Today: ${c.title} 🎉` : `${c.title} in ${d} day${d === 1 ? '' : 's'}`, body: dayName(next), act: 'openCountdowns', k: `cd:${c.id}:${next}:${d}` });
        }
      }
      // vehicles (Mondays)
      if (on('vehicles') && L.dow === 1 && IN_WINDOW(L.min, 540)) {
        const due = [];
        for (const v of D.vehicle) {
          const nm = v.nickname || [v.make, v.model].filter(Boolean).join(' ');
          for (const r of v.rules || []) { let left = null, days = null; if (r.miles && r.lastMiles != null && v.mileage != null) left = r.lastMiles + r.miles - v.mileage; if (r.months && r.lastDate) { const x = new Date(r.lastDate + 'T12:00:00Z'); x.setUTCMonth(x.getUTCMonth() + r.months); days = daysBetween(today, x.toISOString().slice(0, 10)); } if ((left != null && left <= 500) || (days != null && days <= 30)) due.push(`${nm}: ${r.name}`); }
          for (const [k, t] of [['inspection', 'inspection'], ['registration', 'registration'], ['insurance', 'insurance renewal']]) if (v[k] && daysBetween(today, v[k]) <= 30) due.push(`${nm}: ${t} ${daysBetween(today, v[k]) < 0 ? 'overdue' : `in ${daysBetween(today, v[k])} days`}`);
        }
        if (due.length) await send(u, 'vehicles', { cat: 'vehicles', title: `${due.length} vehicle reminder${due.length === 1 ? '' : 's'}`, body: due.slice(0, 4).join(' · '), act: 'openGarage', k: `veh:${today}` });
      }
      // trips
      if (on('trips') && IN_WINDOW(L.min, 600)) for (const t of D.travel) {
        const d = daysBetween(today, t.start); if (![7, 2, 1].includes(d)) continue;
        const pk = t.packing || [], mine = pk.filter(p => p.who === u.id || p.who === 'both'), left = mine.filter(p => !p.done).length, prep = (t.prep || []).filter(p => !p.done).length;
        await send(u, 'trips', { cat: 'travel', title: d === 1 ? `${t.name} is tomorrow ✈️` : `${t.name} in ${d} days`, body: [pk.length ? `${left} thing${left === 1 ? '' : 's'} left to pack` : 'Start a packing list', prep ? `${prep} to do before you go` : ''].filter(Boolean).join(' · '), act: 'tripOpen', arg: t.id, k: `trip:${t.id}:${d}` });
      }
      // the week
      if (on('weeklyWeave') && L.dow === 0 && IN_WINDOW(L.min, 600)) await send(u, 'weeklyWeave', { cat: 'weekly', title: 'Plan the week together', body: 'Schedules, meals, chores and time together — about 10 minutes.', act: 'openWeave', k: `weave:${today}` });
      if (on('weeklyRecap') && L.dow === 0 && IN_WINDOW(L.min, 1140)) await send(u, 'weeklyRecap', { cat: 'weekly', title: 'Your week together', body: 'A look back at the last seven days.', act: 'openRecap', k: `recap:${today}` });
    } catch (e) { await log(db, 'tick', u.id, 'failed: ' + (e?.message || e)).catch(() => {}); }
  }
  // once a day: tidy old notifications, history and the deleted items' recovery window
  if (L.min >= 180 && L.min < 300) {
    const day = await db.prepare("SELECT value FROM site_settings WHERE key = 'dw:tidy'").first();
    if (day?.value !== today) {
      await db.prepare("INSERT INTO site_settings (key, value) VALUES ('dw:tidy', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(today).run();
      const cut = nowMs - 30 * 864e5;
      await db.batch([
        db.prepare('DELETE FROM dw_delivery WHERE at<?').bind(nowMs-30*864e5),
        db.prepare('DELETE FROM dw_trace WHERE checked<?').bind(nowMs-30*864e5),
        db.prepare('DELETE FROM dw_inbox WHERE at < ?').bind(nowMs - 60 * 864e5),
        db.prepare('DELETE FROM dw_autolog WHERE at < ?').bind(nowMs - 60 * 864e5),
        db.prepare("DELETE FROM dw_sent WHERE at < ? AND k NOT LIKE 'release:%'").bind(nowMs - 120 * 864e5),  // per-day keys never come back, so old ones can go
        db.prepare('DELETE FROM dw_items WHERE deleted > 0 AND deleted < ?').bind(cut),
        db.prepare("DELETE FROM site_settings WHERE key LIKE 'dw:reads:%' AND key < ?").bind('dw:reads:' + addDays(today, -7)),
        db.prepare("DELETE FROM site_settings WHERE key LIKE 'dw:fit:%' AND key < ?").bind('dw:fit:' + addDays(today, -7)),  // Fitness read counts (never dw:fitOwner: no colon after fit)
        db.prepare("DELETE FROM dw_items WHERE kind = 'eatround' AND updated < ?").bind(nowMs - 7 * 864e5),
        db.prepare("DELETE FROM site_settings WHERE key LIKE 'dw:places:%' AND CAST(json_extract(value, '$.at') AS INTEGER) < ?").bind(nowMs - 864e5),
        db.prepare("DELETE FROM site_settings WHERE key LIKE 'dw:spots:%' AND CAST(json_extract(value, '$.at') AS INTEGER) < ?").bind(nowMs - 864e5),
        db.prepare("DELETE FROM site_settings WHERE key LIKE 'dw:spotsearch:%' AND key < ?").bind('dw:spotsearch:' + new Date(nowMs - 2 * 864e5).toISOString().slice(0, 10)),
        db.prepare("DELETE FROM site_settings WHERE key LIKE 'dw:hook:%' AND substr(key, -10) < ?").bind(new Date(nowMs - 2 * 864e5).toISOString().slice(0, 10)),  // remembered place lists: a day at most  // food rounds (and the area they searched) are kept a week
      ]);
      try { await db.prepare('DELETE FROM dw_activity WHERE at < ?').bind(nowMs - 90 * 864e5).run(); } catch {}
    }
  }
  return { ran: true, sent };
  }catch(error){
    if(!force)await db.prepare("UPDATE site_settings SET value='' WHERE key='dw:tick' AND value=?").bind(slot).run().catch(()=>{});
    throw error;
  }
}

// ---------- calendar feed (subscribe from Apple/Google Calendar) ----------
const hashHex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
export async function icsToken(env, me, b) {
  const db = env.ARCADE; await notifyTables(db);
  await db.prepare('DELETE FROM dw_ics WHERE user_id = ?').bind(me.id).run();
  if (b?.off) return json({ ok: true, url: '' });
  const t = [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join('');
  await db.prepare('INSERT INTO dw_ics (h, user_id, created) VALUES (?, ?, ?)').bind(await hashHex(t), me.id, Date.now()).run();
  return json({ ok: true, path: `/api/dw/ics?t=${t}` });
}
export async function icsStatus(env, me) { const db = env.ARCADE; await notifyTables(db); return !!(await db.prepare('SELECT 1 FROM dw_ics WHERE user_id = ?').bind(me.id).first()); }
const icsText = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n').slice(0, 300);
const icsDate = d => d.replace(/-/g, ''), icsDT = (d, t) => `${icsDate(d)}T${t.replace(':', '')}00`;
export async function icsFeed(env, q) {
  const db = env.ARCADE; await notifyTables(db);
  const t = String(q.get('t') || ''); if (!/^[0-9a-f]{48}$/.test(t)) return new Response('Not found', { status: 404 });
  const row = await db.prepare('SELECT user_id FROM dw_ics WHERE h = ?').bind(await hashHex(t)).first(); if (!row) return new Response('Not found', { status: 404 });
  const uid = row.user_id, U = await users(db), name = id => (U.find(u => u.id === id) || {}).name || '', tz = await tzOf(db);
  const from = addDays(localNow(tz).iso, -60), D = await items(db, ['shift', 'event', 'travel']);
  const ev = [];
  for (const s of D.shift) { if (s.date < from || !s.start) continue; const end = s.overnight ? addDays(s.date, 1) : s.date; ev.push({ id: s.id, s: `TZID=${tz}:${icsDT(s.date, s.start)}`, e: `TZID=${tz}:${icsDT(end, s.end)}`, t: s.owner === uid ? `Work${s.workplace ? ` · ${s.workplace}` : ''}` : `${name(s.owner)}: work` }); }
  for (const e of D.event) {
    if (e.date < from) continue; const priv = e.visibility === 'private' && e.owner !== uid;
    const title = priv ? `${name(e.owner)}: busy` : e.title + (e.visibility === 'private' ? '' : e.owner !== uid ? ` (${name(e.owner)})` : '');
    if (e.allDay) ev.push({ id: e.id, s: `VALUE=DATE:${icsDate(e.date)}`, e: `VALUE=DATE:${icsDate(addDays(e.date, 1))}`, t: title, loc: priv ? '' : e.location });
    else ev.push({ id: e.id, s: `TZID=${tz}:${icsDT(e.date, e.start)}`, e: `TZID=${tz}:${icsDT(e.date, e.end && e.end > e.start ? e.end : e.start)}`, t: title, loc: priv ? '' : e.location });
  }
  for (const tr of D.travel) if (tr.end >= from) ev.push({ id: tr.id, s: `VALUE=DATE:${icsDate(tr.start)}`, e: `VALUE=DATE:${icsDate(addDays(tr.end, 1))}`, t: `✈️ ${tr.name}`, loc: tr.destination });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DayWeaver//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:DayWeaver', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    ...ev.flatMap(x => ['BEGIN:VEVENT', `UID:${x.id}@dayweave`, `DTSTAMP:${stamp}`, `DTSTART;${x.s}`, `DTEND;${x.e}`, `SUMMARY:${icsText(x.t)}`, ...(x.loc ? [`LOCATION:${icsText(x.loc)}`] : []), 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
  return new Response(body, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline; filename="dayweave.ics"' } });
}

// ---------- Pulse: a one-tap "thinking of you" ----------
export function pulseCard(b){
  const labels={love:'is thinking of you',kiss:'sent you a kiss',shine:'is proud of you',moon:'wishes you sweet dreams'};
  if(typeof b.style!=='string'||!Object.hasOwn(labels,b.style)||typeof b.note!=='string'||b.note.length>140||!Array.isArray(b.ink)||b.ink.length>64)return null;
  let points=0;
  for(const line of b.ink){
    if(!Array.isArray(line)||!line.length||(points+=line.length)>640)return null;
    for(const pair of line)if(!Array.isArray(pair)||pair.length!==2||!pair.every((v,i)=>Number.isInteger(v)&&v>=0&&v<=(i?240:640)))return null;
  }
  return {label:labels[b.style],arg:JSON.stringify({style:b.style,note:b.note.trim(),ink:b.ink})};
}
export async function pulse(env, me, b) {
  const db = env.ARCADE; await notifyTables(db);
  const other = await db.prepare('SELECT id FROM dw_users WHERE id != ? LIMIT 1').bind(me.id).first(); if (!other) return json({ error: 'Your partner hasn’t joined yet.' }, 400);
  const recent = await db.prepare("SELECT COUNT(*) AS n, MAX(at) AS last FROM dw_inbox WHERE user_id = ? AND cat = 'pulse' AND k LIKE ? AND at > ?").bind(other.id, `pulse:${me.id}:%`, Date.now() - 864e5).first();
  if (recent.last && Date.now() - recent.last < 15000) return json({ error: 'Pulse sent — give it a moment.' }, 429);
  if (recent.n >= 60) return json({ error: 'That’s a lot of love for one day 💜 Try again tomorrow.' }, 429);
  if(b?.style){
    const card=pulseCard(b);
    if(!card)return json({error:'Check your note and try again.'},400);
    const ok=await notify(env,other.id,{cat:'pulse',title:me.name+' '+card.label,body:'Open your pulse in DayWeaver.',act:'pulseRead',arg:card.arg,k:'pulse:'+me.id+':'+Date.now()});
    return ok?json({ok:true}):json({error:'Pulse unavailable. Check your partner’s notification settings.'},409);
  }
  if (b?.hug) {
    const sent=await notify(env, other.id, { cat:'pulse', title:me.name+(b.back?' hugged you back':' sent you a hug'), body:'Open your hug in DayWeaver.', act:'receiveHug', arg:b.back?'back':'first', k:`pulse:${me.id}:${Date.now()}` });
    return sent?json({ok:true}):json({error:'Hug could not be delivered. Check Pulse settings.'},409);
  }
  await notify(env, other.id, { cat: 'pulse', title: b?.back ? `💜 ${me.name} sent one back` : `💜 ${me.name} is thinking of you`, body: b?.back ? '' : 'Tap to send one back.', act: b?.back ? '' : 'pulseBack', k: `pulse:${me.id}:${Date.now()}` });
  return json({ ok: true });
}

function tomorrowText(D,U,u,date){
  const lines=U.map(person=>{
    const shifts=D.shift.filter(x=>x.owner===person.id&&x.date===date&&x.status!=='cancelled');
    return (person.id===u.id?'You':person.name)+' · '+(shifts.map(x=>x.start?tfmt(tmin(x.start))+'–'+tfmt(tmin(x.end)):x.status).join(', ')||'schedule unconfirmed');
  });
  const meals=D.meal.filter(x=>x.date===date&&x.slot==='dinner'&&(!x.who?.length||x.who.includes(u.id)));
  for(const m of meals)lines.push('Dinner'+(m.time?' at '+tfmt(tmin(m.time)):'')+' · '+m.name+(m.notes?' — '+m.notes.slice(0,60):''));
  const chores=D.task.filter(t=>!t.done&&t.due===date&&(!['person','rotate'].includes(t.assign)||t.who===u.id));
  if(chores.length)lines.push(chores.length+' due · '+chores.map(t=>t.title).slice(0,2).join(', '));
  const events=D.event.filter(e=>e.date===date&&(e.owner===u.id||e.visibility==='shared'));
  for(const e of events.slice(0,2))lines.push((e.start?tfmt(tmin(e.start))+' ':'')+e.title);
  return lines.join('\n').slice(0,400);
}
const testKey=id=>'dw:phone-test:'+id;
export async function health({env,me},body){
  const db=env.ARCADE;
  await notifyTables(db);
  const key=testKey(me.id),now=Date.now();
  if(body?.action==='test'){
    const sub=cleanSub(body.sub);
    const phone=sub&&await db.prepare('SELECT rowid AS rid,created FROM dw_push WHERE endpoint=? AND auth=? AND user_id=?').bind(sub.endpoint,sub.auth,me.id).first();
    if(!phone)return json({error:'Reconnect this phone using Send a test first.'},409);
    await db.prepare('INSERT OR REPLACE INTO site_settings(key,value) VALUES(?,?)').bind(key,JSON.stringify({...phone,due:now+60000})).run();
  }else if(body?.action==='cancel')await db.prepare('DELETE FROM site_settings WHERE key=?').bind(key).run();
  const read=async k=>(await db.prepare('SELECT value FROM site_settings WHERE key=?').bind(k).first())?.value;
  const last=Number(await read('dw:background'))||0;
  const pending=JSON.parse(await read(key)||'null')?.due||0;
  const history=(await db.prepare("SELECT at,result FROM dw_autolog WHERE user_id=? AND rule='push' ORDER BY id DESC LIMIT 12").bind(me.id).all()).results;
  const n=prefsOf(me),L=localNow(await tzOf(db)),D=await items(db,['shift','event','pet','meal']),upcoming=[];
  for(let i=0;i<3;i++){
    const date=addDays(L.iso,i);
    const add=(min,label)=>{if(min>=0&&min<1440&&(i||min>L.min))upcoming.push({date,min,label})};
    if(n.digest&&catOn(n,'digest'))add(tmin(n.digest),'Morning digest');
    if(n.briefing&&catOn(n,'digest'))add(tmin(n.briefing),'Tomorrow briefing');
    if(ruleOn(n,'shiftSoon'))for(const x of D.shift)if(x.owner===me.id&&x.date===date&&x.start)add(tmin(x.start)-60,'Shift starts in an hour');
    if(ruleOn(n,'eventSoon'))for(const e of D.event)if(e.date===date&&e.start&&!e.allDay&&(e.owner===me.id||(e.visibility!=='private'&&['shared','date'].includes(e.category))))add(tmin(e.start)-30,e.title);
    if(ruleOn(n,'petFeed'))for(const time of new Set(D.pet.flatMap(p=>p.feedTimes||[]))){
      const minute=tmin(time)+30,slot=addDays(date,minute>=1440?-1:0)+'@'+time;
      if(D.pet.some(p=>p.feedTimes?.includes(time)&&!p.fed?.some(f=>f.slot===slot)))add(minute%1440,'Feeding if still unlogged');
    }
    if(ruleOn(n,'dinnerReady')&&D.meal.some(m=>m.date===date&&m.slot==='dinner'&&!m.done))add(tmin(n.dinnerTime),'Planned dinner');
  }
  const retries=(await db.prepare("SELECT COUNT(*) AS n FROM site_settings s JOIN dw_trace t ON s.key='dw:retry:'||t.token WHERE t.uid=?").bind(me.id).first())?.n||0;
  return json({last,pending,history,retries,upcoming:upcoming.sort((a,b)=>a.date.localeCompare(b.date)||a.min-b.min).slice(0,10)});
}
export async function backgroundCheck(env){
  const db=env.ARCADE,now=Date.now();
  await retryDue(env,now);
  const pending=(await db.prepare("SELECT key,value FROM site_settings WHERE key LIKE 'dw:phone-test:%'").all()).results;
  for(const row of pending){
    const {rid,created,due}=JSON.parse(row.value),uid=row.key.slice(testKey('').length);
    if(now<due)continue;
    const sub=await db.prepare('SELECT endpoint,p256dh,auth FROM dw_push WHERE user_id=? AND rowid=? AND created=?').bind(uid,rid,created).first();
    const claim=await db.prepare('DELETE FROM site_settings WHERE key=? AND value=?').bind(row.key,row.value).run();
    if(!claim.meta.changes)continue;
    if(!sub||now-due>1800000){await log(db,'push',uid,sub?'Test expired · background check was late':'Test canceled · phone disconnected');continue}
    await deliverPhone(env,uid,sub,{title:'DayWeaver background test',body:'Sent '+Math.round((now-due+60000)/1000)+' seconds after your request.',url:'/dayweave/',tag:'dw-background-test',due});
  }
  await db.prepare("INSERT OR REPLACE INTO site_settings(key,value) VALUES('dw:background',?)").bind(String(now)).run();
}

// Only authenticated, current, unread actions can be applied from a phone.
export async function phoneAction({env,me},b){
  const db=env.ARCADE,id=Number(b.id),now=Date.now();
  const denied=()=>json({error:'Open DayWeaver to review this alert.'},409);
  if(!Number.isSafeInteger(id)||me.prefs?.studio?.idle||prefsOf(me).preview==='private')return denied();
  const row=await db.prepare('SELECT * FROM dw_inbox WHERE id=? AND user_id=? AND read=0 AND snooze=0').bind(id,me.id).first();
  if(!row||row.at!==b.at||now-row.at>86400000||!catOn(prefsOf(me),row.cat)||!choices(row).some(([a])=>a===b.action))return denied();
  if(['snooze','delay'].includes(b.action)){
    const r=await db.prepare('UPDATE dw_inbox SET snooze=? WHERE id=? AND user_id=? AND read=0 AND snooze=0 AND at=?').bind(now+15*60000,id,me.id,row.at).run();
    return r.meta.changes?json({ok:true}):denied();
  }
  if(['ack','accept'].includes(b.action)){
    if(b.action==='accept'){
      const event=await db.prepare("SELECT updated,date FROM dw_items WHERE id=? AND kind='event' AND deleted=0").bind(row.arg).first();
      if(!event||event.updated>row.at||event.date<localNow(await tzOf(db)).iso)return denied();
    }
    return respond(env,me,id,{reply:b.action});
  }
  if(b.action==='fed'){
    const {recordFeed}=await import('./dayweave-pets.js');
    const result=await recordFeed(env,row.arg,{by:me.id,expectedSlot:row.k.slice(8)},false,now);
    return result.ok?json({ok:true}):denied();
  }
  if(b.action!=='complete'||!row.arg)return denied();
  const {taskDone}=await import('./dayweave-data.js');
  const result=await taskDone(env,me,{id:row.arg,fromNotice:{key:row.k,at:row.at}});
  if(!result.ok)return result;
  await db.prepare('UPDATE dw_inbox SET read=1 WHERE user_id=? AND id=?').bind(me.id,id).run();
  return json({ok:true});
}

