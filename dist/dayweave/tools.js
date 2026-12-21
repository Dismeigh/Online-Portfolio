// Loaded when a member opens a planning, recovery or device tool.
window.DWTools=(()=>{
 const {chip,strip,call,studio,version}=Refine;
 const card=html=>`<section class="glass card rf-card">${html}</section>`;
 const note=txt=>`<p class="dim small">${esc(txt)}</p>`;
 const submit=name=>`<button class="btn" type="submit">${name}</button>`;
 const select=(id,label,value,choices)=>`<label class="field">${label}<select id="rf-${id}">${choices.map(([v,t])=>`<option value="${v}" ${v===value?'selected':''}>${t}</option>`).join('')}</select></label>`;
 const box=(id,label,on)=>`<label class="row rf-check"><input id="rf-${id}" type="checkbox" ${on?'checked':''}>${label}</label>`;
 const val=id=>$('#rf-'+id).value, on=id=>$('#rf-'+id).checked;
 const opts=()=>({font:'system',cards:'theme',clock:12,idle:0,privacy:false,lab:false,contrast:false,sounds:{},...studio()});
 async function profile(body){
   const who=ME,r=await api('profile',body);
   if(!r.prefs||ME!==who)throw Error('Reconnect to save settings.');
   ME.prefs=r.prefs;applyLook();saveSnap();refresh();
 }
 function form(act,fn){
   ACT[act]=async(el,e)=>{
     e.preventDefault();if(el.inert)return;el.inert=true;
     try{await fn(el)}catch(x){toast(x.message)}finally{el.inert=false}
   };
 }
 function dwStudio(){
   const s=opts(),h=ME.prefs.lookHistory||[];
   openSheet(`<h2>Personalize</h2>${note('Your dashboard, your way. These choices belong to your account.')}
     ${card('<b>Look & layout</b>'+strip(chip('dwRotate','Rotation & weather'),chip('sheet','Themes & animation','appearance'),chip('editDashboard','Cards & sizes'),chip('quickEdit','Pin shortcuts'),chip('sheet','Profile colors','profile')))}
     <form data-act="rfStyle">${card(
       box('tinted','Use a custom accent',!!ME.prefs.tint)+`<label class="field">Accent color<input id="rf-tint" type="color" value="${esc(ME.prefs.tint||'#8FC4EF')}"></label>`+
       select('font','Typography',s.font,[['system','Modern'],['serif','Elegant'],['rounded','Cozy'],['editorial','Editorial'],['minimal','Minimal'],['romantic','Romantic']])+
       select('cards','Cards',s.cards,[['theme','Theme default'],['compact','Compact'],['square','Soft square']])+
       select('clock','Schedule clock',s.clock,[[12,'12 hour'],[24,'24 hour']])+
       box('contrast','Stronger contrast',s.contrast)+submit('Save display'))}</form>
     ${strip(chip('sleepEdit','Sleep goals'),chip('openNotifySettings','Notifications'),chip('dwPrivacy','Privacy'),chip('dwSounds','Sounds'))}
     ${card('<b>Restore a previous look</b>'+note('Restore theme, shortcuts and dashboard together. Your current look becomes a saved version.')+h.map(x=>`<div class="li"><span class="grow small">${esc(new Date(x.at).toLocaleString())}<br>${esc(x.values.theme||'slate')} · before changing ${esc(x.fields.join(', '))}</span>${chip('rfRestore','Restore',String(x.at))}</div>`).join('')+(!h.length?note('Your last six versions will appear here.') :''))}`);
 }
 form('rfStyle',async()=>{await profile({tint:on('tinted')?val('tint'):'',studio:{...opts(),font:val('font'),cards:val('cards'),clock:+val('clock'),contrast:on('contrast')}});closeSheet();toast('Display saved')});
 ACT.rfRestore=async el=>{
   if(!confirm('Restore this look and dashboard?'))return;
   try{await profile({restoreLook:Number(el.dataset.arg)});dwStudio();toast('Look restored')}catch(e){toast(e.message)}
 };
 function dwPrivacy(){
   const s=opts();
   openSheet(`<h2>Privacy & access</h2>
   ${card('<b>Account access</b>'+note('Use a passkey with your device screen lock or sign in with your password. New sign-ins appear in your inbox. Review or revoke signed-in devices in Security.')+strip(chip('dwDevices','Security & devices'),chip('dwLock','Lock now')))}
   <form data-act="rfPrivacy">${card(select('idle','Lock after inactivity',s.idle,[[0,'Off'],[5,'5 minutes'],[15,'15 minutes'],[30,'30 minutes']])+box('editing','Share editing indicators',s.editing)+box('privacy','Hide app when switching away',s.privacy)+note('Auto-lock requires online sign-in, disables offline snapshots and hides the screen when switching apps. Unsynced changes remain on this phone. Browser previews can vary by device.')+submit('Save privacy'))}</form>
   ${card('<b>What your partner sees</b>'+note('Shared plans, shifts, sleep windows, planning buffers and work colors are shared. With indicators enabled, while editing meals, chores or groceries, your partner can see the active category. Private events show busy time. Your display settings and device list stay personal.')+strip(chip('openExport','Export'),chip('dwBackup','Encrypted backup')))}
   ${card('<b>Outside services</b>'+note('Restaurant voting and places nearby: Geoapify receives the search area, rounded to about half a mile, and the kinds of places. Only if Geoapify can’t answer (or you choose the backup for restaurants) does your phone ask OpenStreetMap directly, which sees your phone’s internet address.')+note('Home area and weather: your town or ZIP is looked up once with OpenStreetMap, and Open-Meteo receives the rounded home area for the forecast.')+note('Weaver and photo reading (recipes, receipts, schedules) run on Cloudflare, which hosts DayWeaver, and only receive what you send in that request. Votes, ratings and your tastes stay in DayWeaver.'))}`);
 }
 form('rfPrivacy',async()=>{await profile({studio:{...opts(),idle:+val('idle'),editing:on('editing'),privacy:on('privacy')}});if(studio().idle)await Refine.purge();closeSheet();toast('Privacy saved')});
 const tones={urgent:'Priority',plans:'Plans & reminders',social:'Together & pulse'};
 function dwSounds(){
   openSheet(`<h2>In-app sounds</h2>${note('Optional sounds while DayWeaver is open. Quiet hours apply. Your phone controls background notification sounds.')}
   <form data-act="rfSounds">${Object.entries(tones).map(([k,t])=>card(select(k,t,studio().sounds?.[k]||'off',[['off','Silent'],['drop','Drop'],['bell','Bell']])+chip('rfTest','Listen',k))).join('')}${submit('Save sounds')}</form>`);
 }
 ACT.rfTest=el=>{const n=val(el.dataset.arg);if(n==='off')toast('Silent');else Refine.tone(n)};
 form('rfSounds',async()=>{await profile({studio:{...opts(),sounds:Object.fromEntries(Object.keys(tones).map(k=>[k,val(k)]))}});closeSheet();toast('Sounds saved')});
 let day,proposals=[];
 function dwReview(arg){
   day=/^\d{4}-\d\d-\d\d$/.test(arg)?arg:todayIso();proposals=[];
   const rows=Refine.buffered(day).filter(x=>x.busy), base=DWRest.base(day), info=[], alerts=[];
   const common=ourTime(day);
   if(common.windows?.length)info.push('Our time · '+common.windows.map(([a,b])=>restRange(a,b)).join(' · '));
   for(const p of people()){
     const plan=sleepPlan(p.id);
     if(!plan)continue;
     const own=restOn(day,p.id);
     for(const w of own){
       rows.push({who:[p.id],a:w.from,b:w.to,title:p.name+' · '+restLabel(w),sleep:true});
       if(!w.nap&&!w.live&&w.iso===day&&w.b-w.a<plan.goal)alerts.push(p.name+' · '+restDuration(plan.goal-w.b+w.a)+' short of the sleep goal.');
     }
     const shift=D.shift.filter(s=>s.owner===p.id&&s.date===isoAdd(day,1)&&s.status==='scheduled').sort((a,b)=>a.start.localeCompare(b.start))[0];
     if(!shift)continue;
     let wake=1440+tmin(shift.start)-plan.commute-plan.prep;
     const night=own.find(w=>!w.nap&&w.iso===day);
     if(night)wake=Math.min(wake,night.b-base);
     const a=wake-plan.goal;
     if(a>=1440)continue;
     info.push(p.name+' · '+tfmt(tmin(shift.start))+' shift tomorrow. Aim for '+tfmt(a)+' to allow '+restDuration(plan.goal)+' before getting ready.');
     if(!night||night.a-base>a)rows.push({who:[p.id],a:Math.max(0,a),b:Math.min(1440,night?night.a-base:wake),title:p.name+' · Sleep goal',sleep:true});
   }
   const clashes=[],seen=new Set(), buffers=ME.prefs.buffers||{};
   for(const row of rows){
     if(row.buffer||row.sleep)continue;
     const prep=row.act==='mealOpen'?Math.max(0,...row.who.map(id=>(id===ME.id?ME.prefs:PARTNER)?.buffers?.meal||0)):0;
     const others=rows.filter(x=>x!==row&&(!x.source||x.source!==row.arg)&&x.who.some(id=>row.who.includes(id)));
     const busy=(a,b)=>others.filter(x=>a-prep<x.b&&b>x.a);
     const overlap=busy(row.a,row.b);
     if(!overlap.length)continue;
     const span=row.until-row.a;
     let move='';
     if(row.move&&!row.carry&&!row.allDay&&['taskOpen','mealOpen','eventOpen'].includes(row.act)){
       const floor=Math.max(360,restNow()-base+prep,row.a-360);
       for(let a=Math.floor((row.a-1)/15)*15;a>=floor;a-=15){
         if(a+span>1440||busy(a,a+span).length)continue;
         const idx=proposals.push({row,a,b:a+span})-1;
         move=strip(chip('rfMove','Review '+restRange(a,a+span),String(idx)));break;
       }
       if(!move)move=note('No earlier opening in the previous six hours.')+chip(row.act,'Edit manually',row.arg);
     }
     const label=row.title+' · '+restRange(row.a,row.b);
     if(seen.has(label))continue;seen.add(label);
     clashes.push(card('<b>'+esc(label)+'</b>'+note('Overlaps '+[...new Set(overlap.map(x=>x.title))].join(', '))+move));
   }
   const num=(k,t)=>`<label class="field">${t}<input type="number" min="0" max="180" required id="rf-${k}" value="${buffers[k]||0}"></label>`;
   const missing=people().filter(p=>!confirmed(day,p.id)).map(p=>p.name);
   openSheet(`<h2>Schedule review</h2>${chip("dwResolve","Resolve conflicts")}${strip(...[0,1,2,3,4,5,6].map(i=>chip('dwReview',i?shortDay(isoAdd(todayIso(),i)).slice(0,3):'Today',isoAdd(todayIso(),i))))}
   <b>${esc(longDate(day))}</b>${note('Manual plans stay in place until you save an edit.')}
   ${missing.length?note('Work schedule unconfirmed for '+missing.join(', ')+'. Openings are provisional.'):''}
   ${info.concat(alerts).map(note).join('')}
   ${clashes.join('')||card('No overlaps in timed plans.')}
   ${strip(chip('sleepEdit','Review sleep',day),chip('dayOpen','Open day',day))}
   <form data-act="rfBuffers">${card('<b>My planning time</b>'+note('Minutes to reserve in Schedule review and Our time. Sleep settings supply your commute in each direction.')+num('meal','Before a meal')+num('rest','After returning from work')+submit('Save planning time'))}</form>`);
 }
 form('rfBuffers',async()=>{await profile({buffers:{meal:+val('meal'),rest:+val('rest')}});dwReview(day)});
 ACT.rfMove=el=>{
   const {row,a,b}=proposals[+el.dataset.arg];
   if(!Daily.blocks(day).some(x=>x.arg===row.arg&&x.a===row.a&&x.until===row.until))return dwReview(day);
   call(row.act,row.arg);
   const field=$(({eventOpen:'#evA',mealOpen:'#mlTm',taskOpen:'#tkTm'})[row.act]);
   if(field)field.value=DWRest.hh(a);
   if(row.act==='eventOpen'&&$('#evB'))$('#evB').value=DWRest.hh(b);
 };
 async function dwPrevious(arg){
   try{
     const a=(await api('activity')).items.find(x=>String(x.id)===arg),s=a?.previous;
     if(!s)return toast('Version unavailable');
     const current=D.shift.find(x=>x.id===s.id);
     if(!current||current.version!==s.version){toast('Refresh the schedule first');return}
     openSheet(shiftForm({...s,owner:current.owner}));$('#sheetBody h2').textContent='Previous shift · review before saving';
   }catch(e){toast(e.message)}
 }
 function download(name,bytes,type){
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }
 function dwBackup(){
   openSheet(`<h2>Encrypted backup</h2>${note('Save your visible export and preferences locally. Photos are references only. Surprise Mode is excluded. Keep the passphrase safe. It cannot be recovered.')}
   <form data-act="rfBackup"><label class="field">Passphrase (12+ characters)<input type="password" autocomplete="new-password" minlength="12" required id="rf-pass"></label>
   ${card(submit('Download encrypted file'))}
   ${card('<b>Read an existing backup</b>'+note('Choose your .dwb file above the button. Decrypting downloads plain JSON without changing your household.')+'<input type="file" id="rf-file">'+chip('rfDecrypt','Decrypt to JSON'))}</form>`);
 }
 const magic=new TextEncoder().encode('DWB1');
 async function derive(p,salt){
   const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveKey']);
   return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 form('rfBackup',async()=>{
   const p=val('pass'),salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),owner=ME;
   const data=await api('export');if(data.app!=='DayWeaver'||ME!==owner)throw Error('Export unavailable');
   const bytes=new TextEncoder().encode(JSON.stringify({...data,preferences:owner.prefs}));
   const result=await crypto.subtle.encrypt({name:'AES-GCM',iv},await derive(p,salt),bytes);
   if(ME===owner&&$('#rf-pass')){download('DayWeaver-'+todayIso()+'.dwb',new Blob([magic,salt,iv,result]),'application/octet-stream');$('#rf-pass').value=''}
 });
 ACT.rfDecrypt=async()=>{
   const file=$('#rf-file').files[0];if(!file)return toast('Choose a backup file');
   try{
     const b=new Uint8Array(await file.arrayBuffer());
     if(!magic.every((n,i)=>b[i]===n))throw Error();
     const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(20,32)},await derive(val('pass'),b.slice(4,20)),b.slice(32));
     if(ME&&$('#rf-pass')){download('DayWeaver-recovered.json',data,'application/json');$('#rf-pass').value=''}
   }catch{toast('Check the file and passphrase')}
 };
 function dwUpdates(){
   openSheet(`<h2>Update Center</h2>${card('<b>DayWeaver '+Refine.label+'</b><div class="release-channel">'+Refine.channel+' release</div>'+note('Private votes, rotating themes, interactive weather, partner changes and weekly import recovery.')+'<p class="small" role="status" id="rf-status">Checking services…</p>'+strip(chip('dwAbout','Release history'),chip('openNotifySettings','Version alerts'),chip('rfCheck','Check again'),chip('rfRefresh','Update & reload')))}
   <form data-act="rfReport">${card('<b>Report a problem</b>'+note('Save a report to share manually. It includes the build and connection state. Leave out private details.')+'<textarea id="rf-report" required placeholder="What happened?" aria-label="What happened?"></textarea>'+submit('Save report'))}</form>`);
   ACT.rfCheck();
 }
 // Settings → Advanced (household admin only): builder tools kept out of everyday screens.
 function dwAdvanced(){
   if(!ME.scheduleAdmin)return toast('Only the household admin can open this.');
   openSheet(`<h2>Experiments &amp; cache</h2>${card('<b>Tools</b>'+note('For checking and fixing DayWeaver. Nothing here changes your plans or private data.')+strip(chip('openSync','Sync details'),chip('rfClear','Clear scene cache'),chip('sysAdmin','Developer console'),chip('sysTrace','Delivery audit')))}
   <form data-act="rfLab">${card('<b>Experiments</b>'+box('lab','Show calendar shortcuts on Home',opts().lab)+submit('Save experiment'))}</form>`);
 }
 ACT.rfCheck=async()=>{
   const el=$('#rf-status');
   const [build,online]=await Promise.all([Refine.check(true),api('sync?since='+SEQ).then(()=>true,()=>false)]);
   if(el)el.textContent=(build?build>version?'Build '+build+' available':'Up to date':'Could not verify version')+' · Sync '+(online?'online':'unavailable')+' · '+OUT.length+' pending · '+ISSUES.length+' conflicts';
 };
 ACT.rfRefresh=async()=>{
   if(OUT.length||ISSUES.length||SYNCING)return toast('Finish syncing first');
   try{
     if(!await Refine.check(true))return toast('Reconnect before updating');
     const reg=await navigator.serviceWorker?.getRegistration();if(reg)await reg.update();
     const sw=reg?.installing;
     if(sw)await new Promise((ok,no)=>{sw.addEventListener('statechange',()=>{if(sw.state==='activated')ok();if(sw.state==='redundant')no()});setTimeout(no,15000)});
     if(!OUT.length&&!ISSUES.length)location.reload();
   }catch{toast('Update unavailable. Try again later.')}
 };
 ACT.rfClear=async()=>{
   try{
     for(const k of await caches.keys())if(k.startsWith('dayweave-')){
       const c=await caches.open(k);for(const r of await c.keys())if(new URL(r.url).pathname.startsWith('/dayweave/scenes/'))await c.delete(r);
     }
     toast('Scene cache cleared');
   }catch{toast('Cache unavailable')}
 };
 form('rfLab',async()=>{await profile({studio:{...opts(),lab:on('lab')}});closeSheet()});
 form('rfReport',async()=>download('DayWeaver-report.txt','DayWeaver '+Refine.label+' · '+Refine.channel+' · '+(navigator.onLine?'online':'offline')+'\n'+val('report'),'text/plain'));
 return {dwStudio,dwReview,dwPrivacy,dwBackup,dwPrevious,dwUpdates,dwSounds,dwAdvanced};
})();
