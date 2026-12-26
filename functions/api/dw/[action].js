import { weaver } from '../../../lib/dayweave-weaver.js';
// DayWeaver API (/api/dw/<action>). Separate from the dashboard: its own accounts and cookie (lib/dayweave.js).
// Signed out: POST join | signin | reset | check | passkey-options | passkey-signin, POST signout.
// Signed in: GET me | sessions | passkeys | data?kinds=&from=&to= | sync?since=; POST save | remove | bulk-shifts | bulk-groceries | vote | fav | tick | task-done | task-undo | subtask | routine-step | inv-adjust | note-pin | note-reveal; POST photo (form: full, thumb, w, h, date) / GET photo?id=&s=t; POST schedule-read (form: image) | recipe-read (JSON url, or form: image) | pantry-read (form: image, mode) | eat-home | eat-area | eat-note | eat-end | idea-enrich | eat-start | eat-swipe | eat-guest | idea-rate | bulk-ideas | inbox-act | push | undo | restore | ics-token; GET inbox | activity | deleted | search?q= | automations | ics-status; open: GET tick, GET ics?t=, POST guest-round | guest-join | guest-swipe (guest link for one restaurant round), sitter-view | sitter-done | sitter-photo (pet sitter link); POST profile | household | password | end-session | passkey-new | passkey-add | passkey-remove.
import { json, membersOnly, dwTables, join, signIn, signOut, resetPassword, checkInvite, passkeyLoginOptions, passkeyLogin,
  me as meView, saveProfile, saveHousehold, changePassword, sessions, endSession, passkeyOptions, passkeyAdd, passkeyList, passkeyRemove } from '../../../lib/dayweave.js';
import { readData, sync, saveItem, removeItem, bulkShifts, bulkGroceries, vote, favorite, checkItem, taskDone, taskUndo, subtaskTick, routineStep, invAdjust, notePin, noteReveal, uploadPhoto, photoFile, ideaRate, bulkIdeas, hhToday, activity, undo, deletedList, restoreItem, search, opSeen, opDone, exportData, ideaSwipe, draftReset, uploadAudio, audioFile } from '../../../lib/dayweave-data.js';
import { inbox, inboxAct, pushDevice, autoHistory, icsToken, icsStatus, icsFeed, runTick, phoneAction, health, backgroundCheck, installedRelease, announceRelease, unreadCount, pulse } from '../../../lib/dayweave-notify.js';
import { readSchedule } from '../../../lib/dayweave-schedule.js';
import { readRecipe } from '../../../lib/dayweave-recipe.js';
import { weatherView } from '../../../lib/dayweave-weather.js';
import { spotsArea, spotsList } from '../../../lib/dayweave-spots.js';
import { sitterLink, sitterView, sitterDone, sitterPhoto, sitterFed, sitterCheckin, sitterPetPhoto } from '../../../lib/dayweave-sitter.js';
import { petFed, petUnfed, petTimes } from '../../../lib/dayweave-pets.js';
import { hook, hookKeys, hookKeyNew, hookKeyOff } from '../../../lib/dayweave-hooks.js';
import { qaToday, qaAnswer, qaReact, qaSwap } from '../../../lib/dayweave-questions.js';
import { clashList, clashKeep } from '../../../lib/dayweave-clash.js';
import { shareRead } from '../../../lib/dayweave-share.js';
import { readPantry } from '../../../lib/dayweave-pantry.js';
import { setHome, eatArea, eatNote, endRound, enrichIdeas, startRound, swipeRound, guestLink, guestOpen, guestJoin, guestSwipe } from '../../../lib/dayweave-eat.js';
import { sameOrigin } from '../../../lib/arcade.js';
import { bumpKind } from '../../../lib/dayweave-data.js';
import { fitRead, fitBarcode, fitRecipe, fitCoach, fitPhotoUpload, fitPhotoFile, fitSearch, fitGuess } from '../../../lib/dayweave-fit.js';

const OPEN = { join, signin: signIn, signout: signOut, reset: resetPassword, check: checkInvite, 'passkey-options': passkeyLoginOptions, 'passkey-signin': passkeyLogin };
// Friends joining one restaurant round from a guest link (no account; they only ever see that round's place cards)
const GUEST = { 'sitter-view': (env, b) => sitterView(env, b), 'sitter-done': (env, b) => sitterDone(env, b), 'sitter-fed': (env, b) => sitterFed(env, b), 'sitter-checkin': (env, b) => sitterCheckin(env, b), 'sitter-pet-photo': (env, b) => sitterPetPhoto(env, b), 'guest-round': (env, b) => guestOpen(env, b), 'guest-join': (env, b) => guestJoin(env, b, bumpKind), 'guest-swipe': (env, b) => guestSwipe(env, b, bumpKind) };
const body = async (request, max = 60000) => { const t = await request.text().catch(() => ''); if (t.length > max) return null; try { const b = JSON.parse(t || '{}'); return b && typeof b === 'object' && !Array.isArray(b) ? b : null; } catch { return null; } };

import {suggestionBox,decisions,visit,restoreWeek} from '../../../lib/dayweave-shared.js';
import {planTogether} from '../../../lib/dayweave-notify.js';
import {diagnostics} from '../../../lib/dayweave-diagnostics.js';
async function portraits({env}){
  const art=await env.ARCADE.prepare("SELECT names,image FROM dw_portrait_art WHERE id=?").bind('household').first();
  return art?json({names:JSON.parse(art.names),image:art.image}):json({names:[]});
}
// Short-lived foreground event stream. Only publish a revision, never a record.
async function changes({env,request}) {
  let cursor=Math.max(0,Number(new URL(request.url).searchParams.get('since'))||0),closed=false;
  const encoder=new TextEncoder();
  const stream=new ReadableStream({
    cancel(){closed=true},
    async start(controller){
      const write=s=>controller.enqueue(encoder.encode(s+'\n\n'));
      try{
        write('retry: 900\n: ready');
        for(let i=0;i<22&&!closed&&!request.signal?.aborted;i++){
          const seq=(await env.ARCADE.prepare('SELECT MAX(seq) AS s FROM dw_changes').first())?.s||0;
          if(closed)break;
          if(seq>cursor){cursor=seq;write('data: '+seq)}
          else if(i%8===7)write(': alive');
          await new Promise(resolve=>setTimeout(resolve,750));
        }
      }finally{if(!closed)controller.close()}
    }
  });
  return new Response(stream,{headers:{'Content-Type':'text/event-stream','Cache-Control':'private, no-cache, no-store, no-transform'}});
}
async function handleWeaver({env,me},body){
  try {
    const data=await weaver(env,me.id,body);
    return json(data,data.status||200);
  } catch {
    return json({error:body.action==='ask'?'Weaver could not complete the request. Use Quick or try again later.':'Weaver permissions are temporarily unavailable. Try again shortly.'},503);
  }
}
const GETS = { 'fit-photo': c => fitPhotoFile(c.env, c.me, new URL(c.request.url).searchParams), weaver:c=>handleWeaver(c,{account:c.me.id,action:'status'}), changes, portraits, diagnostics:c=>diagnostics(c), planning:c=>planTogether(c), suggestions:c=>suggestionBox(c), health:c=>health(c), decisions:ctx=>decisions(ctx), visit:ctx=>visit(ctx), 'restore-week':ctx=>restoreWeek(ctx), clashes: ({ env, me }) => clashList(env, me), 'hook-keys': ({ env, me }) => hookKeys(env, me), weather: ({ env }) => weatherView(env), audio: ({ env, me, request }) => audioFile(env, me, request), export: ({ env, me }) => exportData(env, me), inbox: ({ env, me }) => inbox(env, me), activity: ({ env, me }) => activity(env, me), deleted: ({ env, me }) => deletedList(env, me), search: ({ env, me, request }) => search(env, me, new URL(request.url).searchParams), automations: ({ env, me }) => autoHistory(env, me), 'ics-status': async ({ env, me }) => json({ on: await icsStatus(env, me) }), photo: ({ env, request }) => photoFile(env, new URL(request.url).searchParams), data: ({ env, me, request }) => readData(env, me, new URL(request.url).searchParams), sync: async ({ env, me, request, waitUntil }) => { const r = await sync(env, new URL(request.url).searchParams); const j = await r.json(); const t = runTick(env).catch(() => {}); if (waitUntil) waitUntil(t); else await t; return json({ ...j, unread: await unreadCount(env.ARCADE, me.id) }); }, me: ({ env, me }) => meView(env, me), sessions: ({ env, me }) => sessions(env, me), passkeys: ({ env, me }) => passkeyList(env, me) };
import { deliverLetters } from '../../../lib/dayweave-data.js';
import {markLittle} from '../../../lib/dayweave-little.js';
const POSTS = { little:(c,b)=>markLittle(c.env,c.me,b), 'letter-open': c=>deliverLetters(c.env,c.me), 'fit-search': async (c, b) => fitSearch(c.env, c.me, b, await hhToday(c.env.ARCADE)), 'fit-guess': async (c, b) => fitGuess(c.env, c.me, b, await hhToday(c.env.ARCADE)), 'fit-barcode': async (c, b) => fitBarcode(c.env, c.me, b, await hhToday(c.env.ARCADE)), 'fit-recipe': async (c, b) => fitRecipe(c.env, c.me, b, await hhToday(c.env.ARCADE)), 'fit-coach': async (c, b) => fitCoach(c.env, c.me, b, await hhToday(c.env.ARCADE)), weaver:handleWeaver, diagnostics, planning:planTogether, suggestions:suggestionBox, "phone-action":phoneAction, health, decisions, visit, 'restore-week':restoreWeek,
  // Only publish a category when editing indicators are enabled.
  editing: async ({env,me},b) => {
    const db=env.ARCADE,now=Date.now(),key='editing:'+me.id;
    if(!['meal','chore','groceries',''].includes(b.area))return json({error:'Unknown area'},400);
    await db.prepare('CREATE TABLE IF NOT EXISTS dw_presence (uid TEXT PRIMARY KEY, until_ms INTEGER NOT NULL)').run();
    await db.prepare('DELETE FROM dw_presence WHERE uid LIKE ?').bind(key+':%').run();
    if(b.area&&me.prefs.studio?.editing===true)await db.prepare('INSERT OR REPLACE INTO dw_presence(uid,until_ms) VALUES(?,?)').bind(key+':'+b.area,now+24000).run();
    const other=await db.prepare("SELECT uid FROM dw_presence WHERE uid LIKE 'editing:%' AND uid NOT LIKE ? AND until_ms>? LIMIT 1").bind(key+':%',now).first();
    return json({area:other?.uid.split(':').pop()||''});
  },
  presence: async ({env,me},b) => {
    const db=env.ARCADE, now=Date.now();
    await db.prepare('CREATE TABLE IF NOT EXISTS dw_presence (uid TEXT PRIMARY KEY, until_ms INTEGER NOT NULL)').run();
    if (b.active!==true) {
      await db.prepare('DELETE FROM dw_presence WHERE uid=?').bind(me.id).run();
      return json({together:false});
    }
    await db.prepare('INSERT INTO dw_presence(uid,until_ms) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET until_ms=excluded.until_ms').bind(me.id,now+45000).run();
    const other=await db.prepare('SELECT 1 FROM dw_presence p JOIN dw_users u ON u.id=p.uid WHERE p.uid!=? AND until_ms>? LIMIT 1').bind(me.id,now).first();
    return json({together:!!other});
  },
  profile: (c, b) => saveProfile(c.env, c.me, b), household: (c, b) => saveHousehold(c.env, c.me, b), password: (c, b) => changePassword(c.env, c.request, c.me, b),
  save: (c, b) => saveItem(c.env, c.me, b), remove: (c, b) => removeItem(c.env, c.me, b), 'bulk-shifts': (c, b) => bulkShifts(c.env, c.me, b), 'bulk-groceries': (c, b) => bulkGroceries(c.env, c.me, b),
  vote: (c, b) => vote(c.env, c.me, b), fav: (c, b) => favorite(c.env, c.me, b), tick: (c, b) => checkItem(c.env, c.me, b),
  'task-done': (c, b) => taskDone(c.env, c.me, b), 'task-undo': (c, b) => taskUndo(c.env, c.me, b), 'subtask': (c, b) => subtaskTick(c.env, c.me, b), 'routine-step': (c, b) => routineStep(c.env, c.me, b),
  'inv-adjust': (c, b) => invAdjust(c.env, c.me, b), 'note-pin': (c, b) => notePin(c.env, c.me, b), 'note-reveal': (c, b) => noteReveal(c.env, c.me, b), 'idea-rate': (c, b) => ideaRate(c.env, c.me, b), 'idea-swipe': (c, b) => ideaSwipe(c.env, c.me, b), pulse: (c, b) => pulse(c.env, c.me, b), 'eat-home': (c, b) => setHome(c.env, c.me, b), 'eat-area': (c, b) => eatArea(c.env, c.me, b, bumpKind, c.waitUntil), 'eat-note': (c, b) => eatNote(c.env, c.me, b), 'eat-end': (c, b) => endRound(c.env, c.me, b, bumpKind), 'idea-enrich': (c, b) => enrichIdeas(c.env, c.me, b), 'sitter-link': (c, b) => sitterLink(c.env, c.me, b), 'spots-area': (c, b) => spotsArea(c.env, c.me, b), 'pet-fed': (c, b) => petFed(c.env, c.me, b), 'hook-key-new': (c, b) => hookKeyNew(c.env, c.me, b), 'qa-today': c => qaToday(c.env, c.me), 'clash-keep': (c, b) => clashKeep(c.env, c.me, b), 'qa-answer': (c, b) => qaAnswer(c.env, c.me, b), 'qa-react': (c, b) => qaReact(c.env, c.me, b), 'qa-swap': c => qaSwap(c.env, c.me), 'hook-key-off': (c, b) => hookKeyOff(c.env, c.me, b), 'pet-unfed': (c, b) => petUnfed(c.env, c.me, b), 'pet-times': (c, b) => petTimes(c.env, c.me, b), 'spots-list': (c, b) => spotsList(c.env, c.me, b), 'eat-start': (c, b) => startRound(c.env, c.me, b, bumpKind), 'eat-swipe': (c, b) => swipeRound(c.env, c.me, b, bumpKind), 'eat-guest': (c, b) => guestLink(c.env, c.me, b, bumpKind), 'draft-reset': (c, b) => draftReset(c.env, c.me, b), 'inbox-act': (c, b) => inboxAct(c.env, c.me, b), push: (c, b) => pushDevice(c.env, c.me, b), undo: (c, b) => undo(c.env, c.me, b), restore: (c, b) => restoreItem(c.env, c.me, b), 'ics-token': (c, b) => icsToken(c.env, c.me, b), 'bulk-ideas': (c, b) => bulkIdeas(c.env, c.me, b),
  'end-session': (c, b) => endSession(c.env, c.me, b), 'passkey-new': c => passkeyOptions(c.env, c.request, c.me), 'passkey-add': (c, b) => passkeyAdd(c.env, c.request, c.me, b), 'passkey-remove': (c, b) => passkeyRemove(c.env, c.me, b),
};

export async function onRequestGet(ctx) {
  const a = ctx.params.action;
  // the reminder clock (scheduled and on sync, at most once per minute, returns nothing private)
  if (a === 'tick') {
    const {env,request}=ctx;
    if (!env.ARCADE) return json({ok:false},503);
    const expected=new URL(request.url).searchParams.get('release');
    if(expected!==null && expected!==installedRelease)return json({ok:false},409);
    try {
      await dwTables(env.ARCADE);
      if(expected!==null){
        await announceRelease(env);
        return json({ok:true,release:installedRelease});
      }
      // Scheduled fallback must still run if an app sync claimed the minute.
      const [tick,release]=await Promise.allSettled([runTick(env),announceRelease(env)]);
      if(tick.status==='rejected'||release.status==='rejected')return json({ok:false},503);
      await backgroundCheck(env);
      return json({ok:true,ran:!!tick.value.ran});
    }catch{return json({ok:false},503)}
  }
  if (a === 'ics') { if (!ctx.env.ARCADE) return new Response('Not found', { status: 404 }); await dwTables(ctx.env.ARCADE); return icsFeed(ctx.env, new URL(ctx.request.url).searchParams); }
  const f = GETS[a]; if (!f) return json({ error: 'Not found.' }, 404);
  return membersOnly(f)(ctx);
}
export async function onRequestPost(ctx) {
  const a = ctx.params.action;
  if (!ctx.env.ARCADE) return json({ error: 'Not available.' }, 503);
  if (OPEN[a]) { await dwTables(ctx.env.ARCADE); return OPEN[a](ctx.env, ctx.request); }
  // "Hey Siri" shortcuts: no cookie and no browser, so the key in the Authorization header is the only way in
  if (a === 'hook') { await dwTables(ctx.env.ARCADE); return hook(ctx.env, ctx.request); }
  if (a === 'sitter-photo') { if (!sameOrigin(ctx.request)) return json({ error: 'Not allowed.' }, 403); await dwTables(ctx.env.ARCADE); return sitterPhoto(ctx.env, ctx.request); }
  if (GUEST[a]) { if (!sameOrigin(ctx.request)) return json({ error: 'Not allowed.' }, 403); await dwTables(ctx.env.ARCADE); const b = await body(ctx.request); if (!b) return json({ error: 'Bad request.' }, 400); return GUEST[a](ctx.env, b); }
  if (a === 'photo') return membersOnly(c => uploadPhoto(c.env, c.me, c.request))(ctx);
  if (a === 'audio') return membersOnly(c => uploadAudio(c.env, c.me, c.request))(ctx);
  if (a === 'pantry-read') return membersOnly(async c => readPantry(c.env, c.me, c.request, await hhToday(c.env.ARCADE)))(ctx);
  if (a === 'share-read') return membersOnly(c => shareRead(c.env, c.me, c.request))(ctx);
  if (a === 'fit-photo') return membersOnly(c => fitPhotoUpload(c.env, c.me, c.request))(ctx);
  if (a === 'fit-read') return membersOnly(async c => fitRead(c.env, c.me, c.request, await hhToday(c.env.ARCADE)))(ctx);
  if (a === 'recipe-read') return membersOnly(async c => readRecipe(c.env, c.me, c.request, await hhToday(c.env.ARCADE)))(ctx);
  if (a === 'schedule-read') return membersOnly(async c => readSchedule(c.env, c.me, c.request, await hhToday(c.env.ARCADE)))(ctx);
  const f = POSTS[a]; if (!f) return json({ error: 'Not found.' }, 404);
  return membersOnly(async c => {
    const actor=c.request.headers.get('X-DayWeaver-Account');
    if(actor&&actor!==String(c.me.id))return json({error:'Sign back into the original account to sync.',wrongAccount:true},409);
    const b = await body(c.request, a==='eat-start' ? 2000000 : a==='spots-list' ? 120000 : a==='save'?100000:60000); if (!b) return json({ error: 'Bad request.' }, 400);
    const op = /^[A-Za-z0-9_-]{8,40}$/.test(String(b.op || '')) ? b.op : '';
    if (op && await opSeen(c.env.ARCADE, c.me.id, op)) return json({ ok: true, replay: true });
    const r = await f(c, b);
    if (op && r.status < 400) await opDone(c.env.ARCADE, c.me.id, op);
    return r;
  })(ctx);
}
