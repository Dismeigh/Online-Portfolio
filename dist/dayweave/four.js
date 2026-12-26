'use strict';
// Household wall time, never the phone's local calendar or location.
const Four=(()=>{
 const lists={favorite:'Favorites',try:'Want to try',special:'Special occasions',avoid:'Never again'};
 const shapes={
  parks:'M12 2 5 11h3l-5 7h18l-5-7h3zM12 18v4',
  beaches:'M2 13a10 10 0 0 1 19-5L2 13zm10-2 3 10M3 21h18M10 3l-1-2',
  museums:'M2 9l10-6 10 6H2zm3 3v6m5-6v6m4-6v6m5-6v6M2 21h20',
  markets:'M3 8h18l-1 13H4zM8 10V6a4 4 0 1 1 8 0v4',
  bowling:'M2 15a7 7 0 1 0 14 0 7 7 0 1 0-14 0m5-3h.1m3 1h.1M8 16h.1M17 20h4q2-5-2-11l1-5q-2-4-4 0l1 5',
  arcades:'M3 9q1-4 6-2h6q5-2 6 2l1 9q-1 4-6-2H8q-5 6-6 2zM5 11h5M7.5 9v5M16 12h.2m2-2h.2',
  minigolf:'M7 19V2l11 4-11 4M4 17a6 2 0 1 0 6 0M16 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  movies:'M3 9h18v12H3zM3 9 2 5l18-3 1 4zM7 5l3 3m3-4 3 3M8 13h8',
  themeparks:'M4 10a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 2v8L6 22m6-12 6 12M4 10h16M6 5l12 10M18 5 6 15',
  escape:'M5 10h14v11H5zM8 10V6a4 4 0 0 1 8 0v4m-4 4v3',
  climbing:'M2 20 10 4l5 10 3-5 5 11zM7 10l3 2 2-2',
  theater:'M3 4q9 4 18 0v7q0 7-9 11-9-4-9-11zM7 10h2m6 0h2M8 14q4 5 8 0',
  views:'M2 16h20M5 16a7 7 0 0 1 14 0M12 3v2M3 7l2 2m16-2-2 2M5 20h14',
  moon:'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11zM17 3v6m-3-3h6',
  camera:'M3 7h4l2-3h6l2 3h4v13H3zM8 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  pin:'M9 3h10l-3 4-1 5 3 3H6l3-3 1-5-3-4zM12 15v7',
  dice:'M4 3h16v18H4zM8 8h.5m7 0h.5M12 12h.5M8 16h.5m7 0h.5',
  fast:'M3 11c0-9 18-9 18 0zM3 14h5l3 2 3-2h7M4 17q0 4 4 4h8q4 0 4-4M9 8h.1m5-1h.1',
  sit:'M3 3v5q0 4 4 4t4-4V3M7 3v18M20 3q-6 3-5 11h5m0-11v18',
  sweet:'M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 10h2a3 3 0 1 1-2 5M7 6q-2-2 0-4m5 4q-2-2 0-4',
  bar:'M4 4h16l-8 10zM12 14v7m-5 0h10M8 8h8m-3 0 5-6',
  road:'M3 17v-5l3-7h12l3 7v5zM4 11h16M6 17v3m12-3v3M7 14h1m8 0h1',
  book:'M5 4q7-3 14 0v17l-7-5-7 5zM9 8h6',
  free:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m5 0 3 3 5-6',
  busy:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m5 0h8'
 };
 function icon(k){
   const path=shapes[k];
   if(k==='sleep')return icon('moon');
   if(!path)return ico(({sleep:'moon',work:'briefcase',driving:'timer',out:'map',custom:'heart'})[k]||k);
   return `<svg class="four-icon" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.75" aria-hidden="true"><path d="${path}"/></svg>`;
 }
 const duration=n=>[Math.floor(n/60)?Math.floor(n/60)+'h':'',n%60?n%60+'m':''].filter(Boolean).join(' ');
 function nextWindow(day,minute,windows){
   for(let i=0;i<8;i++){
     const date=isoAdd(day,i),o=windows(date);
     for(const [a,b] of o.kind==='allday'?[[420,1380]]:o.windows||[]){
       const wait=i*1440+a-minute,left=i*1440+b-minute;
       if(left>0)return {date,a,b,wait,left};
     }
   }
 }
 function status(p,rows,m){
   const state=activeStatus(p.id),late=activeLate(p.id);
   if(state)return state.state==='custom'?state.text:STATES[state.state]?.[1]||'Busy';
   if(late)return 'Running late · '+late.arrive;
   const r=rows.find(x=>!x.free&&x.busy&&x.who.includes(p.id)&&x.a<=m&&x.b>m);
   if(r)return (r.icon==='moon'?'Sleep window':r.icon==='briefcase'?'At work':'Busy')+' until '+tfmt(r.until);
   return confirmed(todayIso(),p.id)?'Free on calendar':'Schedule unconfirmed';
 }
 function today(day){
   const m=restNow()%1440,current=day===todayIso(),rows=Daily.entries(day).filter(x=>!x.free);
   const w=current&&PARTNER&&nextWindow(day,m,ourTime);
   const title=!current?whenLabel(day):!PARTNER?'Today':!w?'No confirmed time together yet':w.wait<=0?'Free on both calendars · '+duration(w.left):'Free together in '+duration(w.wait);
   const hint=w?((w.date===day?'Today':whenLabel(w.date))+' · '+tfmt(w.a)+' – '+tfmt(w.b)):'Daily timeline';
   const pair=current?people().map(p=>`<button type="button" data-act="${p.me?'statusOpen':'checkHub'}">${window.V5?.badge(p.me?ME.prefs.portrait:PARTNER?.portrait)||`<span class="dot" style="background:${esc(p.color)}"></span>`}${esc(p.name)}<small>${esc(status(p,rows,m))}</small></button>`).join(''):'';
   const items=rows.map(x=>`<button type="button" class="four-event ${current&&x.a<=m&&x.b>m?'current':''}" ${x.act?'data-act="'+esc(x.act)+'" data-arg="'+esc(x.arg)+'"':'disabled'}><time>${x.allDay?'All day':tfmt(x.display??x.a)}</time>${ico(x.icon)}<span>${esc(x.title)}${x.clash?'<small>Overlaps another plan</small>':''}</span></button>`).join('');
   return `<section id="fourToday" class="glass card" data-day="${day}"><details><summary><span>${ico('timer')}<strong>${esc(title)}</strong></span><small>${esc(hint)}${w?' · Timeline':''}</small></summary>${items||'<p class="small dim">No timed plans yet.</p>'}<button class="chip" data-act="tlDate" data-arg="${day}">Open full day</button></details>${pair?'<div class="four-pair">'+pair+'</div>':''}</section>`;
 }
 function light(k,forecast){
   const root=document.documentElement;
   if((DWLook.draft||ME?.prefs)?.appearance?.dynamic===false){root.style.removeProperty('--four-light');return}
   const tone=['#ffbb83','#a6efff','#ff997c','#a196ff'][k];
   root.style.setProperty('--four-light','color-mix(in srgb,var(--dw-primary) '+(forecast?72:48)+'%, '+tone+')');
 }
 function progress(r){
   const nPending=pending(r).length;
   const note=nPending&&(!navigator.onLine||OFFLINE||nPending>2)?'<p class="small" role="status">'+nPending+' saved on this phone · waiting to sync</p>':'';
   if(!PARTNER||r.ballot.anonymous||r.match||r.ballot.finals.length)return note;
   const n=r.others?.[PARTNER.id]||0;
   return note+`<div class="four-progress"><span>${esc(PARTNER.name)}</span><progress max="${r.deck.length}" value="${n}" aria-label="Partner voting progress"></progress><b>${n} / ${r.deck.length}</b></div>`;
 }
 const key=p=>JSON.stringify([p.name,p.lat,p.lon]);
 function withPhotos(deck){
   const photos=new Map([...(ME.prefs.dining||[]).slice().reverse(),...saved()].filter(x=>x.photo&&havePhoto(x.photo)).map(x=>[key(x),x.photo]));
   return photos.size?deck.map(p=>photos.has(key(p))?{...p,album:photoSrc(photos.get(key(p)),false)}:p):deck;
 }
 const saved=()=>ME.prefs.restaurantLists||[];
 function collect(r){
   if(r.mode!=='eat'||r.ballot.finals.length&&!r.match)return '';
   const p=r.deck.find(x=>r.match?x.id===r.match:!mine(r)[x.id]);
   if(!p||p.lat==null)return '';
   const list=saved().find(x=>key(x)===key(p))?.list;
   return `<button class="chip" data-act="fourFile" data-arg="${esc(p.id)}">${icon('book')}${lists[list]||'Save to collection'}</button>`;
 }
 ACT.fourFile=el=>{
   const r=eatRound('eat'),p=r?.deck.find(x=>x.id===el.dataset.arg);if(!p)return;
   SHEET_LIVE=null;
   openSheet(`<h2>${esc(p.name)}</h2><p class="dim small">Private collections · Never again excludes this location when you start a search.</p>${Object.entries(lists).map(([id,n])=>`<button class="btn ghost" style="margin-bottom:8px" data-act="fourKeep" data-arg="${esc(r.id+'|'+p.id+'|'+id)}">${n}</button>`).join('')}<button class="chip" data-act="fourReturn">Back to voting</button>`);
 };
 ACT.fourReturn=()=>{setMode('eat');showEat()};
 ACT.fourLists=()=>{
   SHEET_LIVE=null;
   openSheet('<h2>My restaurants</h2>'+Object.entries(lists).map(([id,n])=>`<h3>${n}</h3>${saved().map((p,i)=>p.list===id?`<div class="glass card">${p.photo?thumb(p.photo,56):""}<b>${esc(p.name)}</b><p class="dim small">${esc(p.addr||p.cuisine)}</p><a class="chip" href="${esc(placeUrl(p))}" target="_blank" rel="noopener">Map</a> <button class="chip" data-act="fourPhoto" data-arg="${i}">Photo</button> <button class="chip" data-act="fourForget"  data-arg="${i}">Remove</button></div>`:'').join('')||'<p class="dim small">No places saved yet.</p>'}`).join(''));
 };
 ACT.fourPhoto=el=>{
   const i=+el.dataset.arg,p=saved()[i];if(!p)return;
   openSheet(`<h2>${esc(p.name)}</h2><p class="small">Choose a photo from your DayWeaver album. Only your cards will show it.</p><div class="four-album">${D.photo.map(ph=>`<button aria-label="Select photo" data-act="fourAttach" data-arg="${i}|${esc(ph.id)}"><img loading="lazy" alt="" src="${esc(photoSrc(ph.id,true))}"></button>`).join('')}</div>${D.photo.length?'':'<p>Add your first picture to Photos, then come back here.</p>'}${p.photo?`<button class="chip" data-act="fourAttach" data-arg="${i}|">Unlink photo</button>`:''}<button class="chip" data-act="fourLists">Back to collections</button>`);
 };
 ACT.fourAttach=el=>{const [i,photo]=el.dataset.arg.split('|'),p=saved()[+i];if(p)return file(el,{attach:key(p),photo})};
 async function file(el,change){
   const owner=ME;el.disabled=true;
   try{
     const res=await api('profile',{restaurantList:change});
     if(owner!==ME)return;
     ME.prefs.restaurantLists=res.prefs.restaurantLists;saveSnap();
     if(el.isConnected){if(change.remove||change.attach)ACT.fourLists();else ACT.fourReturn()}
   }catch(x){el.disabled=false;toast(x.message)}
 }
 ACT.fourKeep=el=>{const [id,place,list]=el.dataset.arg.split('|');return file(el,{id,place,list})};
 ACT.fourForget=el=>{const p=saved()[+el.dataset.arg];if(p)return file(el,{remove:key(p)})};
 function motion(){return !matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.documentElement.matches('.calm,.dw-still,.dw-no-drift,.rf-low,.rf-battery,.dw-economy')}
 function celebrate(k){
   if(!motion())return;
   const node=document.createElement('div');node.className='four-done';node.setAttribute('aria-hidden','true');node.innerHTML=icon(k);document.body.append(node);
   node.animate([{opacity:0,transform:'translate(-50%,10px) scale(.65)'},{opacity:1,offset:.3,transform:'translate(-50%,-6px) scale(1.08)'},{opacity:0,transform:'translate(-50%,-42px)'}],{duration:760}).finished.finally(()=>node.remove());
 }
 function milestone(text,k='heart'){
   if(!motion()||document.querySelector('.hubMoment'))return;
   const el=document.createElement('div');el.className='hubMoment';el.setAttribute('role','status');
   el.innerHTML=icon(k)+'<span>'+esc(text)+'</span>';
   document.body.append(el);
   el.animate([{opacity:0,transform:'translate(-50%,16px) scale(.94)'},{opacity:1,transform:'translate(-50%,0)',offset:.14},{opacity:1,transform:'translate(-50%,0)',offset:.84},{opacity:0,transform:'translate(-50%,-10px)'}],{duration:2300,easing:'ease-out'}).finished.finally(()=>el.remove());
 }
 function specialDay(){
   const today=todayIso(),label=annivInfo()?.days===0?'Happy anniversary!':D.travel.some(x=>x.start===today)?'Your trip starts today!':'';
   if(label&&Organize.get('specialDay')!==today&&motion()){Organize.put('specialDay',today);milestone(label)}
 }
 function tick(){
   const card=$('#fourToday');if(!ME||document.hidden||!card)return;
   const fresh=document.createElement('template');fresh.innerHTML=today(isoAdd(todayIso(),DAY));
   const next=fresh.content.firstElementChild;
   if(card.querySelector('details[open]')||card.contains(document.activeElement)){
     for(const selector of ['summary strong','summary small','.four-pair button:first-child small','.four-pair button:last-child small']){
       const a=card.querySelector(selector),b=next.querySelector(selector);
       if(a&&b&&a.textContent!==b.textContent)a.textContent=b.textContent;
     }
   }else if(next.textContent!==card.textContent)card.replaceWith(next);
 }
 setInterval(tick,30000);
 document.addEventListener('visibilitychange',tick);
 function dock(){
   const bar=$('#dock'),active=bar.querySelector('[aria-current=page]');
   if(!active)return;
   bar.style.setProperty('--four-index',Array.from(bar.children).indexOf(active));
 }
 function keepVote(){
   const marker=$('#sheetBody [data-ballot-root]');
   if(!marker)return false;
   const round=eatRound();
   if(!round||round.match||marker.dataset.round!==round.id)return false;
   // Don't reset in-progress gestures, selections, or a saved place's details during unrelated syncs.
   if(marker.dataset.version===String(round.version)&&marker.dataset.pending===String(pending(round).length))return true;
   if(marker.querySelector('[data-status]')?.textContent==='Saving…'||marker.querySelector('[data-swipe]')?.style.transform)return true;
   if(marker.querySelector('[data-ballot=choose][aria-pressed=true]')&&round.ballot?.revision===+marker.dataset.revision&&!round.ballot?.ties?.length){
     const n=marker.querySelector('.spread .tag');
     if(n)n.textContent=round.ballot.finalCount+' / '+round.ballot.people+' voted';
     return true;
   }
   return false;
 }
 function pending(r){
   return OUT.filter(x=>x.path==='eat-swipe'&&x.body.id===r.id&&x.body.revision===r.ballot.revision);
 }
 function mine(r){
   const votes={...r.swipes?.[ME.id]};
   for(const {body} of pending(r)){
     if(body.action==='undo')delete votes[body.place];
     else votes[body.place]=body.value;
   }
   return votes;
 }
 async function queue(r,payload){
   const account=ME;
   await enqueue('eat-swipe',{...payload,id:r.id,op:newOp()},true);
   if(account===ME){
     if(navigator.onLine)queueMicrotask(flushOut);
     else saveSnap();
   }
 }
 function immediate(kinds,render){
   const owner=ME;
   const paint=()=>openSheet(render());
   live(paint);
   if(navigator.onLine)loadData(kinds).then(ok=>{
     if(ok&&owner===ME&&SHEET_LIVE===paint)paint();
   }).catch(()=>{});
 }
 return {milestone,specialDay,today,nextWindow,light,icon,celebrate,progress,collect,dock,keepVote,pending,mine,queue,withPhotos,immediate};
})();
