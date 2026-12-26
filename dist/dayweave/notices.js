'use strict';
// ---------- Phase 5: notifications, status, search, history, weekly planning, Ask DayWeaver ----------
let UNREAD = 0, INBOX = null;
const setBadge = n => { UNREAD = n; const b = $('#bellN'); if (b) { b.textContent = n > 9 ? '9+' : String(n); b.hidden = !n; } try { if (navigator.setAppBadge) n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch {} };
const bell = () => `<button type="button" class="iconbtn" style="position:relative" data-act="openInbox" aria-label="Notifications">${ico('bell')}<span id="bellN" class="badge" ${UNREAD ? '' : 'hidden'}>${UNREAD > 9 ? '9+' : UNREAD}</span></button>`;
const topTools=()=>`<span class="row dw-tools"><button type="button" class="iconbtn" data-act="openSearch" aria-label="Search">${ico('search')}</button>${bell()}<button class="iconbtn" data-act="moreHub" aria-label="More, profile and settings">${ico('user')}</button></span>`;
const CAT_ICO = { schedule: 'briefcase', events: 'calendar', meals: 'utensils', chores: 'check', pantry: 'box', together: 'heart', occasions: 'gift', pets: 'paw', vehicles: 'car', travel: 'plane', late: 'timer', digest: 'sparkles', weekly: 'calendar', ideas: 'sparkles' };
let INF='action',inboxOwner=null;
function noticeTab(i){
 if(i.cat==='security'||i.cat==='releases'||i.cat==='system')return 'system';
 if(!i.read&&(i.choices?.length||i.request||i.cat==='late'||i.cat==='chores'||i.cat==='pets'||i.cat==='vehicles'||i.cat==='pantry'))return 'action';
 return 'activity';
}
function actionReminder(){
 const count=ME?.id===inboxOwner?INBOX?.items.filter(i=>noticeTab(i)==='action').length:0;
 return count?`<button class="glass little-row" data-act="openInbox">${ico('bell')} Needs attention · ${count} ${count===1?'item':'items'} ${ico('chev')}</button>`:'';
}
function refreshBadge(){
 if(!INBOX||inboxOwner!==ME?.id)return;
 INBOX.unread=INBOX.items.filter(i=>!i.read).length;
 setBadge(INBOX.items.filter(i=>noticeTab(i)==='action').length);
 const row=$('#actionReminder');if(row)row.innerHTML=actionReminder();
}
async function loadInbox(){
 const user=ME,b=await api('inbox');
 if(!user||ME!==user)throw Error('Account changed');
 inboxOwner=user.id;INBOX=b;refreshBadge();return b;
}
function groupNotices(list,ago){
 const row=i=>`<div class="li" data-inbox-swipe="${i.id}" style="align-items:flex-start;gap:10px;touch-action:pan-y;${i.read ? 'opacity:.65' : ''}"><span style="margin-top:2px">${ico(CAT_ICO[i.cat] || 'sparkles')}</span><button type="button" class="grow" style="text-align:left" data-act="inboxOpen" data-arg="${i.id}"><span style="display:block;font-weight:${i.read ? 500 : 700}">${esc(i.title)}</span>${i.body ? `<span class="dim small" style="display:block">${esc(i.body)}</span>` : ''}<span class="dim tiny">${ago(i.at) === 'now' ? 'just now' : ago(i.at) + ' ago'}</span></button><button type="button" class="tag" data-act="inboxSnooze" data-arg="${i.id}" aria-label="Snooze">Later</button></div>${noticeButtons(i)}`;
 const batches=new Map();
 for(const item of list.sort((a,b)=>Refine.rank(a)-Refine.rank(b))){
   const key=item.bundle&&noticeTab(item)==='activity'?item.bundle:'single-'+item.id;
   if(!batches.has(key))batches.set(key,[]);
   batches.get(key).push(item);
 }
 let prev;
 return [...batches.values()].map(items=>{
   const first=items[0],heading=Refine.group(first,prev);prev=first;
   if(items.length===1)return heading+row(first);
   const count=items.filter(i=>!i.read).length;
   return heading+`<details class="dw-fold"><summary>${items.length} updates · ${esc(first.title)}${count?' · '+count+' new':''}</summary>${items.map(row).join('')}</details>`;
 }).join('');
}
function inboxSheet(){
 const b=INBOX,list=b.items.filter(i=>noticeTab(i)===INF);
 const tabs=[['action','Action needed'],['activity','Activity'],['system','System']];
 const extra=INF==='activity'?Together.summary()+Organize.links([['openActivity','History, undo & restore'],['dwChanges','Partner changes']]):
   INF==='system'?Organize.links([['dwUpdates','Update Center'],['dwHealth','Notification reliability']]):
   Moments.incoming()+inboundCard()+clashCard()+Organize.links([['dwRoom','Decision room'],['dwOffers','Plans & replies']]);
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };
  return `<div class="spread"><h2 style="margin:0">Notifications</h2><span class="row" style="gap:6px">${b.unread ? '<button type="button" class="tag" data-act="inboxAll">Mark all read</button>' : ''}${b.items.length ? '<button type="button" class="tag" data-act="inboxClearAll">Clear all</button>' : ''}</span></div>
  <div class="seg dw-inbox">${tabs.map(([k,n])=>{
    const count=b.items.filter(i=>!i.read&&noticeTab(i)===k).length;
    return `<button class="${INF===k?'on':''}" aria-pressed="${INF===k}" data-act="inboxCat" data-arg="${k}">${n}${count?' · '+count:''}</button>`;
  }).join('')}</div>
  ${extra}
  <div class="glass card list" style="padding:2px 12px;margin-top:10px">${groupNotices(list,ago) || Edition.empty(1,'You’re all caught up.')}</div>
  <div class="btns"><button type="button" class="btn ghost" data-act="openNotifySettings">Notification settings</button></div>`;
}
ACT.openInbox = async () => { SHEET_LIVE = null; INF = 'action'; openSheet('<h2>Notifications</h2><p class="dim">Loading…</p>'); try { await loadInbox(); if(!UNREAD&&!Moments.incoming()&&!D.inbound.length&&!CLASH.list.length)INF=INBOX.items.some(i=>!i.read&&noticeTab(i)==='system')?'system':'activity'; openSheet(inboxSheet()); } catch (x) { toast(x.message); } };
ACT.inboxClearAll = async () => { if (!confirm('Clear all notifications?')) return; try { await api('inbox-act', { clearAll: true }); await loadInbox(); setBadge(0); openSheet(inboxSheet()); toast('Cleared'); } catch (x) { toast(x.message); } };
// swipe a notification sideways to clear it
async function inboxClear(id, row) {
  row.style.transition = 'transform .2s ease, opacity .2s ease'; row.style.opacity = '0';
  const i = INBOX.items.find(x => x.id === id); 
  INBOX.items = INBOX.items.filter(x => x.id !== id); refreshBadge();
  try { await api('inbox-act', { id, remove: true }); } catch (x) { toast(x.message); await loadInbox(); }
  setTimeout(() => openSheet(inboxSheet()), 200);
}
(() => {
  let sw = null, swiped = 0;
  document.addEventListener('pointerdown', e => { const row = e.target.closest && e.target.closest('[data-inbox-swipe]'); if (!row || e.target.closest('[data-act="inboxSnooze"]')) return; sw = { row, x: e.clientX, y: e.clientY, dx: 0, on: false, id: Number(row.dataset.inboxSwipe), op: row.style.opacity }; });
  document.addEventListener('pointermove', e => { if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (!sw.on) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } if (Math.abs(dx) > 12) sw.on = true; else return; }
    sw.dx = dx; sw.row.style.transition = 'none'; sw.row.style.transform = `translateX(${dx}px)`; sw.row.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / sw.row.offsetWidth)); });
  const end = () => { if (!sw) return; const s = sw; sw = null; if (!s.on) return; swiped = Date.now();
    if (Math.abs(s.dx) > s.row.offsetWidth * 0.33) { s.row.style.transition = 'transform .2s ease'; s.row.style.transform = `translateX(${s.dx > 0 ? '' : '-'}110%)`; inboxClear(s.id, s.row); }
    else { s.row.style.transition = 'transform .2s ease, opacity .2s ease'; s.row.style.transform = ''; s.row.style.opacity = s.op; } };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('click', e => { if (Date.now() - swiped < 400 && e.target.closest && e.target.closest('[data-inbox-swipe]')) { e.stopPropagation(); e.preventDefault(); } }, true);
})();
ACT.inboxCat = el => { INF = el.dataset.arg; openSheet(inboxSheet()); };
ACT.inboxAll = async () => { await api('inbox-act', { all: true }).catch(() => {}); await loadInbox(); openSheet(inboxSheet()); };
ACT.inboxSnooze = el => openSheet(`<h2>Remind me</h2><div class="list glass card" style="padding:2px 12px">${[['In 15 minutes',900000],['In 30 minutes',1800000],['In 1 hour', 3600000], ['In 3 hours', 3 * 3600000], ['Tonight (7 PM)', 'tonight'], ['Tomorrow morning', 'tomorrow']].map(([n, v]) => `<button type="button" class="li" style="width:100%;text-align:left" data-act="inboxSnoozeGo" data-arg="${el.dataset.arg}|${v}">${n}</button>`).join('')}</div><button type="button" class="btn ghost" data-act="openInbox">Back</button>`);
ACT.inboxSnoozeGo = async el => { const [id, v] = el.dataset.arg.split('|'); const d = new Date(); let t; if (v === 'tonight') { d.setHours(19, 0, 0, 0); t = d < new Date() ? Date.now() + 3600000 : +d; } else if (v === 'tomorrow') { d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); t = +d; } else t = Date.now() + Number(v); try { await api('inbox-act', { id: Number(id), snooze: t }); } catch(x) { return toast(x.message); } toast('Snoozed'); ACT.openInbox(); };
async function openFromInbox(i) {
  api('diagnostics',{action:'opened',nid:i.id}).catch(()=>{});
  api('inbox-act', { id: i.id }).catch(() => {}); i.read=1;i.choices=[];refreshBadge();
  closeSheet(); if (!i.act) return;
  if (i.act === 'go') return show(i.arg || 'home');
  const f = ACT[i.act]; if (f) { if (['eventOpen'].includes(i.act)) await loadData(['event']); f({ dataset: { arg: i.arg }, value: '' }); }
}
ACT.inboxOpen = el => { const i = INBOX.items.find(x => x.id === Number(el.dataset.arg)); if (i) openFromInbox(i); };
// tapping a phone notification opens DayWeaver at #n=<id>
// Actions are selected from the signed-in user's inbox. A push URL only opens the
// action sheet; it never changes a shared item without a tap in the app.
function noticeButtons(i, preferred='') {
  if(!i.choices?.length)return '';
  const choices=[...i.choices].sort(([a],[b])=>Number(b===preferred)-Number(a===preferred));
  return `<div class="dw-notice">${choices.map(([key,title])=>`<button type="button" class="chip" data-act="noticeChoice" data-arg="${i.id}|${esc(key)}">${esc(title)}</button>`).join('')}</div>`;
}
function noticeDetails(i,preferred){
  SHEET_LIVE=null;
  openSheet(`<h2>${esc(i.title)}</h2><p>${esc(i.body)}</p>${noticeButtons(i,preferred)}
    <button class="btn ghost" data-act="inboxOpen" data-arg="${i.id}">Open details</button>`);
}
ACT.requestGrocery=async el=>{
  const item=$('#gN').value.trim();
  if(!item)return toast('Type a grocery item first');
  el.disabled=true;
  try{
    await api('inbox-act',{requestItem:item});
    if(el.isConnected)$('#gN').value='';
    toast('Request sent');
  }catch(e){toast(e.message);}finally{el.disabled=false;}
};
ACT.noticeChoice=async el=>{
  const [id,key]=el.dataset.arg.split('|'), i=INBOX?.items.find(n=>n.id===Number(id));
  if(!i?.choices?.some(([a])=>a===key))return toast('Refresh your notifications');
  if(key==='delay'||key==='snooze')return ACT.inboxSnooze({dataset:{arg:id}});
  if(key==='suggest'){
    const event=D.event.find(e=>e.id===i.arg);
    return openSheet(`<h2>Suggest another time</h2><p class="dim">${esc(i.body)} · Your partner can update the shared event.</p>
      <div class="field"><label for="replyDate">Date</label><input id="replyDate" type="date" value="${esc(event?.date||todayIso())}" min="${todayIso()}"></div>
      <div class="field"><label for="replyTime">Time</label><input id="replyTime" type="time" value="${esc(event?.start||'18:00')}"></div>
      <button class="btn" data-act="sendSuggestion" data-arg="${id}">Send suggestion</button>`);
  }
  if(key==='adjust')return ACT.mealSlot({dataset:{arg:todayIso()+'|dinner'}});
  el.disabled=true;
  try{
    let reply, after, success='Done';
    if(key==='fed'){
      await api('phone-action',{id:i.id,at:i.at,action:key});await loadData(['pet']);await loadInbox();closeSheet();refresh();return toast('Feeding recorded');
    }
    if(key==='complete'){
      await loadData(['task']);
      const task=D.task.find(t=>t.id===i.arg);
      if(!task || task.done || task.due>todayIso())return toast('That chore is no longer due');
      const r=await api('task-done',{id:i.arg});
      if(r.queued)return toast('Chore will sync when online');
      await loadData(['task']);
      DWLook.finish(); success='Chore completed';
    }else if(key==='cook'){
      await loadData(['meal','recipe']);
      const meal=D.meal.find(m=>m.id===i.arg);
      if(!meal || meal.date!==todayIso() || meal.slot!=='dinner')return toast('This dinner is no longer planned for today');
      const r=D.recipe.find(x=>x.id===meal.recipeId);
      after=()=>r?.steps?.length?ACT.cookStart({dataset:{arg:r.id}}):
        openSheet(`<h2>${esc(meal.name)}</h2><p>Cooking started at ${esc(clock(Date.now()))}</p><p class="dim">${esc(meal.notes||'No recipe steps attached.')}</p><button class="btn" data-act="openMeals">Meal plan</button>`);
    }else if(key==='add'){
      await loadData(['meal','recipe','gitem','inv']);
      if(i.request){
        const p=parseIng(i.arg);
        if(!D.gitem.some(g=>!g.done && g.name.toLowerCase()===p.name.toLowerCase())){
          const r=await save('gitem',{name:p.name,qty:p.qty,unit:p.unit,category:guessCat(p.name)});
          if(!r)return; if(r.pending)return toast('Queued offline. Reply when connected.');
        }
        reply='add';
      }else{
        const meal=D.meal.find(m=>m.id===i.arg),recipe=D.recipe.find(r=>r.id===meal?.recipeId);
        if(!recipe)return toast('This recipe is no longer linked');
        const have=[...D.inv.filter(x=>x.qty>0),...D.gitem.filter(x=>!x.done)].map(x=>x.name.toLowerCase());
        const missing=recipe.ingredients.filter(g=>!have.some(h=>h.includes(g.name.toLowerCase())||g.name.toLowerCase().includes(h)));
        if(missing.length && !(await addIngredients([{recipe:{...recipe,ingredients:missing},ref:meal.id}])))return;
      }
      after=()=>ACT.openGroceries();
    }else if(key==='have'&&!i.request)success='Reminder dismissed';
    else {reply=key;success='Reply sent';}
    await api('inbox-act',{id:i.id,reply});
    i.read=1;i.choices=[];refreshBadge();
    closeSheet();refresh();
    if(after)after();else toast(success);
  }catch(x){toast(x.message);}finally{el.disabled=false;}
};
ACT.sendSuggestion=async el=>{
  const date=$('#replyDate').value,time=$('#replyTime').value;
  if(!date||!time||date<todayIso())return toast('Choose a date and time');
  el.disabled=true;
  try{
    await api('inbox-act',{id:Number(el.dataset.arg),reply:'suggest',date,time});
    closeSheet();toast('Suggestion sent');await loadInbox();
  }catch(x){toast(x.message);}finally{el.disabled=false;}
};

async function openNotifHash() {
  if(location.hash==='#activity'&&ME&&!document.body.classList.contains('gated')){
    history.replaceState(null,'',location.pathname);
    await ACT.openInbox();if(INBOX&&$('#sheet.on .dw-inbox')){INF='activity';openSheet(inboxSheet())}return;
  }
  const m=location.hash.match(/^#n=(\d+)(?:&choice=([a-z]+))?$/);
  if(!m || !ME || document.body.classList.contains('gated'))return;
  history.replaceState(null,'',location.pathname);
  try {
    await loadInbox();
    const i=INBOX.items.find(x=>x.id===Number(m[1]));
    if(!i)return ACT.openInbox();
    if(i.choices?.length)return noticeDetails(i,m[2]);
    await openFromInbox(i);
  }catch(e){toast(e.message);}
}
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.open) { location.hash = new URL(e.data.open, location.href).hash; openNotifHash(); } });
window.addEventListener('hashchange', openNotifHash);

// ---------- notification settings ----------
const b64uToBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
async function deviceSub() { try { const r = await navigator.serviceWorker.getRegistration('/dayweave/'); return r && await r.pushManager.getSubscription(); } catch { return null; } }
function rememberPhone(id,on){
  try{if(on)localStorage.setItem('dw-alerts-'+id,'1');else localStorage.removeItem('dw-alerts-'+id)}catch{}
  keepAlive(on).catch(()=>{});
}
// Lets the service worker keep this phone registered in the background (it needs the public server key), and asks
// the browser to wake it twice a day to check. Chrome only allows the wake-ups for DayWeaver installed as an app.
async function keepAlive(on){
  const c=await caches.open('dayweave-meta');
  if(!on)return c.delete('/dayweave/__alerts');
  const k=(INBOX||await loadInbox())?.key;if(k&&ME)await c.put('/dayweave/__alerts',new Response(JSON.stringify({k,uid:String(ME.id)})));
  const reg=await navigator.serviceWorker.getRegistration('/dayweave/');
  if(reg?.periodicSync&&(await navigator.permissions.query({name:'periodic-background-sync'}).catch(()=>({}))).state==='granted')await reg.periodicSync.register('dw-keep-alerts',{minInterval:12*3600000}).catch(()=>{});
}
// Quietly reconnect this phone when the push service dropped its registration (Android/Chrome does this now and
// then) but notifications are still allowed here. No prompt is shown: the browser only allows this while permission
// is already granted. At most one try every 30 minutes, so a broken phone never loops.
async function healPhone(owner, old) {
  const key = 'dw-alert-heal-' + owner.id;
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !('PushManager' in window)) return false;
    if (Date.now() - Number(sessionStorage.getItem(key) || 0) < 1800000) return false;
    sessionStorage.setItem(key, Date.now());
    const reg = await navigator.serviceWorker.getRegistration('/dayweave/'); if (!reg) return false;
    const k = (INBOX || await loadInbox())?.key; if (!k || owner !== ME) return false;
    if (old) await old.unsubscribe().catch(() => {});
    const fresh = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(k) });
    if (owner !== ME) return false;
    const r = await api('push', { sub: fresh.toJSON() });
    if (!r?.registered) return false;
    rememberPhone(owner.id, true); toast('Notifications reconnected on this phone.');
    return true;
  } catch { return false; }
}
async function checkPhone(sub) {
  const owner=ME;
  try {
    const s=sub || await deviceSub();
    if(!owner||owner!==ME)return;
    if(!s){
      if(localStorage.getItem('dw-alerts-'+owner.id)&&!sub){
        if(await healPhone(owner,null))return true;
        const off=typeof Notification!=='undefined'&&Notification.permission!=='granted';
        const key='dw-alert-check-'+owner.id;
        if(Date.now()-Number(sessionStorage.getItem(key)||0)>1800000){
          toast(off?'Notifications are turned off for DayWeaver on this phone. Tap the bell, then Notification settings, to turn them back on.':'This phone stopped getting notifications. Tap the bell, then Notification settings, to reconnect.');
          sessionStorage.setItem(key,Date.now());
        }
      }
      return false;
    }
    const result=await api('push',{sub:s.toJSON(),refresh:true});
    if(owner!==ME)return;
    if(result.registered)rememberPhone(owner.id,true);
    else if(!sub&&localStorage.getItem('dw-alerts-'+owner.id)&&await healPhone(owner,s))return true;
    if(!sub&&(!result.registered||result.trouble||s.expirationTime&&s.expirationTime<=Date.now())){
      const label=!result.registered?'This phone stopped getting notifications':result.trouble||'Subscription expired';
      const key='dw-alert-check-'+owner.id;
      if(Date.now()-Number(sessionStorage.getItem(key)||0)>1800000){
        toast(label+'. Tap the bell, then Notification reliability.');sessionStorage.setItem(key,Date.now());
      }
    }
    return result.registered;
  }catch{return undefined}
}
async function notifySheet() {
  const b = await loadInbox(), n = b.notify, sub = await deviceSub(), canPush = 'PushManager' in window && 'serviceWorker' in navigator && 'Notification' in window;
  const registered=sub?await checkPhone(sub):false;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone, iOS = /iPhone|iPad/.test(navigator.userAgent);
  const tog = (key, on, label, sub2 = '') => `<label class="row" style="padding:9px 0"><input type="checkbox" data-nset="${esc(key)}" ${on ? 'checked' : ''} style="width:22px;height:22px"><span class="grow">${esc(label)}${sub2 ? `<span class="dim tiny" style="display:block">${esc(sub2)}</span>` : ''}</span></label>`;
  return `<h2>Notifications</h2>${ME.scheduleAdmin?Refine.chip('sysTrace','Delivery audit'):''}${Refine.tonesLink()}<p class="dim small">Push devices · ${Number(b.devices||0)} connected · ${esc(typeof Notification==='undefined'?'Unavailable here':Notification.permission==='granted'?'Permission granted':Notification.permission==='denied'?'Permission denied':'Permission pending')}</p>
  <p class="small dim">On supported phones, expand an alert to complete a task, snooze for 15 minutes, acknowledge a delay or accept a date. Private previews hide buttons. If a change needs review, tap the alert to open DayWeaver.</p>
  <button type="button" class="btn ghost" data-act="dwHealth">Notification reliability</button>
  <div class="glass card"><h3>${ico('bell')}This phone</h3>
    ${!canPush ? `<p class="small">${iOS && !standalone ? 'On iPhone, add DayWeaver to your Home Screen first (More → All settings → Add to Home Screen), then open it from there to turn on notifications.' : 'This browser can’t show notifications. Everything still shows up in the bell.'}</p>`
      : sub ? `<p class="small" style="margin:6px 0">${registered===true?'This phone is connected.':registered===false?'This phone needs to reconnect. Tap Send a test to register it again.':'Could not verify this phone. Try Send a test.'} A test goes only to this phone, even during quiet hours.</p>${/Android/.test(navigator.userAgent) ? '<p class="dim tiny" style="margin:0 0 8px">Android tip: if alerts arrive late, press and hold the DayWeaver icon → <b>App info</b> → <b>Battery</b> → <b>Unrestricted</b>.</p>' : ''}<div class="btns"><button type="button" class="btn ghost" data-act="pushTest">Send a test</button><button type="button" class="btn ghost" data-act="pushOff">Turn off</button></div>`
      : `<p class="small" style="margin:6px 0">${Notification.permission === 'denied' ? `Notifications are blocked for DayWeaver on this phone. ${iOS ? 'Open the <b>Settings</b> app → <b>Notifications</b> → <b>DayWeaver</b> → turn on <b>Allow Notifications</b>, then come back here.' : 'Press and hold the DayWeaver icon → <b>App info</b> → <b>Notifications</b> → on. (In Chrome without the app: ⋮ → <b>Settings</b> → <b>Site settings</b> → <b>Notifications</b> → allow this site.)'}` : 'Get reminders on this phone even when DayWeaver is closed. Each phone turns this on for itself.'}</p>${Notification.permission === 'denied' ? '' : '<button type="button" class="btn" data-act="pushOn">Turn on notifications</button>'}`}</div>
  <div class="glass card"><h3>Notification grouping</h3>  ${tog('bundle',n.bundle!==false,'Group related updates','Combine routine updates in 15-minute windows. Requests and urgent alerts stay separate.')}</div>
  <div class="glass card"><h3>Tomorrow briefing</h3>
  ${tog('briefOn',!!n.briefing,'Send an evening summary','Both schedules, dinner notes, plans and responsibilities. Enable the digest category below.')}
  <input type="time" aria-label="Briefing time" id="briefAt" value="${esc(n.briefing||'19:00')}"></div>
  <div class="glass card"><h3>${ico('sparkles')}Daily briefing</h3><div class="row" style="gap:10px;margin-top:8px"><label class="row grow"><input type="checkbox" data-nset="digestOn" ${n.digest ? 'checked' : ''} style="width:22px;height:22px"><span>A summary of my day at</span></label><input type="time" id="nDigest" value="${esc(n.digest || '07:30')}" style="width:120px" aria-label="Digest time"></div></div>
  <div class="glass card"><label for="nDinner">Dinner reminder time</label><input type="time" id="nDinner" value="${esc(n.dinnerTime || '17:00')}"><p class="dim small">Enable “Remind me to start a planned dinner” below. Reminders can take a few minutes.</p></div>
  <div class="glass card"><h3>Notification priorities</h3>
  <p class="small dim">Immediate · Running late<br>Important · Schedules, events and responses<br>Routine · Household and meals<br>Optional · Ideas and recaps</p>
  ${tog('workQuiet',n.workQuiet,'Quiet during my shifts','Keep reminders in the inbox during scheduled work.')}
  ${tog('importantPass',n.importantPass,'Allow important alerts during work','Quiet hours and sleep preferences still apply.')}
  <p class="dim small">Running late bypasses quiet times. The bell counts only items that need action.</p></div>
  <div class="glass card"><h3>${ico('lock')}Quiet hours</h3><label class="row" style="gap:10px;margin-top:8px"><input type="checkbox" data-nset="quietOn" ${n.quiet.on ? 'checked' : ''} style="width:22px;height:22px"><span>Hold notifications from</span></label><div style="display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:8px;align-items:center;margin-top:8px"><input type="time" id="nQf" value="${esc(n.quiet.from)}" aria-label="Quiet hours start"><span class="dim">to</span><input type="time" id="nQt" value="${esc(n.quiet.to)}" aria-label="Quiet hours end"></div><p class="dim tiny" style="margin:6px 0 0">They still land in the bell. Running-late alerts always come through.</p>
    <label class="row" style="padding:9px 0 0"><input type="checkbox" data-nset="private" ${n.preview === 'private' ? 'checked' : ''} style="width:22px;height:22px"><span class="grow">Hide details on the lock screen<span class="dim tiny" style="display:block">Shows only “You have something new.”</span></span></label></div>
  <div class="glass card"><h3>${ico('check')}What to remind me about</h3>${Object.entries(b.rules).map(([k, r]) => tog('rule:' + k, k in n.rules ? n.rules[k] : r.on, r.label)).join('')}</div>
  <div class="glass card"><h3>${ico('list')}Categories</h3>${Object.entries(b.cats).map(([k, nm]) => tog('cat:' + k, n.cats[k] !== false, nm)).join('')}</div>
  <button type="button" class="btn" data-act="notifySave">Save</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="autoLog">Automation history</button>`;
}
ACT.openNotifySettings = async () => { SHEET_LIVE = null; openSheet('<h2>Notifications</h2><p class="dim">Loading…</p>'); openSheet(await notifySheet()); };
ACT.notifySave = async () => {
  const v = k => { const e = document.querySelector(`[data-nset="${k}"]`); return e ? e.checked : false; };
  const notify = { bundle:v('bundle'),workQuiet:v('workQuiet'),importantPass:v('importantPass'),briefing:v('briefOn')?$('#briefAt').value:'', dinnerTime: $('#nDinner').value, rules: {}, cats: {}, digest: v('digestOn') ? $('#nDigest').value : '', quiet: { on: v('quietOn'), from: $('#nQf').value, to: $('#nQt').value }, preview: v('private') ? 'private' : 'full' };
  document.querySelectorAll('[data-nset^="rule:"]').forEach(e => { notify.rules[e.dataset.nset.slice(5)] = e.checked; });
  document.querySelectorAll('[data-nset^="cat:"]').forEach(e => { notify.cats[e.dataset.nset.slice(4)] = e.checked; });
  try { const r = await api('profile', { notify }); ME.prefs = r.prefs; INBOX = null; toast('Saved'); closeSheet(); } catch (x) { toast(x.message); }
};
ACT.pushOn = async () => {
  const owner=ME;
  try {
    if ((await Notification.requestPermission()) !== 'granted') return toast('Notifications weren’t allowed.');
    const reg = await navigator.serviceWorker.register('/dayweave/sw.js', { scope: '/dayweave/' }); await navigator.serviceWorker.ready;
    const key = (INBOX || await loadInbox()).key; if (!key) return toast('Notifications aren’t set up on the server yet.');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) });
    if(owner!==ME)return;await api('push', { sub: sub.toJSON(), test: true });if(owner!==ME)return;rememberPhone(owner.id,true); toast('Test accepted. Check this phone.'); openSheet(await notifySheet());
  } catch (x) { toast(x.message || 'Couldn’t turn notifications on.'); }
};
ACT.pushTest = async () => { const s = await deviceSub(); if (!s) return toast('Turn notifications on for this phone first'); try { await api('push', { sub: s.toJSON(), test: true }); toast('Push service accepted the test. Check this phone.');if($('#sheet.on [data-act=pushTest]'))openSheet(await notifySheet()); } catch (x) { toast(x.message); } };
ACT.pushOff = async () => { rememberPhone(ME.id,false); const s = await deviceSub(); if (s) { await api('push', { off: true, endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe().catch(() => {}); } toast('Turned off on this phone'); openSheet(await notifySheet()); };
ACT.autoLog = async () => { try { const r = await api('automations'); openSheet(`<h2>Automation history</h2><p class="dim small" style="margin:-6px 0 12px">Reminders and suggestions DayWeaver sent you in the last 60 days.</p><div class="glass card list" style="padding:2px 12px">${r.log.map(l => `<div class="li small"><span class="grow">${esc(l.result)}<span class="dim tiny" style="display:block">${esc(l.rule)} · ${esc(new Date(l.at).toLocaleString())}</span></span></div>`).join('') || '<div class="li dim small">Nothing yet.</div>'}</div><button type="button" class="btn ghost" data-act="openNotifySettings">Back</button>`); } catch (x) { toast(x.message); } };

// ---------- calendar subscription ----------
async function calSubSheet() {
  const on = (await api('ics-status')).on;
  return `<h2>${ico('calendar')} Calendar subscription</h2><p class="small">See your shifts, both of your events (${PARTNER ? esc(PARTNER.name) + '’s' : 'your partner’s'} private ones as “busy”) and trips in Apple, Google or Samsung Calendar. Surprises are never included.</p>
  ${on ? '<p class="small">A link is active. Making a new one turns the old one off.</p>' : ''}<div id="icsBox"></div>
  <button type="button" class="btn" data-act="icsNew">${on ? 'Make a new link' : 'Make my calendar link'}</button>${on ? '<button type="button" class="btn ghost" style="margin-top:10px" data-act="icsOff">Turn the link off</button>' : ''}
  <p class="dim tiny" style="margin-top:10px">Anyone with the link can see what’s in it, so keep it to yourself. It updates about every hour.</p>`;
}
ACT.openCalSub = async () => { SHEET_LIVE = null; openSheet(await calSubSheet()); };
ACT.icsNew = async () => { try { const r = await api('ics-token', {}); const url = location.origin + r.path; $('#icsBox').innerHTML = `<div class="glass card"><input id="icsUrl" readonly value="${esc(url)}" aria-label="Calendar link"><div class="btns"><button type="button" class="btn" data-act="icsCopy">Copy link</button><a class="btn ghost" href="${esc(url.replace(/^https:/, 'webcal:'))}">Add to calendar</a></div><p class="dim tiny" style="margin:6px 0 0">Google Calendar: Settings → Add calendar → From URL, and paste it.</p></div>`; } catch (x) { toast(x.message); } };
ACT.icsCopy = async () => { try { await navigator.clipboard.writeText($('#icsUrl').value); toast('Copied'); } catch { $('#icsUrl').select(); } };
ACT.icsOff = async () => { await api('ics-token', { off: true }).catch(() => {}); toast('Turned off'); ACT.openCalSub(); };


function phoneAdvice(sub,registered,b){
 const issues=[],can='Notification' in window&&'PushManager' in window&&'serviceWorker' in navigator;
 const ios=/iPhone|iPad/.test(navigator.userAgent);
 if(!can)issues.push(ios?'Open DayWeaver from the Home Screen after adding it in Safari.':'Open DayWeaver in a browser with push support.');
 else if(Notification.permission==='denied')issues.push('Allow DayWeaver in your phone or browser notification settings, then return here.');
 else if(!sub||sub.expirationTime&&sub.expirationTime<=Date.now())issues.push('No active subscription on this phone. Reconnect to receive alerts.');
 else if(registered===false)issues.push('The server no longer recognizes this subscription. Reconnect this phone.');
 else if(registered===undefined)issues.push('Could not check the phone registration. Refresh when online.');
 if(!b.last||Date.now()-b.last>600000)issues.push('Background checks are late. Reconnecting your phone will not restart the scheduler.');
 const action=can&&Notification.permission!=='denied'?'<button class="btn ghost" data-act="pushRepair">Reconnect and send a test</button>':'';
 return '<section class="glass card"><h3>Notification reliability</h3>'+issues.map(x=>'<p class="small">'+esc(x)+'</p>').join('')+
 '<p class="small">'+(b.retries||0)+' pending retries · temporary failures can retry for up to five minutes.</p>'+
 '<p class="small">If a test is accepted but stays silent, check Focus, scheduled summaries and battery restrictions. Run the closed-app test after reconnecting.</p>'+action+'</section>';
}
ACT.pushRepair=async()=>{
 const owner=ME;
 if(!confirm('Reconnect DayWeaver on this phone and send one test notification?'))return;
 try{
   if(await Notification.requestPermission()!=='granted'||ME!==owner)return toast('Allow alerts on this phone first.');
   const sub=await deviceSub();
   if(ME!==owner)return;
   if(sub){
     const known=await checkPhone(sub);
     if(ME!==owner)return;
     if(known===false||sub.expirationTime&&sub.expirationTime<=Date.now())await sub.unsubscribe();
   }
   if(ME===owner)await ACT.pushOn();
 }catch(e){toast(e.message)}
};

setInterval(()=>{if(ME&&!document.hidden&&navigator.onLine&&!document.body.classList.contains('gated'))checkPhone()},300000);
