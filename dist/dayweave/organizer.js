'use strict';
// ---------- right now: running late and status ----------
const STATES = { free: ['🟢', 'Free'], busy: ['🔴', 'Busy'], work: ['💼', 'At work'], driving: ['🚗', 'Driving'], out: ['🛍️', 'Out'], sleep: ['😴', 'Sleeping'], home: ['🏠', 'Home safe'], custom: ['💬', ''] };
const activeLate = uid => D.late.filter(l => l.owner === uid && !l.cancelled && l.until > Date.now()).sort((a, b) => b.updated - a.updated)[0];
const activeStatus = uid => D.status.filter(s => s.owner === uid && (!s.until || s.until > Date.now())).sort((a, b) => b.updated - a.updated)[0];
function nowCard() {
  const row = p => { const l = activeLate(p.id), s = activeStatus(p.id), st = s && STATES[s.state], md = moodOf(p.id);
    return `<div class="row" style="padding:7px 0"><span class="dot" style="background:${esc(p.color)}"></span><span class="grow">${esc(p.name)}${p.me ? ' <span class="dim small">(you)</span>' : ''}${l ? `<span class="small" style="display:block;color:var(--warn);font-weight:700">⏱ Running ${l.minutes} min late${l.arrive ? ` · here ~${esc(tfmt(tmin(l.arrive)))}` : ''}</span>${l.message ? `<span class="dim tiny" style="display:block">“${esc(l.message)}”</span>` : ''}` : ''}</span><span class="small">${md ? `<span role="img" title="${esc(MOODS[md.weather])}" aria-label="Today: ${esc(MOODS[md.weather])}">${Atlas.feeling(md.weather)}</span> ` : ''}${st ? `${Four.icon(s.state)} ${esc(s.text || st[1])}` : (md ? '' : '<span class="dim">—</span>')}</span></div>`; };
  return `${moodCareCard()}<section class="glass card" aria-labelledby="hNow"><div class="spread"><h3 id="hNow">${ico('users')}Daily Check-in</h3></div>${people().map(row).join('')}${moodPicker()}${Moments.energy()}
  ${shiftEndedToday() && !(activeStatus(ME.id) && activeStatus(ME.id).state === 'home') ? `<button type="button" class="btn" style="margin-top:8px" data-act="homeSafe">${ico("home")} I made it home</button>` : ''}
  ${PARTNER ? `<button type="button" class="btn ghost" style="margin-top:8px" data-act="pulse" aria-label="Send ${esc(PARTNER.name)} a pulse: thinking of you">${ico('heart')} Pulse — thinking of you</button>` : ''}
  <div class="btns" style="margin-top:6px"><button type="button" class="btn ghost" data-act="lateOpen">${activeLate(ME.id) ? 'Update “running late”' : '⏱ Running late'}</button><button type="button" class="btn ghost" data-act="statusOpen">Set my status</button></div></section>`;
}
function lateSheet() {
  const l = activeLate(ME.id), now = new Date(), base = now.getHours() * 60 + now.getMinutes();
  return `<h2>⏱ Running late</h2><p class="dim small" style="margin:-6px 0 12px">${PARTNER ? esc(PARTNER.name) + ' gets a notification.' : 'Your partner gets a notification.'} No location is shared.</p>
  <div class="chips" style="margin-bottom:12px">${[5, 10, 15, 30, 60].map(m => `<button type="button" class="chip ${l && l.minutes === m ? 'on' : ''}" data-act="lateMin" data-arg="${m}">${m} min</button>`).join('')}</div>
  <form data-act="lateSend">${grid2(`<div class="field"><label for="ltM">Minutes late</label><input id="ltM" inputmode="numeric" value="${esc(l ? l.minutes : 15)}" data-act="lateCalc"></div><div class="field"><label for="ltA">Arriving around</label><input id="ltA" type="time" value="${esc(l ? l.arrive : `${String(Math.floor((base + 15) / 60) % 24).padStart(2, '0')}:${String((base + 15) % 60).padStart(2, '0')}`)}"></div>`)}
  <div class="field"><label for="ltT">Message (optional)</label><input id="ltT" maxlength="140" value="${esc(l ? l.message : '')}" placeholder="e.g. Stuck in traffic"></div>
  <div class="field"><label for="ltX">Clear it after</label><select id="ltX"><option value="60">An hour after I arrive</option><option value="15">15 minutes after</option><option value="180">3 hours after</option></select></div>
  <button class="btn">${l ? 'Update' : 'Let them know'}</button></form>${l ? `<button type="button" class="btn ghost" style="margin-top:10px" data-act="lateCancel">I’m back on time — cancel it</button>` : ''}`;
}
ACT.lateOpen = () => { SHEET_LIVE = null; openSheet(lateSheet()); };
ACT.lateMin = el => { $('#ltM').value = el.dataset.arg; ACT.lateCalc($('#ltM')); document.querySelectorAll('[data-act="lateMin"]').forEach(c => c.classList.toggle('on', c === el)); };
ACT.lateCalc = el => { const m = Number(el.value) || 0, n = new Date(), t = n.getHours() * 60 + n.getMinutes() + m; $('#ltA').value = `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
ACT.lateSend = async (el, e) => {
  e.preventDefault(); const l = activeLate(ME.id), minutes = Number($('#ltM').value), arrive = $('#ltA').value; if (!(minutes > 0)) return toast('How many minutes?');
  const n = new Date(), [h, m] = arrive.split(':').map(Number); let at = new Date(n); at.setHours(h, m, 0, 0); if (at < n - 3600000) at = new Date(+at + 864e5);
  const item = { minutes, arrive, message: $('#ltT').value, until: +at + Number($('#ltX').value) * 60000 }; if (l) Object.assign(item, { id: l.id, version: l.version });
  if (await save('late', item)) { closeSheet(); refresh(); toast(`${PARTNER ? PARTNER.name : 'Your partner'} knows`); }
};
ACT.lateCancel = async () => { const l = activeLate(ME.id); if (l && await save('late', { id: l.id, version: l.version, minutes: l.minutes, arrive: l.arrive, message: l.message, until: Date.now() + 600000, cancelled: true })) { closeSheet(); refresh(); toast('Cancelled'); } };
ACT.statusOpen = () => { SHEET_LIVE = null; const s = activeStatus(ME.id); openSheet(`<h2>My status</h2><div class="list glass card" style="padding:2px 12px">${Object.entries(STATES).filter(([k]) => k !== 'custom').map(([k, [em, nm]]) => `<button type="button" class="li" style="width:100%;text-align:left" data-act="statusSet" data-arg="${k}">${Four.icon(k)} <span class="grow">${nm}</span>${s && s.state === k ? '✓' : ''}</button>`).join('')}</div>
  <button class="chip" data-act="fourHeading">${Four.icon('road')} Heading home · 1h by default</button>
  <form data-act="statusCustom" class="row" style="gap:8px"><input id="stT" maxlength="60" placeholder="Or say something…" class="grow" aria-label="Custom status" value="${esc(s && s.state === 'custom' ? s.text : '')}"><button class="btn" style="width:auto;padding:12px 16px">Set</button></form>
  <div class="field" style="margin-top:10px"><label for="stU">Clear it</label><select id="stU"><option value="0">When I change it</option><option value="3600000">In 1 hour</option><option value="14400000">In 4 hours</option><option value="tonight">At midnight</option></select></div>
  ${s ? '<button type="button" class="btn ghost" data-act="statusClear">Clear my status</button>' : ''}`); };
const stUntil = () => { const v = $('#stU').value; if (v === 'tonight') { const d = new Date(); d.setHours(23, 59, 0, 0); return +d; } return Number(v) ? Date.now() + Number(v) : 0; };
async function setStatus(state, text) { const s = D.status.find(x => x.owner === ME.id), item = { state, text, until: stUntil() }; if (s) Object.assign(item, { id: s.id, version: s.version }); if (await save('status', item)) { closeSheet(); refresh(); } }
ACT.fourHeading=()=>{if($('#stU').value==='0')$('#stU').value='3600000';return setStatus('custom','Heading home')};
ACT.statusSet = el => setStatus(el.dataset.arg, '');
ACT.statusCustom = (el, e) => { e.preventDefault(); const t = $('#stT').value.trim(); if (t) setStatus('custom', t); };
ACT.statusClear = async () => { const s = D.status.find(x => x.owner === ME.id); if (s && await save('status', { id: s.id, version: s.version, state: s.state, text: s.text, until: Date.now() + 300000 })) { s.until = Date.now() - 1; closeSheet(); refresh(); } };

// ---------- search ----------
const recentKey=()=>'dw-recent-searches:'+ME.id;
const recent = () => { try { return JSON.parse(localStorage.getItem(recentKey()) || '[]'); } catch { return []; } };
const KIND_NAME = { inbound: 'To review', qa: 'Daily question', qpool: 'Question pool', surprise: 'Surprise', shift: 'Work', event: 'Calendar', meal: 'Meals', recipe: 'Recipes', idea: 'Meal ideas', gitem: 'Groceries', task: 'Chores', routine: 'Routines', inv: 'Pantry', note: 'Notes', pet: 'Pets', vehicle: 'Garage', dateidea: 'Date ideas', memory: 'Memories', album: 'Albums', bucket: 'Bucket list', wish: 'Wishlist', countdown: 'Countdowns', travel: 'Trips' };
const OPEN_BY = { qa: 'openQA', qpool: 'qaPool', surprise: 'surpriseOpen', shift: 'dayOpen', event: 'eventOpen', meal: 'dayOpen', recipe: 'recipeOpen', idea: 'openMeals', gitem: 'openGroceries', task: 'taskOpen', routine: 'routineOpen', inv: 'invOpen', note: 'noteOpen', pet: 'petOpen', vehicle: 'vehOpen', dateidea: 'ideaOpen', memory: 'memoryOpen', album: 'albumOpen', bucket: 'bucketEdit', wish: 'wishEdit', countdown: 'countdownEdit', travel: 'tripOpen' };
let SR = { q: '', results: null, t: 0 };
// Keep navigation and plan drafts local. Only ordinary record searches use the household API.
const Commands=(()=>{
 const sections=[
   ['dinner',/^(dinner|supper|lunch|breakfast|meals?|food|eat|recipes?|restaurant|cooking|menu)$/i,['openMeals','dinnerHub','eatAsk','openRecipes','eatOpen','openRestaurants']],
   ['dates',/^(date( night)?s?|activit(y|ies)|things to do|go out|going out|stay in|fun|favou?rites?|old favou?rites?)$/i,['doAsk','doFav','openDates','openActivities','openSpots']],
   ['work',/^(work|shifts?|job|schedules?|hours)$/i,['scheduleHub','importShots','dwReview','openRadar']],
   ['pets',/^(pets?( care)?|vet|cats?|dogs?|feeding|litter)$/i,['openPets','openChores']],
   ['shopping',/^(shopping|grocer(y|ies)|pantry|inventory)$/i,['openGroceries','openShop','openInv']],
   ['calendar',/^(calendar|events?|plans?|timeline|today|tomorrow)$/i,['dwTimeline','openRadar','openWeave','decisions98']],
   ['tasks',/^(chores?|tasks?|reminders?|notes?)$/i,['openChores','openNotes','openRoutines']]
 ];
 function classify(q){
   const s=q.trim().replace(/\s+/g,' ');
   if(!s)return 'empty';
   if(/^(?:please |can you )?(add|set|remind me|schedule |create|move|reschedule|change|cancel|remove|delete|i work|plan (?:a |an )?[\w]+ .+)\b/i.test(s))return 'draft';
   if(Companion.natural(s))return 'question';
   return sections.find(([,pattern])=>pattern.test(s))?.[0]||'keyword';
 }
 const shortcut=(act,title,desc,icon,arg='')=>`<button class="cmdRow" data-act="${act}" data-arg="${esc(arg)}"><i>${ico(icon||'chev')}</i><span class="grow"><b>${esc(title)}</b>${desc?'<small>'+esc(desc)+'</small>':''}</span>${ico('chev')}</button>`;
 const group=(title,html)=>html?`<section class="glass card cmdGroup"><h3>${esc(title)}</h3>${html}</section>`:'';
 const chip=Refine.chip;
 function body(state){
   const q=state.q.trim(),kind=classify(q),today=todayIso(),day=/^tomorrow$/i.test(q)?isoAdd(today,1):today;
   const slot=/^(breakfast|lunch)$/i.test(q)?q.toLowerCase():'dinner';
   const tools={...Refine.directory(),decisions98:['users','Decision board'],dailyBrief:['sparkles','Daily briefing'],openSync:['check','Sync & offline'],moreHub:['user','Profile & settings'],openMeals:['utensils','Meal planning'],openPets:['paw','Pet care'],eatOpen:['heart','Restaurant voting'],openRecipes:['note','Saved recipes']};
   const valid=a=>Object.hasOwn(tools,a)&&typeof ACT[a]==='function'&&a!=='openAssist';
   const link=a=>shortcut(a,tools[a][1],a==='openRecipes'?D.recipe.length+' saved':a==='openMeals'?'Browse the week':a==='dinnerHub'?'Recipes, restaurants and votes':'',tools[a][0],a==='sleepEdit'?today:'');
   const ask=q?shortcut('continueAsk','Ask DayWeaver about this','Open the assistant with this request','sparkles',q):'';
   const examples=`<div class="chips cmdChips">${['Dinner','Work','Pet care','Shopping'].map(x=>chip('srRecent',x,x)).join('')}</div>`;
   if(kind==='empty'){
     const recentTools=Organize.get('recent98').split(',').filter(valid).slice(0,3);
     return examples+'<p class="dim tiny" style="margin:2px 4px 6px">Try asking</p><div class="chips cmdChips">'+['When are we both off next?','What’s for dinner tomorrow?','What did we eat last Friday?'].map(x=>chip('srRecent',x,x)).join('')+'</div>'+group('Quick actions',shortcut('createDay','Create an entry',longDate(day),'plus',day)+shortcut('dwText','Quick entry','Type or dictate a plan','note'))+
       (recent().length?'<div class="chips">'+recent().map(v=>chip('srRecent',v,v)).join('')+chip('srClear','Clear recent searches')+'</div>':'')+
       group(recentTools.length?'Recently used':'Shortcuts',(recentTools.length?recentTools:quickList().filter(valid).slice(0,3)).map(link).join(''))+
       '<details class="dw-fold"><summary>All features</summary>'+Object.keys(tools).filter(valid).sort((a,b)=>tools[a][1].localeCompare(tools[b][1])).map(link).join('')+'</details>';
   }
   if(kind==='question')return Companion.search(q)||ask;
   if(kind==='draft')return group('Review before saving',ask+shortcut('reviewDraft','Quick entry','Edit this wording and review the details','note',q));
   let context='',actions='';
   const button=(a,label,arg='')=>`<button type="button" class="btn" data-act="${a}" data-arg="${esc(arg)}">${esc(label)}</button>`;
   if(kind==='dinner'){
     const meal=mealsOn(day).filter(m=>m.slot===slot).map(m=>m.name).join(', ');
     const label=slot[0].toUpperCase()+slot.slice(1),time=ourTime(day);
     context=group('Today · '+label,`<b>${esc(meal||label+' is open')}</b><p class="small dim">${esc(time.kind==='unknown'?'Shared time needs confirmed schedules':ourTimeText(time)[0])}</p>${button('mealSlot',(meal?'Review ':'Plan ')+slot,day+'|'+slot)}`);
   }else if(kind==='work'){
     context=group('Work today',people().map(p=>`<p class="small">${esc(p.name)} · ${esc(shiftsOn(day,p.id).map(shiftText).join(', ')||'Unconfirmed')}</p>`).join('')+button('shiftNew','Add a shift',day));
   }else if(kind==='pets'){
     const rows=D.pet.map(p=>shortcut('petOpen',p.name,openTasks(t=>t.petId===p.id&&t.due&&t.due<=day).length+' tasks due','paw',p.id));
     context=group('Pet care',rows.join('')+button(D.pet.length?'taskNew':'petNew',D.pet.length?'Add pet task':'Add a pet',D.pet.length?JSON.stringify({category:'pet',due:day,petId:D.pet.length===1?D.pet[0].id:''}):''));
   }else if(kind==='shopping')actions=shortcut('newGrocery','Add groceries',D.gitem.filter(i=>!i.done).length+' left to buy','cart');
   else if(kind==='calendar')actions=shortcut('eventNew','Add event',longDate(day),'calendar',day)+shortcut('dayOpen','See day',longDate(day),'timer',day);
   else if(kind==='tasks')actions=shortcut('taskNew','Add task','','check',JSON.stringify({due:day}))+shortcut('noteNew','Write note','','note');
   const ids=sections.find(x=>x[0]===kind)?.[2]||Object.keys(tools).filter(a=>tools[a][1].toLowerCase().includes(q.toLowerCase()));
   const go=ids.filter(valid).map(link);
   const matches=(state.results||[]).filter(x=>Object.hasOwn(OPEN_BY,x.kind)).map(r=>shortcut('srOpen',r.title,KIND_NAME[r.kind]||r.kind,'search',[r.kind,r.id,r.date||''].join('|')));
   const list=(label,items)=>group(label,items.slice(0,5).join('')+(items.length>5?`<details class="dw-fold"><summary>${items.length-5} more</summary>${items.slice(5).join('')}</details>`:''));
   return examples+context+group('Quick actions',actions)+list('Go to',go)+list(state.local?'Saved on this device':'Matching entries',matches)+
    (!go.length&&!context&&!matches.length&&!actions?'<p class="dim small">'+(state.loading?'Searching…':state.local?'No matches in the offline copy.':'No matches. Try a shortcut above.')+'</p>':'')+group('Assistant',ask);
 }
 return {body,classify};
})();
function searchSheet(){
 return `<h2>Search &amp; ask</h2><div class="cmdBox">${ico('search')}<input id="srQ" type="search" maxlength="240" autocomplete="off" aria-label="Search or ask DayWeaver" placeholder="Search or ask anything…" value="${esc(SR.q)}" data-act="srType"><button type="button" aria-label="Clear search" data-act="cmdClear">×</button></div><div id="srBody">${Commands.body(SR)}</div>`;
}
ACT.openSearch=()=>{SHEET_LIVE=null;clearTimeout(SR.t);SR={q:'',results:null};openSheet(searchSheet());$('#srQ')?.focus({preventScroll:true})};
ACT.cmdClear=()=>{ACT.srRecent({dataset:{arg:''}});$('#srQ').focus()};
ACT.srType=el=>{
 clearTimeout(SR.t);SR={q:el.value,results:null,loading:true};
 $('#srBody').innerHTML=Commands.body(SR);
 if(Commands.classify(SR.q)!=='question')SR.t=setTimeout(runSearch,250);
};
async function runSearch(){
 const state=SR,who=ME,q=state.q.trim(),kind=Commands.classify(q);
 let results=null,local=false;
 if(q.length>=2&&!['draft','question'].includes(kind)){
   try{
     if(OFFLINE||!navigator.onLine||OUT.length)throw Error();
     results=(await api('search?q='+encodeURIComponent(q))).results;
   }catch{if(who!==ME)return;local=true;results=Companion.localSearch(q)}
 }
 if(state!==SR||ME!==who||!$('#srBody'))return;
 Object.assign(state,{results,local,loading:false});
 $('#srBody').innerHTML=Commands.body(state);
}
ACT.srRecent=el=>{clearTimeout(SR.t);$('#srQ').value=el.dataset.arg;ACT.srType($('#srQ'));clearTimeout(SR.t);runSearch()};
ACT.srClear=()=>{try{localStorage.removeItem(recentKey())}catch{}$('#srBody').innerHTML=Commands.body(SR)};

ACT.srOpen = async el => {
  const [kind, id, date] = el.dataset.arg.split('|');
  try { const r = [SR.q.trim(), ...recent().filter(x => x.toLowerCase() !== SR.q.trim().toLowerCase())].slice(0, 8); localStorage.setItem(recentKey(), JSON.stringify(r)); } catch {}
  if (date && ['shift', 'event', 'meal'].includes(kind)) await ensureRange(date);
  const f = ACT[OPEN_BY[kind]]; if (f) f({ dataset: { arg: ['shift', 'meal'].includes(kind) ? date : id }, value: '' });
};

// ---------- activity history and recently deleted ----------
let AV = 'history';
async function activitySheet() {
  const r = AV === 'history' ? await api('activity') : await api('deleted');
  const when = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const verb = { create: 'added', update: 'changed', delete: 'deleted', done: '', restore: 'restored', undo: '' };
  return `<h2>History</h2>${Refine.strip(Refine.chip('dwChanges','Since last visit'),Refine.chip('dwRollback','Roll back imports'))}<div class="seg" style="margin-bottom:12px"><button type="button" class="${AV === 'history' ? 'on' : ''}" data-act="actView" data-arg="history">Recent changes</button><button type="button" class="${AV === 'deleted' ? 'on' : ''}" data-act="actView" data-arg="deleted">Recently deleted</button></div>
  <div class="glass card list" style="padding:2px 12px">${AV === 'history' ? r.items.map(a => `<div class="li" style="align-items:flex-start"><span class="grow"><span style="display:block">${esc(nameOf(a.by) || 'Someone')} ${esc(verb[a.action] ?? a.action)} ${esc(a.summary)}${a.undone ? ' <span class="tag">undone</span>' : ''}</span><span class="dim tiny">${esc(when(a.at))}${a.changedSince ? ' · changed since' : ''}</span></span>${Refine.previous(a)}${a.canUndo ? `<button type="button" class="tag" data-act="actUndo" data-arg="${a.id}">Undo</button>` : ''}</div>`).join('') || '<div class="li dim small">No changes yet.</div>'
    : r.items.map(x => `<div class="li"><span class="grow"><span style="display:block">${esc(x.summary)}</span><span class="dim tiny">Deleted by ${esc(nameOf(x.by) || 'someone')} · ${esc(when(x.deleted))}</span></span>${x.canRestore ? `<button type="button" class="tag" data-act="actRestore" data-arg="${esc(x.id)}">Restore</button>` : ''}</div>`).join('') || '<div class="li dim small">Nothing deleted in the last 30 days.</div>'}</div>
  <p class="dim tiny" style="margin-top:8px">${AV === 'history' ? 'Undo only works if nothing changed it since — it never overwrites a newer edit. Kept 90 days.' : 'Deleted things can be restored for 30 days. Photos are removed right away.'}</p>`;
}
ACT.openActivity = async () => { SHEET_LIVE = null; AV = 'history'; openSheet('<h2>History</h2><p class="dim">Loading…</p>'); openSheet(await activitySheet()); };
ACT.actView = async el => { AV = el.dataset.arg; openSheet(await activitySheet()); };
ACT.actUndo = async el => { try { const r = await api('undo', { id: Number(el.dataset.arg) }); await loadData([r.kind]); refresh(); toast('Undone'); openSheet(await activitySheet()); } catch (x) { toast(x.message); } };
ACT.actRestore = async el => { try { const r = await api('restore', { id: el.dataset.arg }); await loadData([r.kind]); refresh(); toast('Restored'); openSheet(await activitySheet()); } catch (x) { toast(x.message); } };

// ---------- quick access ----------
const QUICK = { dinnerHub:['utensils','Decide Dinner'],storyHub:['images','Our Story'],kitchenHub:['box','Kitchen Inventory'],choresHub:['check','Household Tasks'],checkHub:['heart','Daily Check-in'],scheduleHub:['calendar','Schedule Manager'],littleHub:['heart','Little Things'],openRadar:['calendar','Shared availability'],openActivity:['list','History & undo'], dwReview:["calendar","Schedule review"], dwStudio:["palette","Personalize"], dwUpdates:["sparkles","Updates"], openSpots: ['sparkles', 'Places nearby'], openTonight: ['heart', 'Tonight 🎲'], planNew: ['heart', 'Loose plan'], openActivities: ['sparkles', 'Activities'], openGroceries: ['cart', 'Groceries'], openShop: ['cart', 'Shopping'], openMeals: ['utensils', 'Meals'], openRecipes: ['note', 'Recipes'], openChores: ['check', 'Chores'], openRoutines: ['sparkles', 'Routines'], openInv: ['box', 'Pantry'], openNotes: ['note', 'Notes'], openDates: ['heart', 'Date nights'], openRestaurants: ['utensils', 'Restaurants'], openMemories: ['images', 'Memories'], openCountdowns: ['timer', 'Countdowns'], openTrips: ['plane', 'Trips'], openWish: ['gift', 'Wishlist'], openPets: ['paw', 'Pets'], openGarage: ['car', 'Garage'], openSurprise: ['lock', 'Surprise Mode'], openWeave: ['calendar', 'Weekly Weave'], openDraft: ['heart', 'Date Night Draft'], handoffNew: ['note', 'Note for later'], pulse: ['heart', 'Pulse 💜'], eatAsk: ['utensils', 'What should we eat?'], doAsk: ['map', 'What should we do?'], doFav: ['heart', 'Old favorites'], eatOpen: ['utensils', 'Restaurant voting'], openLeftovers: ['box', 'Leftovers'], openScan: ['images', 'Fridge scan'], recipeSnap: ['images', 'Recipe snap'], openAssist: ['sparkles', 'Ask DayWeaver'], importShots: ['images', 'Shifts from screenshot'] };
// A Dinner duel button someone pinned before it was replaced becomes "What should we eat?".
const quickList = () => [...new Set((ME.prefs.quick && ME.prefs.quick.length ? ME.prefs.quick : ['openGroceries', 'openAssist', 'openWeave', 'openDates']).map(k => k === 'duelOpen' ? 'eatAsk' : k))].filter(k => QUICK[k]);
const quickRow = () => `<section id="quickStrip" aria-label="Quick access" style="margin-bottom:12px"><div class="row" style="gap:8px;padding-bottom:4px">${quickList().map(k => `<button type="button" class="chip" style="white-space:nowrap" data-act="${k}">${ico(QUICK[k][0])}${esc(QUICK[k][1])}</button>`).join('')}</div></section>`;
ACT.quickEdit = () => { SHEET_LIVE = null; const on = new Set(quickList()); openSheet(`<h2>Quick access</h2><p class="dim small" style="margin:-6px 0 12px">Pick up to 8 for Home. Just for you.</p><div class="glass card" style="padding:4px 12px">${Object.entries(QUICK).map(([k, [i, n]]) => `<label class="row" style="padding:8px 0"><input type="checkbox" data-quick="${k}" ${on.has(k) ? 'checked' : ''} style="width:22px;height:22px">${ico(i)}<span class="grow">${esc(n)}</span></label>`).join('')}</div><button type="button" class="btn" data-act="quickSave">Save</button>`); };
ACT.quickSave = async () => { const quick = [...document.querySelectorAll('[data-quick]')].filter(c => c.checked).map(c => c.dataset.quick).slice(0, 8); try { const r = await api('profile', { quick }); ME.prefs = r.prefs; closeSheet(); show('home'); } catch (x) { toast(x.message); } };

// ---------- Weekly Weave: plan the coming week together ----------
const weaveWeekStart = () => { const t = todayIso(), dow = new Date(t + 'T12:00:00Z').getUTCDay(), mon = isoAdd(t, -((dow + 6) % 7)); return dow === 1 || dow === 2 ? mon : isoAdd(mon, 7); };
const weekDays = w => [0, 1, 2, 3, 4, 5, 6].map(i => isoAdd(w, i));
const fp = v => { const s = JSON.stringify(v); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h >>> 0); };
const WSTEPS = [
  ['schedules', 'Work schedules', 'briefcase', w => D.shift.filter(s => weekDays(w).includes(s.date)).map(s => [s.owner, s.date, s.start, s.end, s.status])],
  ['daysoff', 'Days off', 'home2', w => D.shift.filter(s => weekDays(w).includes(s.date) && !['scheduled', 'completed', 'cancelled'].includes(s.status)).map(s => [s.owner, s.date, s.status])],
  ['together', 'Shared availability', 'heart', w => weekDays(w).map(d => ourTimeText(ourTime(d))[0])],
  ['vote', 'Suggest and vote on meals', 'sparkles', w => D.idea.filter(i => i.week === w).map(i => [i.name, i.votes])],
  ['meals', 'Breakfast, lunch and dinner', 'utensils', w => D.meal.filter(m => weekDays(w).includes(m.date)).map(m => [m.date, m.slot, m.name])],
  ['groceries', 'Groceries', 'cart', () => D.gitem.filter(g => !g.done).map(g => g.name)],
  ['chores', 'Household responsibilities', 'check', w => D.task.filter(t => !t.done && !t.petId && t.due && t.due <= isoAdd(w, 6)).map(t => [t.title, t.due, t.who])],
  ['pets', 'Pet care', 'paw', w => D.task.filter(t => !t.done && t.petId && t.due && t.due <= isoAdd(w, 6)).map(t => [t.title, t.due])],
  ['events', 'Upcoming events', 'calendar', w => D.event.filter(e => weekDays(w).includes(e.date)).map(e => [e.date, e.start, e.title || ''])],
  ['dates', 'Time together', 'heart', w => dateEvents().filter(e => weekDays(w).includes(e.date)).map(e => [e.date, e.title])],
  ['reminders', 'Travel and vehicle reminders', 'car', w => [...D.travel.filter(t => t.start <= isoAdd(w, 13) && t.end >= w).map(t => t.name), ...D.vehicle.flatMap(v => vehDue(v).filter(x => x.st !== 'ok').map(x => x.name))]],
];
let WK = null, WSTEP = '';
const weekPlan = w => D.weekplan.find(p => p.week === w);
function stepBody(k, w) {
  const days = weekDays(w), dl = d => esc(fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' }));
  if (k === 'schedules' || k === 'daysoff') return `<div class="glass card" style="padding:6px 12px">${days.map(d => `<div class="row" style="padding:6px 0;align-items:flex-start"><b class="small" style="width:92px">${dl(d)}</b><span class="grow small">${people().map(p => { const sh = shiftsOn(d, p.id); return `<span style="display:block"><span class="dot" style="background:${esc(p.color)}"></span> ${esc(p.name)}: ${sh.length ? esc(sh.map(shiftText).join(', ')) : '<span style="color:var(--warn)">not confirmed</span>'}</span>`; }).join('')}</span></div>`).join('')}</div>
    <div class="btns"><button type="button" class="btn ghost" data-act="bulkOpen">Add my week</button><button type="button" class="btn ghost" data-act="importShots">${ico('camera')} From screenshot</button></div>`;
  if (k === 'together') return `<div class="glass card" style="padding:6px 12px">${days.map(d => `<div class="row" style="padding:6px 0"><b class="small" style="width:92px">${dl(d)}</b><span class="grow small">${esc(ourTimeText(ourTime(d))[0])}</span></div>`).join('')}</div><p class="dim tiny">Only from confirmed schedules — never guessed.</p>`;
  if (k === 'vote') return `<p class="small">Suggest meals for the week and vote on each other’s.</p><button type="button" class="btn ghost" data-act="openMeals" data-arg="${w}">Open meal suggestions</button>`;
  if (k === 'meals') return `<div class="glass card" style="padding:6px 12px">${days.map(d => `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="dayOpen" data-arg="${d}"><b class="small" style="width:92px">${dl(d)}</b><span class="grow small">${['breakfast', 'lunch', 'dinner'].map(s => { const m = mealsOn(d).filter(x => x.slot === s); return m.length ? esc(m.map(x => x.name).join(', ')) : `<span class="dim">${s[0].toUpperCase()}${s.slice(1)} —</span>`; }).join(' · ')}</span></button>`).join('')}</div><button type="button" class="btn ghost" data-act="openMeals" data-arg="${w}">Plan meals</button>`;
  if (k === 'groceries') { const left = D.gitem.filter(g => !g.done); return `<p class="small">${left.length} item${left.length === 1 ? '' : 's'} on the list.</p><div class="btns"><button type="button" class="btn ghost" data-act="gFromPlan">Add what this week’s meals need</button><button type="button" class="btn ghost" data-act="openGroceries">Open the list</button></div>`; }
  if (k === 'chores' || k === 'pets') { const l = openTasks(t => (k === 'pets' ? !!t.petId : !t.petId) && t.due && t.due <= isoAdd(w, 6)); return `<div class="glass card" style="padding:6px 12px">${l.map(taskRow).join('') || '<p class="dim small">Nothing due this week.</p>'}</div><button type="button" class="btn ghost" data-act="${k === 'pets' ? 'openPets' : 'openChores'}">${k === 'pets' ? 'Pets' : 'All chores'}</button>`; }
  if (k === 'events') { const l = days.flatMap(d => eventsOn(d)); return `<div class="glass card" style="padding:6px 12px">${l.map(e => `<div><span class="dim tiny">${dl(e.date)}</span>${eventRow(e)}</div>`).join('') || '<p class="dim small">Nothing on the calendar.</p>'}</div>`; }
  if (k === 'dates') { const free = days.filter(d => ourTime(d).kind === 'free' || ourTime(d).kind === 'allday'); const planned = dateEvents().filter(e => days.includes(e.date)); return `${planned.length ? `<div class="glass card" style="padding:6px 12px">${planned.map(e => `<div class="row" style="padding:6px 0"><span class="grow">${esc(e.title)}</span><span class="dim small">${dl(e.date)}</span></div>`).join('')}</div>` : '<p class="small">No date night planned yet.</p>'}${free.length ? `<p class="dim small">You’re both free on ${free.map(dl).join(', ')}.</p>` : ''}<button type="button" class="btn ghost" data-act="openDates">Plan time together</button>`; }
  if (k === 'reminders') { const trips = D.travel.filter(t => t.start <= isoAdd(w, 13) && t.end >= w), veh = D.vehicle.flatMap(v => vehDue(v).filter(x => x.st !== 'ok').map(x => ({ ...x, v }))); return `<div class="glass card" style="padding:6px 12px">${trips.map(t => `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="tripOpen" data-arg="${esc(t.id)}">${ico('plane')}<span class="grow">${esc(t.name)} · ${esc(tripWhen(t))}</span></button>`).join('')}${veh.map(x => `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="vehOpen" data-arg="${esc(x.v.id)}">${ico('car')}<span class="grow">${esc(vName(x.v))}: ${esc(x.name)} <span class="dim tiny">${esc(dueText(x))}</span></span></button>`).join('') || '<p class="dim small">Nothing coming up.</p>'}</div>`; }
  return '';
}
function weaveSheet() {
  const w = WK, plan = weekPlan(w) || { steps: {} }, done = WSTEPS.filter(([k, , , f]) => plan.steps[k] && plan.steps[k].fp === fp(f(w))).length;
  if (WSTEP) { const s = WSTEPS.find(x => x[0] === WSTEP), st = plan.steps[WSTEP], changed = st && st.fp !== fp(s[3](w)), i = WSTEPS.indexOf(s);
    return `<p class="dim tiny" style="margin:0">Step ${i + 1} of ${WSTEPS.length}</p><h2 style="margin-top:2px">${ico(s[2])} ${esc(s[1])}</h2>${changed ? `<p class="small" style="color:var(--warn)">Something changed since ${esc(nameOf(st.by))} checked this — take another look.</p>` : st ? `<p class="dim small">✓ Checked by ${esc(nameOf(st.by))}</p>` : ''}
    ${stepBody(WSTEP, w)}<button type="button" class="btn" style="margin-top:12px" data-act="weaveDone" data-arg="${WSTEP}">${st && !changed ? 'Next step →' : 'Looks good →'}</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="weaveStep" data-arg="">All steps</button>`; }
  return `<h2>${ico('calendar')} Weekly Weave</h2><p class="dim small" style="margin:-6px 0 8px">Week of ${esc(fmtDate(w, { month: 'long', day: 'numeric' }))}. Either of you can do any step, any time.</p>
  <div style="height:8px;background:var(--surface2);border-radius:8px;overflow:hidden;margin-bottom:12px"><i style="display:block;height:100%;width:${done / WSTEPS.length * 100}%;background:var(--accent)"></i></div>
  <div class="glass card list" style="padding:2px 12px">${WSTEPS.map(([k, n, i, f], j) => { const st = plan.steps[k], ok = st && st.fp === fp(f(w)); return `<button type="button" class="li" style="width:100%;text-align:left" data-act="weaveStep" data-arg="${k}"><span style="width:24px">${ok ? '✓' : st ? '⚠️' : j + 1}</span>${ico(i)}<span class="grow">${esc(n)}${st && !ok ? '<span class="tiny" style="display:block;color:var(--warn)">Changed — check again</span>' : ok ? `<span class="dim tiny" style="display:block">${esc(nameOf(st.by))}</span>` : ''}</span>${ico('chev')}</button>`; }).join('')}</div>
  <div class="btns"><button type="button" class="btn ghost" data-act="weaveWeek" data-arg="-7">← Earlier week</button><button type="button" class="btn ghost" data-act="weaveWeek" data-arg="7">Next week →</button></div>
  ${done<WSTEPS.length?`<button class="btn" data-act="weaveStep" data-arg="${WSTEPS.find(([k,,,f])=>plan.steps[k]?.fp!==fp(f(w)))[0]}">Resume · ${WSTEPS.length-done} left</button>`:'<p>Week reviewed together.</p>'}
  <button class="btn ghost" data-act="dwResolve">Review schedule conflicts</button>`;
}
ACT.openWeave = () => { WK = WK || weaveWeekStart(); WSTEP = ''; ensureRange(isoAdd(WK, 13)).then(() => live(() => openSheet(weaveSheet()))); };
ACT.weaveWeek = el => { WK = isoAdd(WK, Number(el.dataset.arg)); WSTEP = ''; ensureRange(WK).then(() => ensureRange(isoAdd(WK, 13))).then(() => live(() => openSheet(weaveSheet()))); };
ACT.weaveStep = el => { WSTEP = el.dataset.arg; live(() => openSheet(weaveSheet())); };
ACT.weaveDone = async el => {
  const k = el.dataset.arg, s = WSTEPS.find(x => x[0] === k), p = weekPlan(WK), steps = { ...(p ? p.steps : {}), [k]: { by: ME.id, at: Date.now(), fp: fp(s[3](WK)) } };
  const r = await save('weekplan', p ? { id: p.id, version: p.version, week: WK, steps } : { week: WK, steps }); if (!r) return;
  const next = WSTEPS.slice(WSTEPS.indexOf(s) + 1).find(([kk, , , f]) => !(r.steps[kk] && r.steps[kk].fp === fp(f(WK))));
  WSTEP = next ? next[0] : ''; if (!next) toast('The week is woven 🎉'); live(() => openSheet(weaveSheet()));
};

// ---------- Weekly recap (no scores, no comparisons; only confirmed time together) ----------
function recapSheet() {
  const t = todayIso(), from = isoAdd(t, -7), inWeek = d => d && d > from && d <= t, msIn = ms => ms > Date.parse(from + 'T12:00:00Z');
  const meals = D.meal.filter(m => inWeek(m.date) && m.done), chores = D.task.flatMap(x => (x.history || []).filter(h => msIn(h.at)).map(() => x)), routines = D.routine.reduce((n, r) => n + Object.entries(r.progress || {}).filter(([d, s]) => inWeek(d) && s.length >= r.steps.length && r.steps.length).length, 0);
  const dates = dateEvents().filter(e => inWeek(e.date)), together = D.event.filter(e => inWeek(e.date) && !e.busy && (e.category === 'date' || e.category === 'shared')), mems = D.memory.filter(m => inWeek(m.date)), bucket = D.bucket.filter(b => b.done && inWeek(b.doneAt));
  const next = D.event.filter(e => e.date > t && e.date <= isoAdd(t, 7) && !e.busy).sort((a, b) => a.date.localeCompare(b.date));
  const line = (em, n, label) => `<div class="row" style="padding:7px 0"><span style="font-size:20px;width:32px">${em}</span><span class="grow">${label}</span><b>${n}</b></div>`;
  return `<h2>Our week</h2><p class="dim small" style="margin:-6px 0 12px">${esc(fmtDate(isoAdd(from, 1), { month: 'short', day: 'numeric' }))} – ${esc(fmtDate(t, { month: 'short', day: 'numeric' }))}</p>
  <div class="glass card" style="padding:4px 14px">${line('🍽️', meals.length, 'Meals made')}${line('✅', chores.length, 'Chores and pet care done')}${line('✨', routines, 'Routines finished')}${line('🌙', dates.length, 'Date nights')}${line('💞', together.length, 'Plans together')}${line('📸', mems.length, 'New memories')}${line('🏔️', bucket.length, 'Bucket list adventures')}</div>
  ${mems.length ? `<div class="glass card"><h3>${ico('images')}Memories</h3>${mems.map(m => `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="memoryOpen" data-arg="${esc(m.id)}"><span class="grow">${esc(m.title)}</span></button>`).join('')}</div>` : ''}
  <div class="glass card"><h3>${ico('calendar')}Coming up next week</h3>${next.slice(0, 8).map(e => `<div class="row small" style="padding:4px 0"><span class="grow">${esc(e.title)}</span><span class="dim">${esc(fmtDate(e.date, { weekday: 'short' }))}</span></div>`).join('') || '<p class="dim small">Nothing yet.</p>'}</div>
  <p class="dim tiny">Time together counts only date nights and shared plans you put on the calendar. No scores, ever.</p><button type="button" class="btn" data-act="openWeave">Plan the coming week</button>`;
}
ACT.openRecap = () => live(() => openSheet(recapSheet()));

// ---------- Ask DayWeaver: answers from your own DayWeaver data (no outside AI) ----------
function answer(q) {
  const s = q.toLowerCase(), t = todayIso(), btn = (act, label, arg = '') => `<button type="button" class="btn ghost" style="margin-top:8px" data-act="${act}" data-arg="${esc(arg)}">${label}</button>`;
  const dayWhen = s.includes('tomorrow') ? isoAdd(t, 1) : t;
  if (/\b(off|free)\b/.test(s) && /week|both/.test(s)) {
    const w = s.includes('this week') ? isoAdd(t, -((new Date(t + 'T12:00:00Z').getUTCDay() + 6) % 7)) : isoAdd(t, 7 - ((new Date(t + 'T12:00:00Z').getUTCDay() + 6) % 7));
    const days = weekDays(w), both = days.filter(d => people().every(p => shiftsOn(d, p.id).length && shiftsOn(d, p.id).every(x => !['scheduled', 'completed'].includes(x.status))));
    const unk = days.filter(d => people().some(p => !shiftsOn(d, p.id).length));
    return `<p>${both.length ? `You’re both off on <b>${both.map(d => esc(fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' }))).join(', ')}</b>.` : 'No days where you’re both off are confirmed yet.'}</p>${unk.length ? `<p class="dim small">${unk.length} day${unk.length === 1 ? ' isn’t' : 's aren’t'} confirmed for one of you yet, so there could be more.</p>` : ''}${btn('openWeave', 'Open Weekly Weave')}`;
  }
  if (/dinner|lunch|breakfast|eat/.test(s) && !/make|ingredient|have/.test(s)) { const slot = /breakfast/.test(s) ? 'breakfast' : /lunch/.test(s) ? 'lunch' : 'dinner', m = mealsOn(dayWhen).filter(x => x.slot === slot); return m.length ? `<p>${slot[0].toUpperCase() + slot.slice(1)} ${dayWhen === t ? 'tonight' : 'tomorrow'}: <b>${m.map(x => esc(x.name)).join(', ')}</b>${m[0].cook ? ` — ${esc(nameOf(m[0].cook))} is cooking` : ''}.</p>` : `<p>Nothing planned for ${slot} yet.</p>${btn('openRandom', 'Pick something')}${btn('mealSlot', 'Plan it', `${dayWhen}|${slot}`)}`; }
  if (/make|cook|ingredient|have/.test(s)) {
    const have = D.inv.filter(i => i.qty > 0).map(i => i.name.toLowerCase()), hasIng = g => have.some(h => h.includes(g.name.toLowerCase()) || g.name.toLowerCase().includes(h));
    const ranked = D.recipe.map(r => { const ing = r.ingredients || [], got = ing.filter(hasIng).length; return { r, got, n: ing.length, miss: ing.filter(g => !hasIng(g)) }; }).filter(x => x.n && x.got).sort((a, b) => (b.got / b.n) - (a.got / a.n)).slice(0, 5);
    return ranked.length ? `<p>From what’s in the pantry:</p>${ranked.map(x => `<button type="button" class="glass card" style="width:100%;text-align:left;padding:10px 12px" data-act="recipeOpen" data-arg="${esc(x.r.id)}"><b>${esc(x.r.name)}</b><span class="dim tiny" style="display:block">You have ${x.got} of ${x.n}${x.miss.length ? ` · need ${esc(x.miss.slice(0, 4).map(g => g.name).join(', '))}` : ' — everything!'}</span></button>`).join('')}` : `<p>${D.recipe.length ? 'None of your recipes match what’s in the pantry yet.' : 'Add some recipes first, then I can match them to your pantry.'}</p>${btn('openInv', 'Open the pantry')}`;
  }
  if (/grocer|shopping|buy|need to get/.test(s)) { const l = D.gitem.filter(g => !g.done); return `<p>${l.length ? `${l.length} thing${l.length === 1 ? '' : 's'} on the list: ${esc(l.slice(0, 10).map(g => g.name).join(', '))}${l.length > 10 ? '…' : ''}` : 'The grocery list is empty.'}</p>${btn('openShop', '🛒 Shopping mode')}${btn('gFromPlan', 'Add what planned meals need')}`; }
  if (/chore|clean|task|to do|todo/.test(s)) { const l = openTasks(x => !x.petId && x.due && x.due <= isoAdd(t, 7)); return `<p>${l.length ? `${l.length} due in the next week:` : 'No chores due this week. 🎉'}</p>${l.length ? `<div class="glass card" style="padding:4px 12px">${l.slice(0, 8).map(taskRow).join('')}</div>` : ''}${btn('openChores', 'All chores')}`; }
  if (/pet|feed|litter|vet|cat|dog/.test(s)) { const l = openTasks(x => x.petId && x.due && x.due <= t); return `<p>${l.length ? `${l.length} pet-care task${l.length === 1 ? '' : 's'} due:` : 'All caught up on pet care.'}</p>${l.length ? `<div class="glass card" style="padding:4px 12px">${l.map(taskRow).join('')}</div>` : ''}${btn('openPets', 'Pets')}`; }
  if (/car|vehicle|oil|maintenance|inspection|registration/.test(s)) { const l = D.vehicle.flatMap(v => vehDue(v).filter(x => x.st !== 'ok').map(x => ({ ...x, v }))); return `<p>${l.length ? 'Coming up:' : D.vehicle.length ? 'Nothing due soon on your vehicles.' : 'Add your vehicles in the Garage first.'}</p>${l.map(x => `<p class="small">${ico('car')} ${esc(vName(x.v))}: <b>${esc(x.name)}</b> — ${esc(dueText(x))}</p>`).join('')}${btn('openGarage', 'Garage')}`; }
  if (/trip|vacation|travel|pack|con\b/.test(s)) { const tr = D.travel.filter(x => x.end >= t).sort((a, b) => a.start.localeCompare(b.start))[0]; if (!tr) return `<p>No trips planned.</p>${btn('tripNew', 'Plan a trip')}`; const mine = (tr.packing || []).filter(p => !p.done && (p.who === ME.id || p.who === 'both')), prep = (tr.prep || []).filter(p => !p.done); return `<p><b>${esc(tr.name)}</b> ${daysTo(tr.start) > 0 ? `is in ${daysTo(tr.start)} day${daysTo(tr.start) === 1 ? '' : 's'}` : 'is happening now'}.</p><p class="small">${mine.length ? `You still need to pack: ${esc(mine.slice(0, 8).map(p => p.t).join(', '))}` : (tr.packing || []).length ? 'Your packing is done ✓' : 'No packing list yet.'}</p>${prep.length ? `<p class="small">Before you go: ${esc(prep.map(p => p.t).join(', '))}</p>` : ''}${btn('tripOpen', 'Open the trip', tr.id)}`; }
  if (/what (should|can|could) we do|something to do|activity|activities|boardwalk|market/.test(s) && activities().length) { const f = PARTNER ? freeEvenings() : [], pick = activities().sort(() => Math.random() - 0.5).slice(0, 3); return `<p>${f.length ? `You’re both free ${esc(whenLabel(f[0].iso).toLowerCase())}. ` : ''}A few of your favorites:</p>${pick.map(a => `<button type="button" class="glass card" style="width:100%;text-align:left;padding:10px 12px" data-act="planNew" data-arg='${esc(JSON.stringify({ ideaId: a.id, date: f[0] ? f[0].iso : t }))}'><b>${activityEmoji(a)} ${esc(a.title)}</b><span class="dim tiny" style="display:block">Add as a loose plan${f[0] ? ` for ${esc(whenLabel(f[0].iso).toLowerCase())}` : ''}</span></button>`).join('')}`; }
  if (/date|romantic|go out|together/.test(s)) { const f = PARTNER ? freeEvenings() : [], pool = D.dateidea.filter(i => !i.visited || i.category !== 'restaurant'), idea = pool[Math.floor(Math.random() * pool.length)]; return `<p>${f.length ? `You’re both free <b>${esc(whenLabel(f[0].iso).toLowerCase())}</b>${f[0].all ? '' : ` from ${esc(tfmt(f[0].a))}`}.` : 'I don’t see a confirmed free evening for both of you in the next two weeks.'}${idea ? ` How about <b>${esc(idea.title)}</b>?` : ''}</p>${idea ? btn('ideaOpen', 'See the idea', idea.id) : btn('ideaNew', 'Add date ideas')}${f.length ? btn('dateNew', 'Plan it', `${f[0].iso}|${f[0].a}|${f[0].b}`) : ''}`; }
  if (/today|tomorrow|happening|schedule|plan/.test(s)) {
    const d = dayWhen, ev = eventsOn(d), m = mealsOn(d), tasks = openTasks(x => x.due === d);
    return `<p><b>${esc(d === t ? 'Today' : 'Tomorrow')}, ${esc(fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' }))}</b></p>${people().map(p => `<p class="small" style="margin:4px 0">${esc(p.name)}: ${shiftsOn(d, p.id).length ? esc(shiftsOn(d, p.id).map(shiftText).join(', ')) : 'schedule not confirmed'}</p>`).join('')}<p class="small" style="margin:4px 0">Together: ${esc(ourTimeText(ourTime(d))[0])}</p>${ev.length ? `<p class="small" style="margin:4px 0">On the calendar: ${esc(ev.map(e => e.busy ? `${nameOf(e.owner)} busy` : e.title).join(', '))}</p>` : ''}<p class="small" style="margin:4px 0">Meals: ${m.length ? esc(m.map(x => `${x.slot} ${x.name}`).join(', ')) : 'none planned'}</p>${tasks.length ? `<p class="small" style="margin:4px 0">Chores: ${esc(tasks.map(x => x.title).join(', '))}</p>` : ''}${btn('dayOpen', 'Open the day', d)}`;
  }
  return null;
}
// Search and Ask DayWeaver are one box: items match as you type, and questions are answered right there.
ACT.openAssist = () => ACT.openSearch();
ACT.askGo = (el,e) => { e.preventDefault(); DayGuide.ask($('#askQ').value); };
ACT.askChip = el => DayGuide.ask(el.dataset.arg);

// ---------- Phase 6: works offline ----------
// The last copy of what you can see is kept on this phone (per person, removed when you sign out), so DayWeaver opens
// without a connection. Changes made offline wait in a queue and are sent in order when you're back online; each
// carries an id so it's never applied twice. A change that clashes with one your partner made is never dropped or
// forced through: you choose. Nothing in the queue is ever thrown away without you saying so.
const QUEUEABLE = new Set(['pet-fed','save', 'remove', 'tick', 'task-done', 'task-undo', 'subtask', 'routine-step', 'inv-adjust', 'bulk-shifts', 'bulk-groceries', 'vote', 'fav', 'note-pin', 'idea-rate']);
const LABELS = { 'eat-swipe':'Private vote', 'pet-fed':'Pet feeding', save: 'Change', remove: 'Delete', tick: 'Grocery check-off', 'task-done': 'Chore done', 'task-undo': 'Chore undo', subtask: 'Checklist tick', 'routine-step': 'Routine step', 'inv-adjust': 'Pantry count', 'bulk-shifts': 'Work shifts', 'bulk-groceries': 'Groceries', vote: 'Vote', fav: 'Favorite', 'note-pin': 'Pin', 'idea-rate': 'Rating' };
let OUT = [], ISSUES = [], OFFLINE = false, SYNCING = false;
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
const newOp = () => 'op-' + newId();
async function storeOut(strict=false) { if (!ME) return; try { await idbS('outbox', 'readwrite', st => st.put({ out: OUT, issues: ISSUES }, ME.id)); } catch {if(strict)throw Error("Could not store this change offline. Free device storage and try again.")} drawSync(); }
async function loadOut() { OUT=[];ISSUES=[];try { const v = await idbS('outbox', 'readonly', st => st.get(ME.id)); OUT = (v && v.out) || []; ISSUES = (v && v.issues) || []; } catch {} drawSync(); }
async function enqueue(path, body,background=false) { OUT.push({ path, body, at: Date.now(), label: LABELS[path] || 'Change', what: body.kind ? (body.item && (body.item.title || body.item.name)) || body.kind : '' }); if(!background||!navigator.onLine)OFFLINE = true; try{await storeOut(true);if(['tick','subtask','fav','note-pin'].includes(path)){DWPlus.overlay();saveSnap()}}catch(e){OUT=OUT.filter(x=>x.body!==body);throw e} }
// what this phone last saw, for opening offline
let SNAP_T = 0;
let lastSnapshot=0,snapshotError=false;
async function snapshot(){
  clearTimeout(SNAP_T);
  const account=ME;
  if(!account||account.prefs.studio?.idle||Refine.locked())return;
  const at=Date.now();
  try{
    await idbS('data','readwrite',st=>{
      if(account!==ME||ME.prefs.studio?.idle||Refine.locked())return;
      st.put({at,D,ME,PARTNER,HH,range:RANGE},ME.id);st.put(ME.id,'last');
    });
    if(account===ME){lastSnapshot=at;snapshotError=false}
  }catch{snapshotError=true}
}
function saveSnap(){clearTimeout(SNAP_T);SNAP_T=setTimeout(snapshot,180)}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&ME&&!document.body.classList.contains('gated'))snapshot()});
async function loadSnap() { try { const last = await idbS('data', 'readonly', st => st.get('last')); const s=last ? await idbS('data', 'readonly', st => st.get(last)) : null; return s?.ME?.prefs?.studio?.idle?null:s; } catch { return null; } }
async function dropLocal() { clearTimeout(SNAP_T);lastSnapshot=0;LiveChanges.stop();try { const id = ME && ME.id; await idbS('data', 'readwrite', st => { if (id) st.delete(id); st.delete('last'); }); if (id) await idbS('outbox', 'readwrite', st => st.delete(id)); } catch {} OUT = []; ISSUES = []; }
// Last sync, shown in Settings → This phone, and as a small notice when an online phone hasn't synced for 5 minutes.
const SYNC_OPENED = Date.now(), SYNC_STALE = 5 * 60000;
let syncSeen = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden) syncSeen = Date.now(); });
const syncWhen = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : 'at ' + new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
function syncStale() { return !!ME && !OFFLINE && navigator.onLine !== false && !document.hidden && Date.now() - syncSeen > 60000 && Date.now() - (LiveChanges.last || SYNC_OPENED) > SYNC_STALE; }
function syncAgo() {
  const last = LiveChanges.last, n = OUT.length, wait = n ? ` · ${n} waiting` : '';
  if (OFFLINE || navigator.onLine === false) return 'Offline' + wait + (last ? ' · last synced ' + syncWhen(last) : '');
  return (last ? 'Last synced ' + syncWhen(last) : 'Checking for changes…') + wait;
}
window.dwSyncShown = () => { const el = $('#setSync'); if (el) el.textContent = syncAgo(); if (!$('#syncPill')?.hidden || syncStale()) drawSync(); };
setInterval(() => { if (ME && !document.hidden) window.dwSyncShown(); }, 30000);
ACT.syncCheck = () => { if (typeof pollSync === 'function') pollSync(); toast('Checking for changes…'); setTimeout(() => { const el = $('#live87'); if (el) el.textContent = LiveChanges.status(); window.dwSyncShown(); }, 2500); };
function drawSync() { window.V5?.connection();
  let el = $('#syncPill'); if (!el) { el = document.createElement('button'); el.id = 'syncPill'; el.type = 'button'; el.className = 'syncpill'; el.dataset.act = 'openSync'; document.body.appendChild(el); }
  const n = OUT.length, bad = ISSUES.length;
  const line=$('#brief97');
  if(line&&ME){const next=Companion.home();if(next!==line.outerHTML)line.outerHTML=next}
  const stale = !n && !bad && !SYNCING && syncStale();
  const quick=!bad&&!OFFLINE&&navigator.onLine&&OUT.every(x=>x.path==='eat-swipe')&&!!$('[data-ballot-root]')&&n<=2;
  el.hidden = quick&&!stale || !(OFFLINE || n || bad || SYNCING || stale);
  el.textContent = bad ? `⚠️ ${bad} change${bad === 1 ? '' : 's'} need${bad === 1 ? 's' : ''} you` : SYNCING ? `Syncing ${n}…` : OFFLINE ? `Offline${n ? ` · ${n} waiting` : ''}` : stale ? `Last synced ${syncWhen(LiveChanges.last || SYNC_OPENED)}` : `${n} waiting to sync`;
  el.classList.toggle('bad', !!bad);
}
async function flushOut() {
  if (SYNCING || !OUT.length || !ME) return; const account=ME; SYNCING = true; drawSync(); let changed = new Set(), stop = false;
  while (OUT.length && !stop && account===ME) {
    const x = OUT[0];
    const record=x.body.item?.id||x.body.id;
    if(record&&ISSUES.some(i=>(i.body.item?.id||i.body.id)===record)){
      OUT.shift();ISSUES.push({...x,error:'Resolve the earlier edit to this item first, then retry.'});await storeOut();continue;
    }
    try {
      const r = await fetch('/api/dw/' + x.path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json','X-DayWeaver-Account':account.id },signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(15000):undefined, body: JSON.stringify(x.body) });
      const j = await r.json().catch(() => ({}));
      if(account!==ME||OUT[0]!==x){SYNCING=false;drawSync();return}
      if (r.status === 401||j.wrongAccount) { stop = true; break; }
      if ((r.ok&&j&&!j.error&&Object.keys(j).length) || (x.path==="pet-fed"&&r.status===409&&j.already)) { OUT.shift();
        if(x.path==='eat-swipe'&&j.round&&D.eatround.some(v=>v.id===j.round.id)){
          acceptDining(j.round);
          if(j.match)Four.celebrate('heart');
        }
        changed.add(j.replay?'replay':x.body.kind || x.path); }
      else if (r.ok||r.status >= 500||r.status===429) { stop = true; }
      else { OUT.shift();changed.add(x.path); ISSUES.push({ ...x, error: j.error || 'That change couldn’t be saved.', conflict: !!j.conflict, current: j.current || null }); }
    } catch { stop = true; OFFLINE = true; }
    await storeOut();
  }
  if (!stop) OFFLINE = false;
  if(stop&&account===ME&&navigator.onLine&&OUT.length){
    clearTimeout(flushOut.retry);
    flushOut.retry=setTimeout(()=>{if(account===ME&&!document.hidden)flushOut()},12000);
  }
  SYNCING = false; drawSync();
  if(changed.size===1&&changed.has('eat-swipe')&&account===ME&&!ISSUES.some(x=>x.path==='eat-swipe')){
    if(!stop&&account===ME)patchPartnerView()
    return;
  }
  if (changed.size && account===ME) { try { await loadData(); if(account===ME){await snapshot();patchPartnerView();if(SHEET_LIVE)SHEET_LIVE()} } catch {} if (!OUT.length) toast(ISSUES.length ? 'Synced — one or more changes need you' : 'All changes synced'); }
}
window.addEventListener('online', () => { OFFLINE = false; drawSync(); flushOut(); });
window.addEventListener('offline', () => { OFFLINE = true; drawSync(); });
function syncSheet() {
  const when = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `<h2>Sync &amp; offline</h2><p class="small" id="live87" role="status">${esc(LiveChanges.status())}</p>
  <p class="dim small">${ME.prefs.studio?.idle?'Auto-lock keeps snapshots off this device.':snapshotError?'Could not update the offline copy. Check device storage.':lastSnapshot?'Last saved on this device · '+esc(when(lastSnapshot)):'Preparing an offline copy…'}</p>
  ${RANGE?`<p class="dim tiny">Work, meals and calendar from ${esc(RANGE.from)} through ${esc(RANGE.to)}. Manual plans and pet care are included. Uploads need a connection.</p>`:''}<p class="small">${OFFLINE ? 'You’re offline. DayWeaver shows what this phone last saw, and saves your changes here until you’re back online.' : 'You’re online.'}</p>
  ${ISSUES.length ? `<h3 style="font-size:16px;margin:14px 2px 6px">Needs you</h3>${ISSUES.map((x, i) => `<div class="glass card"><b>${esc(x.label)}${x.what ? `: ${esc(x.what)}` : ''}</b><p class="small" style="margin:4px 0">${esc(x.error)}</p><p class="dim tiny" style="margin:0 0 8px">Made ${esc(when(x.at))}</p>
    ${x.conflict&&x.current&&x.body.item?Edition.compare(x.body.item,x.current):''}
    ${x.conflict && x.path === 'save' && x.current ? `<div class="btns"><button type="button" class="btn ghost" data-act="issueTheirs" data-arg="${i}">Keep ${esc(PARTNER ? PARTNER.name + '’s' : 'the newer')} version</button><button type="button" class="btn" data-act="issueMine" data-arg="${i}">Use mine instead</button></div>` : `<div class="btns"><button type="button" class="btn ghost" data-act="issueRetry" data-arg="${i}">Try again</button><button type="button" class="btn bad" data-act="issueDrop" data-arg="${i}">Discard it</button></div>`}</div>`).join('')}` : ''}
  <h3 style="font-size:16px;margin:14px 2px 6px">Waiting to sync</h3><div class="glass card list" style="padding:2px 12px">${OUT.map(x => `<div class="li small"><span class="grow">${esc(x.label)}${x.what ? `: ${esc(x.what)}` : ''}</span><span class="dim tiny">${esc(when(x.at))}</span></div>`).join('') || '<div class="li dim small">Nothing — everything is saved.</div>'}</div>
  ${!ME.prefs.studio?.idle?'<button class="btn ghost" data-act="refreshOffline">Refresh offline copy</button>':''}
  ${OUT.length && navigator.onLine ? '<button type="button" class="btn" data-act="syncNow">Sync now</button>' : ''}${!OFFLINE && navigator.onLine !== false ? '<button type="button" class="btn ghost" data-act="syncCheck">Check for changes now</button>' : ''}`;
}
ACT.refreshOffline=async el=>{
 const owner=ME;el.disabled=true;
 try{
   if(!navigator.onLine)throw Error('Connect first to refresh your copy.');
   if(OUT.length)await flushOut();
   if(owner!==ME)return;
   if(!await loadData()||OFFLINE)throw Error('Could not refresh. Try again when connected.');
   if(owner!==ME)return;
   await snapshot();
   if(owner===ME){patchPartnerView();if(el.isConnected)openSheet(syncSheet());toast(snapshotError?'Could not save offline copy':'Offline copy updated')}
 }catch(x){toast(x.message)}finally{el.disabled=false}
};
ACT.openSync = () => { SHEET_LIVE = null; openSheet(syncSheet()); };
ACT.syncNow = async () => { await flushOut(); openSheet(syncSheet()); };
ACT.issueTheirs = async el => { ISSUES.splice(Number(el.dataset.arg), 1); await storeOut(); try { await loadData(); refresh(); } catch {} toast('Kept the newer version'); openSheet(syncSheet()); };
ACT.issueMine = async el => { const i = Number(el.dataset.arg), x = ISSUES[i]; const cur = x.current; if (!cur) return ACT.issueRetry(el); OUT.push({ ...x, body: { ...x.body, op: newOp(), item: { ...x.body.item, version: cur.version } }, at: Date.now() }); ISSUES.splice(i, 1); await storeOut(); await flushOut(); openSheet(syncSheet()); };
ACT.issueRetry = async el => { const i = Number(el.dataset.arg), x = ISSUES[i]; OUT.push({ ...x, body: { ...x.body, op: newOp() } }); ISSUES.splice(i, 1); await storeOut(); await flushOut(); openSheet(syncSheet()); };
ACT.issueDrop = async el => { if (!confirm('Discard this change for good?')) return; ISSUES.splice(Number(el.dataset.arg), 1); await storeOut(); openSheet(syncSheet()); };

// ---------- export ----------
function csv(rows) { return rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n'); }
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
function exportSheet() {
  return `<h2>${ico('download')} Export</h2>${Refine.backupLink()}<p class="small">Download a copy of what you can see in DayWeaver. ${PARTNER ? esc(PARTNER.name) + '’s' : 'Your partner’s'} private things and Surprise Mode are never included.</p>
  <div class="list glass card" style="padding:2px 12px"><a class="li" href="/api/dw/export" download>${ico('download')}<span class="grow">Everything (JSON)<span class="dim tiny" style="display:block">All your records in one file</span></span></a>
  <button type="button" class="li" style="width:100%;text-align:left" data-act="exportCsv" data-arg="shift">${ico('briefcase')}<span class="grow">Work shifts (CSV)<span class="dim tiny" style="display:block">Opens in Excel or Google Sheets</span></span></button>
  <button type="button" class="li" style="width:100%;text-align:left" data-act="exportCsv" data-arg="restaurants">${ico('utensils')}<span class="grow">Restaurants (CSV)</span></button>
  <button type="button" class="li" style="width:100%;text-align:left" data-act="exportCsv" data-arg="recipes">${ico('note')}<span class="grow">Recipes (CSV)</span></button>
  <button type="button" class="li" style="width:100%;text-align:left" data-act="openCalSub">${ico('calendar')}<span class="grow">Calendar (subscription link)</span></button>
  <button type="button" class="li" style="width:100%;text-align:left" data-act="openAlbums">${ico('images')}<span class="grow">Photos<span class="dim tiny" style="display:block">Open a photo and tap Download</span></span></button></div>`;
}
ACT.openExport = () => { SHEET_LIVE = null; openSheet(exportSheet()); };
ACT.exportCsv = async el => {
  const k = el.dataset.arg, d = new Date().toISOString().slice(0, 10);
  if (k === 'shift') { try { const r = await api('data?kinds=shift&from=2000-01-01&to=2099-12-31'); download(`dayweave-shifts-${d}.csv`, csv([['Date', 'Person', 'Status', 'Start', 'End', 'Overnight', 'Workplace', 'Notes'], ...r.shift.sort((a, b) => a.date.localeCompare(b.date)).map(s => [s.date, nameOf(s.owner), s.status, s.start, s.end, s.overnight ? 'yes' : '', s.workplace, s.notes])]), 'text/csv'); } catch (x) { toast(x.message); } }
  if (k === 'restaurants') download(`dayweave-restaurants-${d}.csv`, csv([['Name', 'Been there', 'Went on', ...people().map(p => `${p.name}: go back?`), 'Where', 'Notes'], ...restaurants().map(i => [i.title, i.visited ? 'yes' : 'no', i.visitedOn, ...people().map(p => (i.ratings || {})[p.id] || ''), i.location, i.notes])]), 'text/csv');
  if (k === 'recipes') download(`dayweave-recipes-${d}.csv`, csv([['Name', 'Servings', 'Ingredients', 'Steps', 'Source'], ...D.recipe.map(r => [r.name, r.servings, (r.ingredients || []).map(ingText).join('; '), (r.steps || []).join(' / '), r.sourceUrl])]), 'text/csv');
};

