'use strict';
const Atlas=(()=>{
 const menu={
   openMeals:['Meals','utensils'],openRecipes:['Recipes','note'],openPets:['Pet care','paw'],openGarage:['Garage','car'],
   openGroceries:['Groceries','cart'],openShop:['Shopping','cart'],openMemories:['Memories','images'],scheduleHub:['Schedule Manager','briefcase'],
   decisions98:['Decision board','users'],openChores:['Tasks','check'],openNotes:['Notes','note'],openDates:['Date nights','heart'],
   openTrips:['Trips','plane'],openWeave:['Weekly Weave','calendar'],openRadar:['Availability','timer'],openInv:['Inventory','box'],
   storyHub:['Our story','heart'],checkHub:['Daily check-in','users'],dailyBrief:['Daily briefing','sparkles'],openAssist:['Ask DayWeaver','sparkles'],
   openInbox:['Inbox','bell'],dwStudio:['Personalize','palette'],openSync:['Sync & offline','check'],openActivity:['Activity','timer']
 };
 const pages=new Set(['Meal planning','Pets','Garage','Memories','Groceries','Shopping','Schedule Manager','Decision board','Fitness']);
 const catalog=new Set([...pages,'Command center','More','Kitchen Inventory','Decide Dinner','Household Tasks','Our Story','Little Things','Help & support','Personalize','Daily briefing','Tasks & chores','Chores','Recipes','Notes','Plan together','Decision room','Notifications','Quick access','Customize navigation','Arrange sections','Daily Check-in']);
 const get=k=>Organize.get(k).split(',').filter(a=>Object.hasOwn(menu,a));
 const favorites=()=>Organize.get('pins98')?get('pins98'):['scheduleHub','openPets','decisions98'];
 const links=keys=>Organize.links(keys.map(a=>[a,menu[a][0],'',menu[a][1]]));
 const shortcuts=items=>`<div class="a98short">${items.map(a=>`<button class="glass" data-act="${a}">${ico(menu[a][1])}<span>${menu[a][0]}</span></button>`).join('')}</div>`;
 ACT.moreHub=()=>{
   SHEET_LIVE=null;
   const pins=favorites(),recent=get('recent98').filter(a=>!pins.includes(a)).slice(0,4);
   openSheet(`<h2>More</h2><button class="a98profile" data-act="sheet" data-arg="profile"><b>${esc(Array.from(ME.name)[0]||'♡')}</b><span class="grow">${esc(ME.name)}<small>My profile · ${esc(HH.name||'DayWeaver')}</small></span>${ico('chev')}</button>
     <div class="spread"><h3>Favorites</h3><button class="chip" data-act="pins98">Edit</button></div>
     ${pins.length?shortcuts(pins):'<p class="dim small">Choose your go-to features.</p>'}
     ${recent.length?'<h3>Recently used</h3>'+links(recent):''}
     <h3>Explore</h3>${Organize.links([['go','Home','home','home'],['go','Calendar','calendar','calendar'],['go','Organize','lists','list'],['go','Us','us','heart'],['decisions98','Decision board','','users']])}
     ${typeof Fitness!=='undefined'&&Fitness.on()?'<h3>Just for you</h3>'+Organize.links([['openFit','Fitness','','dumbbell']]):''}
     ${[['Display & navigation',[['dwStudio','Personalize & typography'],['sheet','Appearance & themes','appearance'],['cinema','Cinematic mode'],['editDashboard','Dashboard layout'],['quickEdit','Home shortcuts'],['dockEdit','Customize navigation'],['sectionEdit','Arrange sections']]],
       ['Account & settings',[['sheet','Household','household'],['openNotifySettings','Notifications'],['dwPrivacy','Privacy'],['sheet','Security & devices','security'],['go','All settings','settings']]],
       ['Support',[['openSync','Sync & offline'],['dwUpdates','Update Center'],['helpHub','Help & support']]]].map(([label,rows])=>`<details class="dw-fold"><summary>${label}</summary>${Organize.links(rows)}</details>`).join('')}`);
 };
 ACT.pins98=()=>{
   const pins=favorites();
   openSheet(`<h2>Drawer favorites</h2><p class="dim small">Choose up to six on this device.</p><form data-act="pinsSave98">${Object.entries(menu).map(([a,[title,icon]])=>`<label class="row a98pin">${ico(icon)}<span class="grow">${title}</span><input type="checkbox" name="pin" value="${a}" ${pins.includes(a)?'checked':''}></label>`).join('')}<button class="btn">Save favorites</button></form>`);
 };
 ACT.pinsSave98=(el,e)=>{
   e.preventDefault();const pins=new FormData(el).getAll('pin');
   if(pins.length>6)return toast('Choose up to six favorites');
   Organize.put('pins98',pins.join(',')||'-');stack=[];ACT.moreHub();
 };
 let stack=[],pending,restoring=false,active='',owner,source,entryRect,transition;
 function morph(rect,reverse=false){
   if(!rect||reduced()||!rect.width||!rect.height)return;
   const sheet=$('#sheet');
   const x=sheet.offsetLeft,y=sheet.offsetTop,w=sheet.offsetWidth,h=sheet.offsetHeight;
   const clamp=(v,max)=>Math.max(0,Math.min(v,max));
   const top=clamp(rect.top-y,h-12),left=clamp(rect.left-x,w-12);
   const right=clamp(w+x-rect.right,w-left-12),bottom=clamp(h+y-rect.bottom,h-top-12);
   const start={clipPath:`inset(${top}px ${right}px ${bottom}px ${left}px round 22px)`,transform:'none',opacity:.38};
   const end={clipPath:'inset(0px 0px 0px 0px round 0px)',transform:'none',opacity:1};
   transition?.cancel();
   transition=sheet.animate?.(reverse?[end,start]:[start,end],{duration:reverse?225:315,easing:'cubic-bezier(.24,.8,.22,1)'});
 }
 function exitPage(){
   if($('#sheet.on')&&pages.has(active)&&entryRect)morph(entryRect,true);
   entryRect=null;
 }
 const title=()=>$('#sheetBody h2')?.textContent.replace(/^🛒\s*/,'').trim()||'';
 const clear=()=>{stack=[];active='';pending=null;source=null;entryRect=null};
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.matches('.calm,.dw-still,.dw-economy,.rf-battery,.dw-no-drift');
 document.addEventListener('click',e=>{
   if(!ME)return;
   const el=e.target.closest('[data-act]'),a=el?.dataset.act;
   pending=null;
   if(!el||el.matches('input,select,form')||a==='back98')return;
   if(Object.hasOwn(menu,a))Organize.put('recent98',[a,...get('recent98').filter(x=>x!==a)].slice(0,8).join(','));
   source=(el.closest('.dw-card,.dw-group,.glass.card')||el).getBoundingClientRect();
   if(!el.closest('#sheet.on'))entryRect=source;
   if(!el.closest('#sheet.on')||!active)return;
   if($('#sheetBody input[type=password]')||$('#sheetBody input[autocomplete=one-time-code]'))return;
   if(!catalog.has(active)&&!pages.has($('#sheet').dataset.parent)&&!stack.length)return;
   if(el.closest('form')||/^(save|delete|remove|tick|order|toggle|prev|next|inboxCat|mealWeek|gHide|gTick|shopTick|refresh|twVote|twClose|plAccept|pinsSave|go$)/i.test(a))return;
   if(!/^(continueAsk|reviewDraft|createDay|newGrocery|open|dw|sheet$|edit|dock|quick|section|pins|dayOpen|schedule|decisions|[a-z]+Hub|[a-z]+(?:Open|New|Edit|View|Slot|Form|Add|Detail|Pick)|import|bulk|sleep|memory|scrapbook|cinema|twNew|plNew|plCounter|pulse|little|favors|pet|veh|shop|shift|event|recipe|gEdit|inv|late|handoff|love|qa|plan|eat|duel|task)/.test(a))return;
   pending={owner:ME,name:active,el:$('#sheetBody').firstElementChild,live:SHEET_LIVE,scroll:$('#sheet').scrollTop,focus:el,target:el.dataset.target,at:Date.now()};
 },true);
 function before(){
   if(owner!==ME){stack=[];active='';pending=null;owner=ME}
   const p=pending;pending=null;
   if(restoring||!p||p.owner!==ME||!p.el?.isConnected||!$('#sheet.on')||Date.now()-p.at>15000)return null;
   return {...p,nodes:Array.from($('#sheetBody').childNodes)};
 }
 function chrome(){
   const s=$('#sheet'),parent=stack.at(-1)?.name||'';
   s.dataset.parent=parent;
   s.dataset.surface=active==='More'?'drawer':pages.has(active)?'page':'sheet';
   let crumb=$('#back98');
   if(!crumb){crumb=document.createElement('button');crumb.id='back98';crumb.dataset.act='back98';$('#sheetBar').prepend(crumb)}
   const from=parent||({lists:'Organize',us:'Us',home:'Home',calendar:'Calendar',settings:'Settings'})[VIEW]||'Home';
   crumb.hidden=!parent&&!pages.has(active);crumb.textContent='‹  '+from;
   crumb.setAttribute('aria-label','Back to '+from);
   if(parent)crumb.title=stack.map(v=>v.name).join(' / ');
 }
 function after(p){
   const old=active;active=title();if(active!==old)transition?.cancel();
   if(active==='Decision board'&&p?.name===active)stack=stack.filter(x=>x.name!==active);
   if(p&&p.name!==active&&active){
     const prior=stack.findIndex(x=>x.name===active);
     if(prior>=0)stack.splice(prior);else {stack.push(p);if(stack.length>10)stack.shift()}
   }
   chrome();
   if(p?.target){
     const target=Array.from(document.querySelectorAll('#sheetBody [data-act]')).find(b=>b.dataset.arg?.split('|')[0]===p.target);
     const card=target?.closest('.glass');
     if(card){card.classList.add('target98');requestAnimationFrame(()=>{if(card.isConnected)$('#sheet').scrollTop=Math.max(0,card.getBoundingClientRect().top-90)})}
   }
   const art={Groceries:['cart',!D.gitem.length],Shopping:['cart',!D.gitem.length],Pets:['heart',!D.pet.length],Garage:['car',!D.vehicle.length],Memories:['heart',!D.memory.length]};
   if(art[active]?.[1])$('#sheetBody h2')?.parentElement?.insertAdjacentHTML('afterend',empty(art[active][0],''));
   if(active&&old!==active&&pages.has(active)&&source&&!restoring)morph(source);
   else if(active&&old!==active&&!reduced()&&!restoring){
     const body=$('#sheetBody');
     const dx=source?Math.max(-55,Math.min(55,source.left+source.width/2-innerWidth/2)):0;
     const dy=source?Math.max(-80,Math.min(80,source.top+source.height/2-innerHeight/2)):20;
     body.animate?.([{transform:`translate(${dx}px,${dy}px) scale(.956)`,opacity:.44},{transform:'none',opacity:1}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});
   }
   source=null;
 }
 function back(){
   const p=stack.pop();
   if(!p||p.owner!==ME)return false;
   if(p.name==='More'){
     pending=null;
     const expanded=[...p.nodes].filter(n=>n.tagName==='DETAILS'&&n.open).map(n=>n.querySelector('summary')?.textContent);
     ACT.moreHub();
     for(const el of document.querySelectorAll('#sheetBody details'))el.open=expanded.includes(el.querySelector('summary')?.textContent);
     $('#sheet').scrollTop=p.scroll;
     return true;
   }
   if(p.name==='Decision board'){
     pending=null;
     ACT.decisions98().then(()=>{if($('#choices98'))$('#sheet').scrollTop=p.scroll});
     return true;
   }
   restoring=true;pending=null;
   try{
     SHEET_LIVE=p.live;
     const b=$('#sheetBody');
     b.replaceChildren(...p.nodes);active=p.name;
     if(p.live&&!b.querySelector('input:focus,textarea:focus')&&pages.has(p.name)){
       const fields=Array.from(b.querySelectorAll('input[type=search],#gN,#mmQ,#idN')).map(el=>[el.id,el.value]);
       const expanded=Array.from(b.querySelectorAll('details[open]'),el=>el.id);
       p.live();
       for(const [id,value] of fields){const el=id&&document.getElementById(id);if(el)el.value=value}
       for(const id of expanded){const el=id&&document.getElementById(id);if(el)el.open=true}
     }else Refine.open();
     chrome();const s=$('#sheet');
     if(p.focus?.isConnected)p.focus.focus({preventScroll:true});
     s.scrollTop=p.scroll;
     if(!reduced())b.animate?.([{transform:'translateX(-14px)',opacity:.6},{transform:'none',opacity:1}],{duration:180});
     return true;
   }finally{restoring=false}
 }
 ACT.back98=()=>{if(!back())closeSheet()};
 function dock(){
   const d=$('#dock'),buttons=Array.from(d.querySelectorAll('button'));
   const index=buttons.findIndex(x=>x.hasAttribute('aria-current'));
   d.style.setProperty('--tab',Math.max(0,index));d.classList.toggle('noTab',index<0);
   if(d.dataset.current!==VIEW){
     d.dataset.current=VIEW;d.classList.remove('small98');
     if(!reduced())buttons[index]?.querySelector('svg')?.animate?.([{transform:'translateY(3px) scale(.9)'},{transform:'translateY(-2px) scale(1.08)'},{transform:'none'}],{duration:280});
   }
 }
 let y=0;
 addEventListener('scroll',()=>{
   if(lockY!==null)return;
   const now=Math.max(0,scrollY);
   if(Math.abs(y-now)<18&&now>60)return;
   $('#dock')?.classList.toggle('small98',now>100&&now>y);y=now;
 },{passive:true});


 // A shared index of the existing decisions. All writes still go through their original forms.
 ACT.decisions98=async()=>{
   SHEET_LIVE=null;
   openSheet('<h2>Decision board</h2><section id="choices98" aria-live="polite"><p>Checking shared plans…</p></section>');
   const box=$('#choices98'),account=ME;
   const [plans,votes]=await Promise.allSettled([api('planning'),api('decisions')]);
   if(!box?.isConnected||!$('#sheet.on')||ME!==account)return;
   const groups=[[],[],[]];
   const add=(i,label,name,sub,a,arg='',target='')=>groups[i].push(`<button class="glass card a98choice" data-target="${esc(target)}" data-act="${a}" data-arg="${esc(arg)}"><span class="grow"><small>${esc(label)}</small><b>${esc(name)}</b><span>${esc(sub)}</span></span>${ico('chev')}</button>`);
   for(const o of plans.value?.offers||[]){
     const live=['open','later'].includes(o.state);if(!live&&o.state!=='accepted')continue;
     const i=live?Number(o.sender===ME.id):2;
     add(i,'Plan',o.plan.title,whenLabel(o.plan.date)+' · '+tfmt(o.plan.start)+(o.state==='later'?' · Decide later':''),'dwOffers','',o.id);
   }
   for(const r of votes.value?.rounds||[]){
     const done=Array.isArray(r.matches);
     add(done?2:Number(!!r.voted),'Private vote',r.title,done?r.matches.map(i=>r.options[i]).join(' · ')||'No match':r.voted?'Waiting for a vote':r.options.length+' choices','dwRoom','',r.id);
   }
   for(const x of D.idea.filter(i=>i.week>=weekStart()&&i.status!=='scheduled')){
     const voted=!!x.votes?.[ME.id],both=voted&&!!x.votes?.[PARTNER?.id];
     add(both?2:Number(voted),'Meal suggestion',x.name,whenLabel(x.week)+' · '+x.slot+(both?' · Both voted':''),'openMeals',x.week,x.id);
   }
   for(const f of D.favor.filter(x=>['pending','later'].includes(x.state))){
     add(Number(f.to!==ME.id),'Household request',f.title,whenLabel(f.date)+(f.state==='later'?' · Snoozed':''),'favors',f.id);
   }
   const problems=[plans,votes].some(x=>x.status==='rejected');
   box.innerHTML=`<div class="chips">${Refine.chip('dwOffers','Plans')}${Refine.chip('dwRoom','Votes')}${Refine.chip('openMeals','Meal ideas')}${Refine.chip('decisions98','Refresh')}</div>
     ${problems?'<p class="small">Some decisions are unavailable. Refresh when connected.</p>':''}
     ${groups.map((items,i)=>items.length?`<h3>${['Your turn','Waiting for your partner','Decided'][i]} · ${items.length}</h3>${items.join('')}`:'').join('')||(!problems?empty('heart','Propose a plan or start a private vote. Only mutual choices are revealed.'):'')}`;
 };
 const minute=()=>dayParts().hour*60+new Date().getMinutes();
 const pct=m=>Math.max(0,Math.min(100,m/14.4)).toFixed(3)+'%';
 const hue=(person,i)=>/^#[0-9a-f]{6}$/i.test(person.color)?person.color:i?'#f9a3bc':'#80dafa';
 function track(rows,d){
   const ends=[],bars=[];
   for(const r of [...rows].sort((a,b)=>a.a-b.a)){
     let i=ends.findIndex(end=>end<=r.a);
     if(i<0)i=ends.length;
     ends[i]=r.b;
     bars.push(`<i style="left:${pct(r.a)};width:${pct(r.b-r.a)};top:${i*9}px;height:7px;background:${esc(r.color||'var(--accent)')}"></i>`);
   }
   return `<span class="track98" style="height:${Math.max(7,ends.length*9-2)}px" aria-hidden="true">${bars.join('')}${d===todayIso()?`<em data-clock98 style="left:${pct(minute())}"></em>`:''}</span>`;
 }
 function work(d){
   const shifts=Daily.blocks(d).filter(r=>r.act==='shiftOpen');
   return people().map((p,i)=>personDay(p,d)+track(shifts.filter(x=>x.who.includes(p.id)).map(x=>({...x,color:hue(p,i)})),d)).join('');
 }
 function timeline(rows,d){
   const lane=(name,items)=>`<div><small>${esc(name)}</small>${track(items,d)}</div>`;
   const free=rows.filter(r=>r.free);
   return `<div class="glass card lanes98" aria-label="Daily overview"><div class="scale98"><small>${tfmt(0)}</small><small>${tfmt(720)}</small><small>${tfmt(0)}</small></div>
   ${people().map((p,i)=>lane(p.name,rows.filter(r=>r.who?.includes(p.id)&&!r.allDay).map(r=>({...r,color:r.act==='shiftOpen'?hue(p,i):r.icon==='moon'?'#a99ae4':r.icon==='utensils'?'#f8c579':'var(--dw-primary)'})))).join('')}
   ${free.length?lane('Together',free):''}<small class="dim">Work in your colors · Sleep in violet · Meals in gold</small></div>`;
 }
 function upcoming(d,now){
   const options=[];
   for(const row of Daily.blocks(d)){
     if(row.allDay||row.b<=now||row.act==='taskOpen'&&D.task.some(t=>t.id===row.arg&&t._hold))continue;
     const end=row.a<=now;
     const at=end?row.until:row.a;
     options.push({at,title:row.title+(end?' ends':''),act:row.act||'dayOpen',arg:row.act?row.arg:d});
   }
   for(const p of D.pet)for(const meal of mealsToday(p)){
     if(!meal.fed&&hm2m(meal.time)>=now)options.push({at:hm2m(meal.time),title:'Feed '+p.name,act:'petOpen',arg:p.id});
   }
   for(const p of people())for(const w of restOn(d,p.id)){
     if(!w.auto&&w.from>now)options.push({at:w.from,title:p.name+(w.nap?' · Nap':' · Planned sleep'),act:'dayOpen',arg:d});
   }
   if(!options.length){
     const tomorrow=isoAdd(d,1);
     const first=Daily.blocks(tomorrow).filter(r=>!r.allDay&&!r.carry&&!D.task.some(t=>t.id===r.arg&&t._hold)).sort((x,y)=>x.a-y.a)[0];
     if(first)options.push({at:first.a+1440,title:first.title,act:first.act||'dayOpen',arg:first.act?first.arg:tomorrow});
     for(const p of D.pet){
       const slot=(p.feedTimes||[]).slice().sort()[0];
       if(slot)options.push({at:1440+hm2m(slot),title:'Feed '+p.name,act:'petOpen',arg:p.id});
     }
   }
   return options.sort((x,y)=>x.at-y.at)[0];
 }
 function next(){
   const d=todayIso(),now=minute(),item=upcoming(d,now);
   if(!item){
     if(PARTNER)for(let i=1;i<=14;i++){
       const day=isoAdd(d,i);
       if(people().every(p=>shiftsOn(day,p.id).some(s=>!s.pending&&['off','pto','vacation'].includes(s.status)))&&!Daily.blocks(day).some(r=>r.act==='shiftOpen'))
         return `<div id="next98"><button class="glass a98next" data-act="dayOpen" data-arg="${day}"><span><small>Next shared day off</small><b>${esc(whenLabel(day))}</b></span>${ico('chev')}</button></div>`;
     }
     return '<div id="next98"></div>';
   }
   const diff=item.at-now;
   return `<div id="next98"><button class="glass a98next" data-act="${item.act}" data-arg="${esc(item.arg)}"><span><small>Next up · ${item.at>=1440?'Tomorrow ':''}${tfmt(item.at)}</small><b>${esc(item.title)}</b></span><span>${diff?esc(restDuration(diff))+' left':'Now'}</span>${ico('chev')}</button></div>`;
 }
 function tick(){
   if(!ME||document.hidden||document.body.classList.contains('gated'))return;
   document.querySelectorAll('[data-clock98]').forEach(el=>el.style.left=pct(minute()));
   const el=$('#next98');
   if(el&&!el.contains(document.activeElement)){const html=next();if(el.outerHTML!==html)el.outerHTML=html}
 }
 setInterval(tick,30000);document.addEventListener('visibilitychange',tick);
 function pets(d){
   return `<div class="pets98">${D.pet.map(p=>{
     const slots=d===todayIso()?mealsToday(p):[];
     const done=slots.filter(m=>m.fed).length;
     const tasks=D.task.filter(t=>t.petId===p.id&&t.due===d);
     const total=slots.length+tasks.length,complete=done+tasks.filter(t=>t.done||t._hold).length;
     return `<button data-act="petOpen" data-arg="${esc(p.id)}"><span style="--done:${total?complete/total*360:0}deg">${havePhoto(p.photo)?photoAvatar(p,38):petAvatar(p,38)}</span><b>${esc(p.name)}</b><small>${total?complete+' of '+total+' done':'View care'}</small></button>`;
   }).join('')}</div>`;
 }
 function empty(icon,copy){
   const symbol=icon==='paw'?'<path d="M52 47q18-32 36 0Q95 65 70 56Q45 65 52 47ZM46 24a6 9 0 1 0 1 0M61 14a6 9 0 1 0 1 0M78 14a6 9 0 1 0 1 0M93 24a6 9 0 1 0 1 0"/>':
     icon==='tasks'?'<path d="M58 18H48V61H92V18H82M60 13H80V23H60ZM56 34l4 4 6-8M72 35h12M56 48l4 4 6-8M72 49h12"/>':
     icon==='utensils'?'<path d="M39 51h62M46 58h48M45 45a25 25 0 0 1 50 0ZM70 19v-6m-4 0h8M54 37q2-7 10-9"/>':
     icon==='car'?'<path d="M41 52v-9l6-4 7-13h32l7 13 6 4v9H41zM47 39h46M48 46h8m28 0h8M48 52v5m44-5v5"/>':icon==='cart'?'<path d="M46 36h48l-7 20H53zM58 36l9-14m15 14-9-14M62 42v8m9-8v8m8-8v8"/>':
     icon==='heart'?'<path d="M70 56C19 21 70 14 70 34 71 14 121 21 70 56Z"/>':
     '<path d="M48 28h44v29H48zM48 29l22 16 22-16M48 56l16-15m28 15L76 41"/>';
   return `<div class="empty98 dim small"><svg aria-hidden="true" viewBox="0 0 140 74"><circle cx="70" cy="37" r="34" fill="currentColor" opacity=".09"/><path d="M18 57h104M32 45q-10-4-9-12 11 2 9 12v11m0-5q1-8 10-9-1 7-10 9m69-29h10m-5-5v10m7 6h6m-3-3v6"/>${symbol}</svg>${esc(copy)}</div>`;
 }

 function feeling(type){
   const art={
     sunny:'<g stroke="#ffd68b" stroke-width="2.2" stroke-linecap="round"><path d="M24 7v4M9 23h4m22 0h4M13 12l3 3m16 0 3-3"/></g><circle cx="24" cy="24" r="9" fill="#ffae66"/><circle cx="24" cy="22" r="7.5" fill="#ffe498"/><path fill="#be6072" d="M5 27l10-4 19 10H9z"/><path fill="#ff9676" d="M40 22L14 32l20 3 7-7z"/><path stroke="#ffe6ac" stroke-width="2" stroke-linecap="round" d="M10 31h28m-20 4h12m-8 4h4"/>',
     partly:'<path fill="#ffe7b1" d="M28 8a12 12 0 1 0 8 18A13 13 0 0 1 28 8"/><path fill="#ffce99" d="M12 19q4 16 21 10A12 12 0 0 1 12 19"/><path fill="#fff9db" d="M34 9l1.5 4.5L40 15l-4.5 1.5L34 21l-1.5-4.5L28 15l4.5-1.5Z"/><path fill="#c4bcff" d="M14 37a5 5 0 0 1 0-10 8 8 0 0 1 14 3 6 6 0 0 1 10 5l-3 2z"/><path d="M12 33h15" stroke="#ede7ff" stroke-width="2" stroke-linecap="round"/>',
     rainy:'<path fill="#96b6ef" d="M13 28a6 6 0 0 1 0-12 10 10 0 0 1 19 1 6 6 0 1 1 2 11Z"/><path fill="#dcf1ff" d="M11 23a4 4 0 0 1 4-6 8 8 0 0 1 15 0 7 7 0 0 0-8 5z"/><path d="M16 31l-3 5m12-5-4 8m12-8-3 5" stroke="#78deff" stroke-width="2.8" stroke-linecap="round"/>',
     stormy:'<path fill="#ff99b6" d="M24 36C2 22 12 6 24 16 36 6 46 22 24 36Z"/><path d="M15 20q1-5 6-3" stroke="#ffe0eb" stroke-width="2.6" stroke-linecap="round"/><path d="M8 25q5 12 16 12 11 0 16-12-1 14-16 16Q9 39 8 25" fill="#e6c0ff"/><path fill="#fff2c7" d="M32 5l1.3 3.7L37 10l-3.7 1.3L32 15l-1.3-3.7L27 10l3.7-1.3Z"/>'
   };
   return `<svg class="moodArt" aria-hidden="true" viewBox="0 0 48 48"><circle cx="24" cy="24" r="23" fill="${({sunny:'#59384b',partly:'#353963',rainy:'#233f63',stormy:'#523455'})[type]}" stroke="#fff" stroke-opacity=".24"/>${art[type]||''}</svg>`;
 }
 function depth(theme,phase){
   const leaf=['hawaii','bungalow','springs','shrine','sakura','kyoto','meadow','autumn'].includes(theme);
   const tones={sakura:'#ffc5dc',autumn:'#ed894e',kyoto:'#98a3bd',shrine:'#7ca8aa',meadow:'#c8da77',hawaii:'#57ae82',bungalow:'#49a99c',springs:'#82b575'};
   const palm=['hawaii','bungalow'].includes(theme);
   // Stems meet the near edge of the frame. Each leaf pivots at its own attachment.
   const frond=leaf?`<svg viewBox="0 0 160 106" style="color:${tones[theme]}" class="near98">
    <path d="M166 106Q118 46 17 36" fill="none" stroke="#203535" stroke-width="2"/>
    ${Array.from({length:palm?24:14},(_,i)=>{
       const t=(i+1)/(palm?26:16),x=166-96*t-53*t*t,y=106-120*t+50*t*t;
       const angle=i%2?-114-28*t:139+16*t;
       const w=(.46+.5*Math.sin(t*3))*(i%2?.88:1);
       return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${w})"><g class="leaf98" style="animation-delay:-${(1-t)*1.9}s">
         <path d="${palm?'M0 0Q26 -10 58 8Q40 2 0 0':'M0 0Q13 -13 27 -4Q16 8 0 0'}" fill="currentColor"/>
         <path d="${palm?'M0 0Q28 -6 58 8Q40 2 0 0':'M0 0Q16 -2 27 -4Q16 8 0 0'}" fill="#111e30" opacity=".46"/>
       </g></g>`;
    }).join('')}</svg>`:'';
   return `<span class="depth98" aria-hidden="true" style="--light98:${[.16,.12,.17,.08][phase]}"><span></span>${frond}</span>`;
 }

 return {exitPage,feeling,depth,before,after,clear,back,dock,work,timeline,next,pets,empty};
})();
