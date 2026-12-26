'use strict';
const HomeHub=(()=>{
 const chip=Refine.chip;
 const group=(title,rows)=>rows.length?`<h3>${title}</h3><div class="glass card list hubList">${rows.join('')}</div>`:'';
 const line=(act,arg,label,detail='',icon='chev')=>`<button type="button" class="li" data-act="${act}" data-arg="${esc(arg)}"><span class="grow"><b>${esc(label)}</b>${detail?`<small>${esc(detail)}</small>`:''}</span>${ico(icon)}</button>`;
 const panel=(text)=>{SHEET_LIVE=null;openSheet(text)};
 const waiting=()=>D.pet.filter(p=>slotNow(p)&&!fedNow(p));
 function heads(){
   const d=todayIso(),pets=waiting(),due=openTasks(t=>t.due&&t.due<=d&&!t._hold);
   const supplies=D.inv.filter(isLow);
   const onList=i=>D.gitem.some(g=>!g.done&&g.name.toLowerCase()===i.name.toLowerCase());
   const jobs=D.vehicle.flatMap(v=>vehDue(v).filter(x=>x.st!=='ok').map(x=>line('vehOpen',v.id,vName(v),x.name+' · '+dueText(x))));
   const plans=eventsOn(d).filter(x=>!x.busy&&(!x.end||x.end>x.start&&tmin(x.end)>dayParts().hour*60+new Date().getMinutes()||x.end<=x.start));
   const decisions=D.eatround.filter(r=>!r.match&&!r.ballot?.expired&&r.ballot&&r.deck?.length&&modeOf(r)!=='roll'&&r.id===eatRound(modeOf(r))?.id);
   return group('Feeding',pets.map(p=>line('petFed',p.id,p.name,tfmt(hm2m(slotNow(p).time))+' · Mark fed','bowl')))+
    group('Decisions',decisions.map(r=>line(r.mode==='do'?'doOpen':'eatOpen',modeOf(r),r.mode==='do'?'Activity vote':'Dinner vote','Continue voting')))+
    group('Today',plans.map(e=>line('eventOpen',e.id,e.title,e.start?tfmt(tmin(e.start)):'All day')))+
    group('Due tasks',due.map(t=>line('taskDone',t.id,t.title,whenLabel(t.due)+' · Mark done','check')))+
    group('Running low',supplies.map(i=>onList(i)?line('openGroceries','',i.name,'Already on your list','check'):line('hubRestock',i.id,i.name,'Add to groceries','cart')))+group('Maintenance',jobs);
 }
 ACT.hubRestock=async el=>{
   const item=D.inv.find(i=>i.id===el.dataset.arg);
   if(!item||el.disabled)return;
   el.disabled=true;
   const saved=await save('gitem',{name:item.name,unit:item.unit,category:item.area==='home'?'household':guessCat(item.name)});
   if(saved){refresh();toast('Added to groceries')}else el.disabled=false;
 };
 ACT.homeHub=()=>live(()=>openSheet(`<h2>Household</h2><div class="chips">${chip('dailyBrief','Briefing')}${chip('lifeFeed','Activity')}${chip('privacyHub','Privacy')}</div>${heads()||'<p class="glass card">Nothing needs your attention right now.</p>'}<div class="chips">${chip('decisions98','All decisions')}${chip('openGroceries','Groceries')}${chip('openSitter','Sitter')}${chip('loveWrite','Love letter')}</div>`));
 function toolbar(){
   return `<div class="hubBar">${chip('homeHub','Household')}${chip('lifeFeed','Activity')}${chip('dwText','Quick add')}</div>${V5.syncBadge()}`;
 }
 function grouped(events){
   const groups=[];
   for(const e of events.sort((a,b)=>b.at-a.at)){
     const last=groups.at(-1);
     if(last&&last.key===e.key&&last.at-e.at<=900000&&last.day===dayParts(new Date(e.at)).iso)last.items.push(e.label);
     else groups.push({...e,items:[e.label],day:dayParts(new Date(e.at)).iso});
   }
   return groups;
 }
 ACT.lifeFeed=async()=>{
   const owner=ME;
   panel('<h2>Household activity</h2><p id="hubLoad">Loading…</p>');
   const mark=$('#hubLoad');
   let rows=[],offline=false;
   try{rows=(await api('activity')).items}catch{offline=true}
   if(!mark.isConnected||owner!==ME||!$('#sheet.on'))return;
   const events=rows.filter(r=>!r.undone&&!['undo','handoff','secret','vault','status','surprise'].includes(r.kind)).map(r=>({
     at:r.at,key:r.by+r.kind+r.action,who:nameOf(r.by),label:({create:'Added',update:'Updated',delete:'Removed',restore:'Restored',done:'Completed'}[r.action]||'')+' '+r.summary}));
   for(const p of D.pet)for(const f of p.fed||[])events.push({at:f.at,key:'feed'+(f.sitter||f.by),who:f.sitter||nameOf(f.by),label:'Fed '+p.name+(f.pending?' · pending':'')});
   let day='';
   const body=grouped(events).slice(0,65).map(r=>{
     const heading=day===r.day?'':`<h3>${esc(whenLabel(r.day))}</h3>`;day=r.day;
     return heading+`<article class="hubEvent"><div class="spread"><b>${esc(r.who)}</b><small>${esc(clock(r.at))}</small></div>${[...new Set(r.items)].map(s=>`<div class="small">${esc(s)}</div>`).join('')}</article>`;
   }).join('');
   panel(`<h2>Household activity</h2><div class="chips">${chip('lifeFeed','Refresh')}${chip('openActivity','History & undo')}</div>${offline?'<p>Only cached pet care is available offline.</p>':''}${body||'<p>No recent activity.</p>'}`);
 };
 ACT.privacyHub=()=>panel(`<h2>Privacy & security</h2>
   ${group('Your account',[line('sheet','security','Devices & sign-ins','Sessions, passwords and passkeys'),line('openActivity','','Account activity','Review changes or restore deleted items'),line('openSync','','Sync status',OUT.length+' pending · '+ISSUES.length+' issues')])}
   ${group('Sharing',[line('dwPrivacy','','Shared and private data','Review visibility by category'),line('wvPrivacy','','Weaver permissions','Choose which information Weaver can use'),line('openSitter','','Sitter access','Review or revoke links')])}
   ${group('Notifications & data',[line('openNotifySettings','','Notification privacy','Previews and quiet hours'),line('dwHealth','','Phone delivery','Check notification status'),line('sysTrace','','My delivery history','Last seven days'),line('openExport','','Export a backup','Save a copy of your data')])}`);
 function availability(d){
   const both=ourTime(d);
   const bar=(label,color,ranges,known)=>`<span class="hubLane"><small>${esc(label)}</small><span class="hubTrack" style="--lane:${esc(color)}">${known?ranges.map(([a,b])=>`<i style="left:${(a-420)/9.6}%;width:${(b-a)/9.6}%"></i>`).join(''):'?'}</span></span>`;
   return `<span class="hubTime" style="--mine:${esc(colorOf(ME.id))};--theirs:${esc(PARTNER?colorOf(PARTNER.id):colorOf(ME.id))};--hubBlend:color-mix(in srgb,var(--mine),var(--theirs))">${people().map(p=>bar(p.name,p.color,DWMatch.gaps(Schedule25.forPeople([p],true).day(d).rows,420,1380,1),confirmed(d,p.id))).join('')}${bar('Together','var(--hubBlend)',both.kind==='allday'?[[420,1380]]:both.windows||[],['free','none','allday'].includes(both.kind))}</span>`;
 }
 function brief(){
   const d=todayIso(),missing=waiting(),low=D.inv.filter(isLow);
   const shifts=people().map(p=>{
     const times=shiftsOn(d,p.id).map(shiftText);
     if(Daily.blocks(d).some(x=>x.carry&&x.act==='shiftOpen'&&x.who.includes(p.id)))times.unshift('Overnight shift continues');
     return p.name+' · '+(times.join(', ')||'schedule unconfirmed');
   });
   const meals=mealsOn(d).filter(m=>m.slot==='dinner');
   const needs=new Set();
   for(const m of meals){
     const recipe=D.recipe.find(r=>r.id===m.recipeId);
     for(const ing of recipe?.ingredients||[]){
       const name=typeof ing==='string'?ing:ing.name;
       if(name&&low.some(i=>name.toLowerCase().includes(i.name.toLowerCase())))needs.add(name);
     }
   }
   const hour=dayParts().hour;
   return `<article class="glass card hubBrief"><small>${ico('sparkles')} Weaver · On device</small><h3>Good ${hour<12?'morning':hour<18?'afternoon':'evening'}, ${esc(ME.name)}</h3>
    <p>${esc(shifts.join(' • '))}</p><p>${esc(ourTimeText(ourTime(d)).filter(Boolean).join(' · '))}</p>
    ${D.pet.some(p=>slotNow(p))?`<p>${missing.length?'Still waiting for food · '+esc(missing.map(p=>p.name).join(', ')):'Everyone’s been fed for this meal.'}</p>`:''}
    ${meals.length?`<p>Dinner · ${esc(meals.map(m=>m.name+(m.time?' · '+tfmt(tmin(m.time)):'')).join(', '))}</p>`:''}
    ${needs.size?`<p>Check before cooking · ${esc([...needs].join(', '))}</p>`:low.length?`<p>Running low · ${esc(low.slice(0,4).map(i=>i.name).join(', '))}</p>`:''}
    <div class="chips">${chip('dayOpen','Schedules',d)}${chip('openRadar','Time together')}${chip('mealSlot',meals.length?'Dinner':'Choose dinner',d+'|dinner')}${chip('openGroceries','Shopping list')}</div></article>`;
 }
 document.addEventListener('visibilitychange',async()=>{
   if(!ME||document.hidden||!navigator.onLine||document.body.classList.contains('gated'))return;
   const owner=ME;
   try{
     const result=await api('letter-open',{});
     if(result.count&&ME===owner){
       await loadData(['handoff']);
       if(ME===owner){if(!$('#sheet.on'))refresh();toast('A note is waiting for you')}
     }
   }catch{}
 });
 return {toolbar,availability,brief,grouped};
})();
