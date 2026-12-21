// Local presentation, import review and account-scoped offline previews.
const DWPlus=(()=>{
 const root=document.documentElement;
 // Use the same household sunrise and sunset as the sky caption.
 function daylight(minute,rise,set){
   const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
   const day=ease((minute-rise+48)/112)*ease((set+52-minute)/118);
   const gold=ease(1-Math.min(Math.abs(minute-rise),Math.abs(minute-set))/85);
   return {day,gold,progress:Math.max(0,Math.min(1,(minute-rise)/Math.max(1,set-rise)))};
 }
 // Calendar position within a season. Blend adjacent months across the boundary.
 function seasonLight(p,iso){
   const [y,m,d]=iso.split('-').map(Number);
   const south=homeNear()?.lat<0;
   const year=((m%12)+(south?6:0)+(d-1)/new Date(y,m,0).getDate())%12;
   const names=['winter','spring','summer','autumn'];
   const automatic=!p.season||p.season==='auto';
   const season=automatic?names[Math.floor(year/3)]:p.season;
   const s=automatic?year/3:names.indexOf(season)+.5;
   root.dataset.season=season;
   const weight=i=>season==='off'?0:Math.max(0,Math.cos((s-i-.5)*Math.PI/2))**2;
   const [cold,bloom,green,amber]=names.map((_,i)=>weight(i));
   root.style.setProperty('--season-tone',season==='off'?'transparent':
     'rgba('+[0,1,2].map(j=>Math.round([131,176,240][j]*cold+[255,161,187][j]*bloom+[154,221,114][j]*green+[255,128,47][j]*amber)).join(',')+',.18)');
   root.style.setProperty('--leaf-hue',(amber*-38+cold*16+green*6)+'deg');
   root.style.setProperty('--leaf-rich',String(1+amber*.32+green*.18-cold*.4));
   root.style.setProperty('--bloom',String(bloom));
   root.style.setProperty('--rust',String(amber));
 }
 function light(p=ME?.prefs){
   if($('#dwSeason')&&$('#sheet.on'))p={...p,season:$('#dwSeason').value,lighting:$('#dwLight').checked};
   if(!p)return;
   const {iso,hour}=dayParts();
   seasonLight(p,iso);
   root.classList.toggle('dw-lit',p.lighting!==false);
   const wx=HH?.near===skyArea&&WXD?.days?.[iso];
   const {day,gold,progress}=daylight(hour*60+new Date().getMinutes(),wx?.sunrise?tmin(wx.sunrise):390,wx?.sunset?tmin(wx.sunset):1080);
   const mix=(a,b,f)=>a.map((v,i)=>v+(b[i]-v)*f);
   const tint=mix(mix([93,114,192],mix([255,238,200],[154,219,255],progress),day),[255,155,93],gold);
   root.style.setProperty('--sunlight','rgb('+tint.map(Math.round).join(' ')+')');
   root.style.setProperty('--solar-bright',(.79+.32*day+.075*gold).toFixed(4));
   root.style.setProperty('--solar-warm',(.24*gold).toFixed(4));
   root.style.setProperty('--solar-x',(10+80*progress)+'%');
 }
 function seasonal(theme){
   return '<div class="season-layer">'+Array.from({length:22},(_,i)=>{
     const city=['tokyo','rooftop'].includes(theme);
     const x=(i*61.803+3)%100,y=city?35+Math.sin(x/11)*9+i%3:8+(i*i*17+i*29)%85;
     return `<i style="left:${x}%;top:${y}%;animation-delay:-${i*.74}s;animation-duration:${5+i%7}s;--dot:${2+i%4}px"></i>`;
   }).join('')+'</div>';
 }
 const dateTime=t=>new Date(t).toLocaleString(undefined,{timeZone:TZ(),month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'});
 async function health(action){
   const owner=ME;
   try{
     const sub=await deviceSub(),registered=sub?await checkPhone(sub):false;
     if(!owner||ME!==owner)return;
     const b=await api('health',action?{action,sub:sub?.toJSON()}:undefined);
     if(owner!==ME)return;
     const wait=b.pending>Date.now(),mins=Math.floor((Date.now()-b.last)/60000);
     openSheet(`<h2>Notification health</h2>${phoneAdvice(sub,registered,b)}
       <section class="glass card"><b>${registered?'Phone connected':registered===undefined?'Phone status unavailable':'Reconnect in notification settings'}</b>
       <p class="small">Last background check<br>${b.last?esc(dateTime(b.last))+' · '+(mins>10?'delayed':Math.max(0,mins)+' min ago'):'Waiting for the first check'}</p>
       <p class="small dim">Close DayWeaver after starting a test. The next background check after 60 seconds sends it, even in quiet hours. It may take several minutes.</p>
       ${ME.scheduleAdmin?'<button type="button" class="btn ghost" data-act="sysTrace">Delivery audit</button>':''}
       ${b.pending?`<p>${wait?'Test due':'Waiting for a check since'} ${esc(dateTime(b.pending))}</p><button class="btn ghost" data-act="dwCancelTest">Cancel test</button>`:registered?'<button class="btn" data-act="dwLaterTest">Start 60-second test</button>':''}</section>
       <section class="glass card"><h3>Upcoming checks</h3><p class="tiny dim">Next three days · household time. Quiet hours can silence phone alerts.</p>
       ${b.upcoming.map(r=>`<p class="small"><b>${esc(shortDay(r.date))} · ${tfmt(r.min)}</b><br>${esc(r.label)}</p>`).join('')||'No scheduled checks to show.'}</section>
       <section class="glass card"><h3>Delivery attempts</h3><p class="tiny dim">Includes your other devices. Acceptance confirms the provider received it. Your phone may still silence it.</p>
       ${b.history.map(x=>`<p class="small">${esc(x.result)}<br><span class="dim tiny">${esc(dateTime(x.at))}</span></p>`).join('')||'No attempts recorded yet.'}</section>
       ${Refine.strip(Refine.chip('dwHealth','Refresh'),Refine.chip('openNotifySettings','Notification settings'))}`);
   }catch(e){toast(e.message)}
 }
 function overlay(){
   for(const {path,body:b,at} of OUT){
     const k=b.kind,x=b.item;
     if(path==='save'&&D[k]&&x?.id){
       const old=D[k].find(y=>y.id===x.id);
       if(!old||old.pending||old.version<=(x.version||0))upsert(k,{...old,...x,owner:old?.owner||x.scheduleFor||ME.id,version:(x.version||0)+1,pending:true,updated:at});
     }
     if(path==='remove'&&D[k])D[k]=D[k].filter(y=>y.id!==b.id);
     if(path==='bulk-shifts')b.shifts.forEach((s,i)=>{
       const owner=b.scheduleFor||ME.id;
       if(!shiftsOn(s.date,owner).some(y=>same(y,s)))upsert('shift',{...s,id:'waiting-'+b.op+'-'+i,owner,pending:true,version:0});
     });
     if(path==='subtask'){
       const task=D.task.find(y=>y.id===b.id),sub=task?.subtasks?.find(y=>y.id===b.sub);
       if(sub)sub.done=!!b.done;
     }
     if(path==='fav'||path==='note-pin'){
       const row=(path==='fav'?[...D.recipe,...D.dateidea]:D.note).find(y=>y.id===b.id);
       const key=path==='fav'?'favs':'pins';
       if(row){
         const ids=new Set(row[key]||[]);
         if(b.on)ids.add(ME.id);else ids.delete(ME.id);
         row[key]=[...ids];
       }
     }
     if(path==='tick'){
       const g=D.gitem.find(y=>y.id===b.id);
       if(g){g.done=!!b.done;g.pending=true}
     }
     if(path==='task-done'){const t=D.task.find(y=>y.id===b.id);if(t)t._hold=true}
     if(path==='pet-fed'){
       const p=D.pet.find(y=>y.id===b.id);
       if(p&&!p.fed?.some(f=>f.at===b.fedAt||b.slot&&f.slot===b.slot))p.fed=[...(p.fed||[]),{at:b.fedAt,slot:b.slot,by:ME.id,pending:true}];
     }
   }
 }
 const same=(x,y)=>x.status===y.status&&(x.status==='off'||x.start===y.start&&x.end===y.end);
 function impact(d,uid,exclude){
   if(!d.start||!d.end||d.status==='off')return [];
   const start=hm2m(d.start),end=hm2m(d.end)+(d.end<=d.start?1440:0),out=[];
   for(const [kind,rows] of [['event',D.event],['meal',D.meal],['plan',D.plan],['shift',D.shift]]){
     for(const x of rows){
       const delta=(Date.parse(x.date)-Date.parse(d.date))/60000;
       if(!Number.isFinite(delta)||Math.abs(delta)>1440||x.status==='cancelled'||x.status==='done')continue;
       if(kind==='shift'&&(x.id===exclude||x.owner!==uid||same(x,d)&&!delta))continue;
       if(kind==='meal'&&x.who?.length&&!x.who.includes(uid))continue;
       if(kind==='event'&&x.owner!==uid&&x.visibility==='private')continue;
       const t=x.start||x.time,label=x.busy?'Busy':x.title||x.name||'Existing shift';
       if(!t||x.allDay){if(delta===0&&kind!=='shift')out.push('Check timing · '+label);continue}
       const a=delta+hm2m(t),b=x.end?delta+hm2m(x.end)+(x.end<=t?1440:0):a+(x.duration||30);
       if(a<end&&start<b)out.push('Overlap · '+label+' at '+tfmt(hm2m(t)));
     }
   }
   return out;
 }
 function row(i){
   const get=k=>document.querySelector('[data-'+k+'="'+i+'"]')?.value;
   const d=IMP[i],status=get('ist')||d.status;
   return {date:d.date,status,start:status==='off'?'':get('isa')??d.start,end:status==='off'?'':get('isb')??d.end,workplace:get('isw')||''};
 }
 function compare(reset=false){
   const list=$('#dwCompare');if(!list)return;
   const uid=scheduleMember(),dates=IMP.map(x=>x.date).sort(),seen=new Set(dates);
   const missing=D.shift.filter(s=>s.owner===uid&&s.status==='scheduled'&&s.date>dates[0]&&s.date<dates.at(-1)&&!seen.has(s.date));
   list.innerHTML=missing.length?'<b>Possibly removed</b><p class="tiny">A screenshot can miss a day. These shifts stay until you edit them in Calendar.</p>'+missing.map(s=>esc(s.date+' · '+shiftText(s))).join('<br>'):'';
   list.hidden=!missing.length;
   for(const c of document.querySelectorAll('[data-imp]')){
     const i=c.dataset.imp,d=row(i),have=shiftsOn(d.date,uid),match=have.some(s=>same(s,d)),box=$('#diff'+i);
     if(!box)continue;
     if(reset||c.disabled!==match)c.checked=!have.length;
     c.disabled=match;
     const previous=!reset&&box.querySelector('select')?.selectedOptions[0];
     const selected=previous&&have.find(s=>s.id===previous.value&&s.version===+previous.dataset.version);
     const before=have.map(shiftText).join(', ');
     const label=match?'Already saved':!have.length?'New entry':d.status==='off'?'Shift removed · now off':'Changed · '+before+' → '+shiftText(d);
     box.innerHTML=`<b>${esc(label)}</b>${match?'':impact(d,uid,selected?.id).map(t=>'<div>'+esc(t)+'</div>').join('')}
       ${!match&&have.length?`<label class="field">If checked<select data-replace="${i}"><option value="">Add separately</option>${have.filter(s=>!s.pending).map(s=>`<option ${selected?.id===s.id?'selected':''} data-version="${s.version}" value="${esc(s.id)}">Replace ${esc(shiftText(s))}</option>`).join('')}</select></label>`:''}`;
   }
 }
 async function apply(pick,uid){
   const changes=[],add=[],ids=new Set();
   let j=0;
   for(const c of document.querySelectorAll('[data-imp]:checked:not(:disabled)')){
     const d=pick[j++],opt=document.querySelector('[data-replace="'+c.dataset.imp+'"]')?.selectedOptions[0];
     if(!opt?.value){add.push(d);continue}
     const old=D.shift.find(s=>s.id===opt.value&&s.owner===uid&&s.date===d.date);
     if(!old||old.version!==+opt.dataset.version||ids.has(old.id))throw Error('Check your replacements. A shift changed or was selected twice.');
     ids.add(old.id);changes.push({...old,...d,workplace:d.workplace||old.workplace,scheduleFor:uid});
   }
   if(changes.length&&!confirm('Replace '+changes.length+' existing shift(s) for '+nameOf(uid)+'? Weekly rollback covers new additions only.'))return;
   let queued=false;
   for(const item of changes){
     const r=await api('save',{kind:'shift',item});
     if(r.item)upsert('shift',r.item);queued||=!!r.queued;
   }
   const r=add.length?await api('bulk-shifts',{shifts:add,scheduleFor:uid}):{};
   queued||=!!r.queued;
   if(!queued)await loadData(['shift']);
   overlay();saveSnap();closeSheet();refresh();
   toast(queued?'Saved on this phone · waiting to sync':(r.added||0)+' added · '+changes.length+' updated · '+(r.skipped||0)+' skipped');
 }
 function install(){
   Object.assign(ACT,{dwHealth:()=>health(),dwLaterTest:()=>health('test'),dwCancelTest:()=>health('cancel')});
   setInterval(()=>{if(ME&&!document.hidden)light()},60000);
   document.addEventListener('visibilitychange',()=>{if(ME&&!document.hidden)light()});
   document.addEventListener('change',e=>{
     if(e.target.matches('#dwSeason,#dwLight'))light();
     if(e.target.matches('[data-isa],[data-isb],[data-ist]'))compare();
     if(e.target.matches('[data-replace]')){
       const i=e.target.dataset.replace;
       if(e.target.value)document.querySelector('[data-imp="'+i+'"]').checked=true;
       compare();
     }
   });
 }
 return {light,seasonal,compare,apply,overlay,install};
})();
