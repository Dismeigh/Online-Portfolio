'use strict';
// DayWeaver Fitness: one member's private meal, macro and workout tracker (lib/dayweave-fit.js). It only appears when
// `me` says fitness: true, which the server sends to that one member. Its records never enter D, the offline copy,
// Weaver, search, history or the bell: they're loaded here, on open, and kept in memory only.
// Looks: only theme variables and the shared classes (glass, card, seg, chip, btn, field), so every theme carries it.
const Fitness=(()=>{
 Object.assign(P,{dumbbell:'<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>'});
 const KINDS=['fitday','fitlift','fitfood','fitroutine','fitplan','fitphoto'];
 const SLOTS=[['breakfast','Breakfast'],['lunch','Lunch'],['dinner','Dinner'],['snack','Snacks']];
 let F=null,tab='today',day='',draft=null,imp=null,lift=null,liftT=null,rest=null,coach=null,loading=null,gym=null,hidden=new Set();
 const on=()=>ME?.fitness===true;
 const r0=n=>Math.round(Number(n)||0), r1=n=>Math.round((Number(n)||0)*10)/10;
 const fmt=n=>r0(n).toLocaleString();
 const unit=()=>F?.plan?.unit||'lb';
 const step=()=>unit()==='kg'?2.5:5;
 const dayOf=iso=>F.day.find(d=>d.date===iso);
 const total=foods=>(foods||[]).reduce((a,x)=>{const q=x.qty||1;a.kcal+=x.kcal*q;a.p+=x.p*q;a.c+=x.c*q;a.f+=x.f*q;return a},{kcal:0,p:0,c:0,f:0});
 const e1rm=s=>s.w>0&&s.r>0?s.w*(1+Math.min(s.r,12)/30):0;
 const label=iso=>iso===todayIso()?'Today':iso===isoAdd(todayIso(),-1)?'Yesterday':longDate(iso);

 // ---------- data ----------
 async function load(force){
   if(F&&F.owner!==ME?.id){F=null;lift=null;draft=null;coach=null;stopRest()}  // another account on this phone starts clean
   if(F&&!force)return F;
   if(loading)return loading;
   loading=(async()=>{
     const who=ME.id;
     try{await store.flush()}catch{}
     let r;
     try{r=await api('data?kinds='+KINDS.join(',')+'&from=0000-01-01&to=9999-12-31')}
     catch(x){  // no signal: the encrypted copy on this phone, plus anything logged since
       const c=await store.read(who);if(!c)throw x;
       F={...c,owner:who,offline:true};await store.replay(F);return F;
     }
     if(ME?.id!==who)throw Error('Account changed');
     F={owner:who,day:r.fitday||[],lift:r.fitlift||[],food:r.fitfood||[],routine:r.fitroutine||[],plan:(r.fitplan||[])[0]||null,photo:r.fitphoto||[]};
     await store.replay(F);store.keep(F);
     return F;
   })();
   try{return await loading}finally{loading=null}
 }
 const list={fitday:'day',fitlift:'lift',fitfood:'food',fitroutine:'routine',fitphoto:'photo'};
 async function put(kind,item){
   if(!item.id)item={...item,id:newId()};
   if(F.offline||!navigator.onLine)return store.save(kind,item);
   try{
     const r=await api('save',{kind,item});
     if(kind==='fitplan')F.plan=r.item;
     else{const a=F[list[kind]],i=a.findIndex(x=>x.id===r.item.id);if(i>=0)a[i]=r.item;else a.push(r.item)}
     return r.item;
   }catch(x){
     if(x.status===409&&x.data?.current){  // changed on another of your devices: take theirs, then try once more
       const cur=x.data.current;
       if(kind==='fitday'&&item.foods){const have=new Set((cur.foods||[]).map(f=>f.id));return put(kind,{...cur,foods:[...(cur.foods||[]),...item.foods.filter(f=>!have.has(f.id))],weight:item.weight??cur.weight})}
       if(kind==='fitplan')return put(kind,{...item,id:cur.id,version:cur.version});
       const a=F[list[kind]];if(a){const i=a.findIndex(y=>y.id===cur.id);if(i>=0)a[i]=cur;else a.push(cur)}
     }
     if(x.offline)return store.save(kind,item);
     toast(x.message);return null;
   }
 }
 async function drop(kind,id){
   const gone=()=>{F[list[kind]]=F[list[kind]].filter(x=>x.id!==id);store.keep(F);return true};
   if(kind!=='fitphoto'&&(F.offline||!navigator.onLine)){await store.queue({op:'remove',kind,id});return gone()}
   try{await api('remove',{id,kind});return gone()}catch(x){if(x.offline&&kind!=='fitphoto'){await store.queue({op:'remove',kind,id});return gone()}toast(x.message);return false}
 }
 // ---------- offline: an encrypted copy of the last 8 weeks, and changes made without signal ----------
 // IndexedDB "dw-fit", one key per account: data:<id> and queue:<id>, each AES-GCM encrypted with a key made on this
 // phone that can't be exported (key:<id>). Wiped on sign-out. Photos are never kept here.
 const store=(()=>{
   let dbp=null;
   const db=()=>dbp||(dbp=new Promise((ok,no)=>{const r=indexedDB.open('dw-fit',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}));
   const kv=async(mode,f)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction('kv',mode),q=f(t.objectStore('kv'));t.oncomplete=()=>ok(q?.result);t.onerror=()=>no(t.error)})};
   async function key(id){let k=await kv('readonly',s=>s.get('key:'+id));if(!k){k=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);await kv('readwrite',s=>s.put(k,'key:'+id))}return k}
   async function seal(id,v){const iv=crypto.getRandomValues(new Uint8Array(12));return {iv,ct:await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(id),new TextEncoder().encode(JSON.stringify(v)))}}
   async function unseal(id,r){if(!r)return null;try{return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv},await key(id),r.ct)))}catch{return null}}
   const get=async(id,name)=>unseal(id,await kv('readonly',s=>s.get(name+':'+id)).catch(()=>null));
   const set=async(id,name,v)=>{try{const r=await seal(id,v);await kv('readwrite',s=>s.put(r,name+':'+id))}catch{}};
   let keepT;
   function keep(f){clearTimeout(keepT);const id=f.owner;keepT=setTimeout(()=>{const from=isoAdd(todayIso(),-56);set(id,'data',{day:f.day.filter(d=>d.date>=from),lift:f.lift.filter(l=>l.date>=from),food:f.food,routine:f.routine,plan:f.plan,photo:[]})},300)}
   async function queue(op){
     const id=ME.id,q=(await get(id,'queue'))||[],at=q.findIndex(x=>x.kind===op.kind&&(x.item?.id||x.id)===(op.item?.id||op.id));
     if(at>=0){if(q[at].known)op.known=q[at].known;q.splice(at,1)}q.push(op);await set(id,'queue',q);if(F)F.queued=q.length;return q.length;
   }
   async function save(kind,item){
     const before=kind==='fitday'?F.day.find(d=>d.id===item.id||d.date===item.date):null;
     const local={...item,kind,owner:ME.id,version:(item.version||0),local:true};
     if(kind==='fitplan')F.plan=local;else{const a=F[list[kind]],i=a.findIndex(x=>x.id===item.id);if(i>=0)a[i]=local;else a.push(local)}
     const n=await queue({op:'save',kind,item,...(before?{known:(before.foods||[]).map(f=>f.id)}:{})});keep(F);
     if(n===1||!F.told){F.told=true;toast('Saved on this phone. It syncs when you’re back online.')}
     return local;
   }
   // changes not sent yet, laid over what the server or the copy says
   async function replay(f){
     const q=(await get(f.owner,'queue'))||[];f.queued=q.length;
     for(const o of q){const a=o.kind==='fitplan'?null:f[list[o.kind]];
       if(o.op==='remove'){if(a)f[list[o.kind]]=a.filter(x=>x.id!==o.id);continue}
       if(o.kind==='fitplan'){f.plan={...(f.plan||{}),...o.item,local:true};continue}
       const i=a.findIndex(x=>x.id===o.item.id||(o.kind==='fitday'&&x.date===o.item.date));if(i>=0)a[i]={...a[i],...o.item,local:true};else a.push({...o.item,local:true})}
   }
   let flushing=false;
   async function flush(){
     if(flushing||!ME||!navigator.onLine)return;const id=ME.id,q=(await get(id,'queue'))||[];if(!q.length)return;flushing=true;
     try{
       const r=await api('data?kinds='+KINDS.join(',')+'&from=0000-01-01&to=9999-12-31');let left=[];
       for(let i=0;i<q.length;i++){
         const o=q[i];
         try{
           if(o.op==='remove'){await api('remove',{id:o.id,kind:o.kind});continue}
           let it={...o.item};const now=(r[o.kind]||[]);
           if(o.kind==='fitplan'){const cur=now[0];if(cur)it={...it,id:cur.id,version:cur.version};else delete it.version}
           else if(o.kind==='fitday'){  // keep foods added on another device; drop the ones deleted here
             const cur=now.find(x=>x.date===it.date);
             if(cur){const mine=new Set((it.foods||[]).map(f=>f.id)),known=new Set(o.known||[]);it={...it,id:cur.id,version:cur.version,foods:[...(it.foods||[]),...(cur.foods||[]).filter(f=>!mine.has(f.id)&&!known.has(f.id))],weight:it.weight??cur.weight}}
             else delete it.version}
           else{const cur=now.find(x=>x.id===it.id);if(cur)it.version=cur.version;else delete it.version}
           await api('save',{kind:o.kind,item:it});
         }catch(x){if(x.offline){left=q.slice(i);break}}  // the server refusing one change drops it; no signal keeps the rest waiting
       }
       await set(id,'queue',left);
       if(!left.length)toast('Fitness synced');
     }catch{}finally{flushing=false}
   }
   async function wipe(id){try{await kv('readwrite',s=>{for(const n of ['data','queue','key'])s.delete(n+':'+id)})}catch{}}
   async function pending(id){return ((await get(id,'queue'))||[]).length}
   addEventListener('online',()=>{if(F&&ME?.fitness===true)flush().then(()=>{if($('#sheet.on .fit')&&F){F=null;ACT.openFit()}})});
   return {read:id=>get(id,'data'),keep,save,queue,replay,flush,wipe,pending};
 })();
 async function saveDay(iso,change){
   const d=dayOf(iso)||{date:iso,foods:[]};
   const next=change({...d,foods:[...(d.foods||[])]});
   return put('fitday',next);
 }
 const fid=()=>newId().slice(0,12);
 async function addFood(x,iso=day){
   const food={id:fid(),name:x.name,kcal:r0(x.kcal),p:r1(x.p),c:r1(x.c),f:r1(x.f),qty:Number(x.qty)||1,serving:x.serving||'',slot:x.slot||slotNow(),src:x.src||'manual',recipeId:x.recipeId||'',mealId:x.mealId||'',at:Date.now()};
   const ok=await saveDay(iso,d=>{d.foods.push(food);return d});
   if(ok&&x.savedId){const s=F.food.find(y=>y.id===x.savedId);if(s)put('fitfood',{...s,uses:(s.uses||0)+1})}
   return ok;
 }
 function slotNow(){const h=new Date().getHours();return h<10?'breakfast':h<15?'lunch':h<21?'dinner':'snack'}

 // ---------- targets ----------
 // A starting point for building muscle; every number is editable
 function suggest(weight,u,goal){
   const lb=u==='kg'?weight*2.2046:weight; if(!(lb>60))return null;
   const maint=lb*15, kcal=Math.round((goal==='cut'?maint-450:goal==='maintain'?maint:maint+300)/10)*10;
   const p=Math.round(lb*(goal==='cut'?1:0.85)), f=Math.round(lb*0.35), c=Math.max(50,Math.round((kcal-p*4-f*9)/4));
   return {kcal,p,c,f};
 }
 // ---------- targets from your goal ----------
 const ftIn=cm=>{const t=Math.round(cm/2.54);return [Math.floor(t/12),t%12]};
 function setupHtml(over){
   const pl={...(F.plan||{unit:'lb',pace:'lean',sex:'m',auto:true}),...(over||{})},u=pl.unit||'lb',[ft,inch]=pl.height?ftIn(pl.height):['',''];
   const seg=(id,v,opts)=>`<div class="seg" role="radiogroup" aria-label="${id}">${opts.map(([k,n])=>`<button type="button" role="radio" aria-checked="${v===k}" class="${v===k?'on':''}" data-act="fitSeg" data-arg="${id}|${k}">${n}</button>`).join('')}</div><input type="hidden" id="${id}" value="${esc(v)}">`;
   return `<p class="dim small">Tell it where you are and where you’re going. It works out calories and macros, and keeps them on track.</p>
   <form class="glass fit-card" data-act="fitPlanSave">
   <div class="fit-two"><div class="field"><label for="fpW">Current weight</label><input id="fpW" type="number" inputmode="decimal" step="any" min="40" max="900" value="${esc(latestWeight()||'')}" required data-act="fitCalc"></div>
   <div class="field"><label for="fpG">Goal weight</label><input id="fpG" type="number" inputmode="decimal" step="any" min="40" max="900" value="${esc(pl.goalW||'')}" required data-act="fitCalc"></div></div>
   ${seg('fpU',u,[['lb','lb'],['kg','kg']])}
   <div class="fit-two">${u==='kg'?`<div class="field"><label for="fpH">Height (cm)</label><input id="fpH" type="number" inputmode="numeric" min="100" max="250" value="${esc(pl.height?Math.round(pl.height):'')}" data-act="fitCalc"></div>`:`<div class="field"><label for="fpFt">Height</label><div class="fit-two"><input id="fpFt" type="number" inputmode="numeric" min="3" max="8" placeholder="ft" aria-label="Feet" value="${esc(ft)}" data-act="fitCalc"><input id="fpIn" type="number" inputmode="numeric" min="0" max="11" placeholder="in" aria-label="Inches" value="${esc(inch)}" data-act="fitCalc"></div></div>`}
   <div class="field"><label for="fpA">Age</label><input id="fpA" type="number" inputmode="numeric" min="13" max="100" value="${esc(pl.age||'')}" data-act="fitCalc"></div></div>
   <label class="small dim" style="display:block;margin:0 2px 6px;font-weight:600">Body</label>${seg('fpS',pl.sex||'m',[['m','Male'],['f','Female']])}
   <label class="small dim" style="display:block;margin:0 2px 6px;font-weight:600">Pace</label>${seg('fpP',pl.pace||'lean',[['lean','Lean'],['steady','Steady'],['date','By a date']])}
   <div class="field" id="fpByRow" ${pl.pace==='date'?'':'hidden'}><label for="fpBy">Reach it by</label><input id="fpBy" type="date" value="${esc(pl.by||'')}" min="${todayIso()}" data-act="fitCalc"></div>
   <div id="fpOut" class="fit-plan-out" aria-live="polite"></div>
   <label class="row small" style="gap:10px;margin:12px 0"><input type="checkbox" id="fpAuto" ${pl.auto!==false?'checked':''}> Adjust my targets each week from how my weight actually moves</label>
   <details class="dw-fold"><summary class="small">Set the numbers myself</summary><p class="dim tiny">Typing here turns weekly adjusting off.</p>
   <div class="fit-two">${[['kcal','Calories'],['p','Protein (g)'],['c','Carbs (g)'],['f','Fat (g)']].map(([k,n])=>`<div class="field"><label for="fp_${k}">${n}</label><input id="fp_${k}" type="number" inputmode="numeric" min="0" max="9000" value="${esc(pl[k]??'')}" data-act="fitManualNum"></div>`).join('')}</div>
</details>
   <button class="btn" style="margin-top:12px">Save targets</button></form>
   ${F.plan?'<button type="button" class="btn ghost" style="margin-top:10px" data-act="fitTab" data-arg="progress">Cancel</button>':''}`;
 }
 // the plan as the form says it, with today's weight counted as a weigh-in
 function formPlan(){
   const v=id=>$('#'+id)?.value, n=id=>Number(v(id))||0, u=v('fpU')||'lb';
   const height=u==='kg'?n('fpH'):(n('fpFt')*12+n('fpIn'))*2.54;
   return {...(F.plan||{}),unit:u,goalW:n('fpG')||null,height:height||null,age:n('fpA')||null,sex:v('fpS'),pace:v('fpP'),by:v('fpP')==='date'?v('fpBy'):'',auto:$('#fpAuto')?.checked!==false};
 }
 function formDays(){const w=Number($('#fpW')?.value);const rest=F.day.filter(d=>d.date!==todayIso()),t=dayOf(todayIso());return w?[...rest,{...(t||{date:todayIso(),foods:[]}),weight:w}]:F.day}
 function calc(){
   const out=$('#fpOut');if(!out)return null;
   const p=formPlan(),t=p.goalW?FitMath.targets(p,formDays(),todayIso(),burns()):null;
   if(!t){out.innerHTML='<p class="dim tiny">Enter your current and goal weight to see your targets.</p>';return null}
   if(!$('#fpAuto')||$('#fpAuto').checked)for(const k of ['kcal','p','c','f'])if($('#fp_'+k))$('#fp_'+k).value=t[k];
   const u=p.unit,src={measured:'measured from your log and weigh-ins',activity:'from your body and Apple Health activity',estimate:'estimated from your height, age and weight',rough:'a rough estimate; add height and age for a better one'}[t.src]||'';
   out.innerHTML=`<div class="fit-plan-hero"><b>${fmt(t.kcal)}</b><span class="dim small">calories a day</span></div>
     <div class="fit-macros"><span><b>${t.p} g</b> protein</span><span><b>${t.c} g</b> carbs</span><span><b>${t.f} g</b> fat</span></div>
     <p class="small" style="margin:8px 0 0">${t.dir==='maintain'?`You’re at your goal: this holds you there.`:`${t.dir==='gain'?'Gaining':'Losing'} about ${r1(t.wk)} ${u} a week: around <b>${t.weeks} week${t.weeks===1?'':'s'}</b> to ${esc(r1(t.goal))} ${u}.`} You burn about ${fmt(t.maint)} on a day without a workout (${src}); workouts you log are added on the day.</p>
     ${t.warn.map(w=>`<p class="small fit-warn">${esc(w)}</p>`).join('')}`;
   return t;
 }
 const latestWeight=()=>[...F.day].filter(d=>d.weight).sort((a,b)=>b.date.localeCompare(a.date))[0]?.weight||'';
 const target=iso=>{const p=F.plan;if(!p)return null;const b=burnOn(iso);return {...p,kcal:p.kcal+b,burn:b,trained:b>0}};
 // ---------- weekly coach report ----------
 // Worked out on the phone from your own records; the coach's paragraph (AI) only gets these numbers.
 function weekReport(){
   const t=todayIso(),from=isoAdd(t,-6),pf=isoAdd(t,-13),p=F.plan,days=F.day.filter(d=>d.date>=from&&d.date<=t),logged=days.filter(d=>(d.foods||[]).length);
   const tot=logged.map(d=>({d,...total(d.foods),g:target(d.date)}));
   const avg=k=>tot.length?Math.round(tot.reduce((a,x)=>a+x[k],0)/tot.length):0;
   const avgT=k=>tot.length?Math.round(tot.reduce((a,x)=>a+(x.g?.[k]||0),0)/tot.length):p?.[k]||0;
   const pDays=tot.filter(x=>x.g&&x.p>=x.g.p*0.9).length,kOk=tot.filter(x=>x.g&&Math.abs(x.kcal-x.g.kcal)<=x.g.kcal*0.1).length;
   const wAvg=(a,b)=>{const w=F.day.filter(d=>d.weight&&d.date>=a&&d.date<=b);return w.length?w.reduce((s,d)=>s+d.weight,0)/w.length:null};
   const w1=wAvg(pf,isoAdd(from,-1)),w2=wAvg(from,t),dw=w1!==null&&w2!==null?Math.round((w2-w1)*10)/10:null;
   const plan=p?.goalW?FitMath.targets(p,F.day,t,burns()):null,pace=plan?(plan.dir==='gain'?1:plan.dir==='lose'?-1:0)*plan.wk:null;
   const lifts=F.lift.filter(l=>l.done&&l.date>=from&&l.date<=t),sets=lifts.reduce((a,l)=>a+l.exercises.reduce((b,e)=>b+e.sets.filter(s=>s.done).length,0),0);
   const prs=[...new Set(lifts.flatMap(l=>l.exercises.filter(e=>{const b=best(e.name,l.date);return b&&Math.max(0,...e.sets.map(e1rm))>b+0.01}).map(e=>e.name)))];
   const ms=muscleSets(),low=Object.entries(ms).filter(([,v])=>v<10).sort((a,b)=>a[1]-b[1]).map(([k])=>k),st=stalls();
   const wg=wGoal(),wDays=days.filter(d=>(d.water||0)>=wg*0.9).length,supps=(p?.supps||[]).map(x=>({name:x.name,days:days.filter(d=>(d.took||[]).includes(x.name)).length}));
   const burn=Math.round(lifts.reduce((a,l)=>a+(l.kcal||liftBurn(l)),0)/7);
   const stats={from,to:t,logged:logged.length,kcal:avg('kcal'),kcalTarget:avgT('kcal'),kcalDays:kOk,protein:avg('p'),proteinTarget:avgT('p'),proteinDays:pDays,weightChange:dw,plannedChange:pace===null?null:Math.round(pace*10)/10,unit:unit(),workouts:lifts.length,sets,prs:prs.slice(0,5),stalled:st,lowMuscles:low.slice(0,4),waterDays:wDays,supplements:supps,workoutCal:burn,goal:plan?.dir||p?.goal||''};
   // wins, slips and the three most useful changes
   const wins=[],slips=[],next=[];
   if(stats.logged>=6)wins.push(`Logged food ${stats.logged} of 7 days.`);else slips.push(`Food logged on ${stats.logged} of 7 days.`);
   if(stats.proteinDays>=5)wins.push(`Protein on target ${stats.proteinDays} days (avg ${stats.protein} g).`);else if(stats.logged)slips.push(`Protein hit on ${stats.proteinDays} days (avg ${stats.protein} of ${stats.proteinTarget} g).`);
   if(dw!==null&&pace!==null){const off=pace?dw/pace:0;if(pace&&off>=0.5&&off<=1.6)wins.push(`Weight ${dw>=0?'+':''}${dw} ${unit()}: right on pace.`);else if(pace)slips.push(`Weight ${dw>=0?'+':''}${dw} ${unit()} against a planned ${pace>0?'+':''}${stats.plannedChange}.`)}
   if(prs.length)wins.push(`New bests: ${prs.join(', ')}.`);
   if(lifts.length>=3)wins.push(`${lifts.length} workouts, ${sets} sets.`);else slips.push(`${lifts.length} workout${lifts.length===1?'':'s'} this week.`);
   const steady=supps.filter(x=>x.days>=6);if(steady.length)wins.push(`${steady.map(x=>x.name).join(', ')} every day or nearly.`);
   const missed=supps.filter(x=>x.days<5);if(missed.length)slips.push(`${missed.map(x=>`${x.name} ${x.days}/7`).join(', ')}.`);
   if(wDays>=5)wins.push(`Water goal on ${wDays} days.`);else if(days.some(d=>d.water))slips.push(`Water goal on ${wDays} days.`);
   const topP=[...F.food].filter(f=>f.p>=20).sort((a,b)=>b.p-a.p||(b.uses||0)-(a.uses||0))[0];
   if(stats.logged<5)next.push('Log at least 5 days, even roughly. The targets learn from it, and it’s the habit that makes the rest work.');
   if(stats.logged&&stats.proteinDays<5)next.push(`Close the protein gap on 2 more days: ${topP?`a serving of ${topP.name} adds ${Math.round(topP.p)} g`:'a shake or Greek yogurt at your lightest meal adds 20–40 g'}.`);
   if(dw!==null&&pace){const off=dw/pace;if(off<0.5)next.push(p?.auto!==false?`Weight moved slower than planned. Weekly adjusting will ${pace>0?'raise':'lower'} calories; aim to land within 100 of the new target most days.`:`${pace>0?'Add':'Cut'} about 150 calories a day; weight moved slower than planned.`);else if(off>1.6)next.push(`Weight moved faster than planned. ${pace>0?'Trim':'Add back'} about 150 calories a day to keep it ${pace>0?'lean':'sustainable'}.`)}
   if(st.length)next.push(`${st[0]} has stalled: tap “Plan a deload” in Train, then build back up.`);
   if(low.length&&lifts.length)next.push(`Add 3–4 sets for ${low.slice(0,2).join(' and ')}; they got the least work this week.`);
   if(lifts.length<2)next.push('Get 3 workouts in. Put them on the calendar like shifts.');
   if(missed.length)next.push(`Set your ${missed[0].name} next to something you do every day, like your morning coffee.`);
   if(!next.length)next.push('Keep it exactly like this. Same plan next week, and try one more rep on your first lift.');
   return {stats,wins,slips,next:next.slice(0,3)};
 }
 let take=null;
 function reportHtml(){
   const r=weekReport(),s=r.stats,f=d=>new Date(d+'T12:00:00Z').toLocaleDateString(undefined,{timeZone:'UTC',month:'short',day:'numeric'});
   const tile=(k,v,sub)=>`<div class="fit-tile2"><span class="dim tiny">${k}</span><b>${v}</b><span class="dim tiny">${sub}</span></div>`;
   return `<p class="dim small">${esc(f(s.from))} – ${esc(f(s.to))}</p>
   <div class="fit-tiles2">${tile('Calories',s.logged?fmt(s.kcal):'—',`avg · target ${fmt(s.kcalTarget)}`)}${tile('Protein',s.logged?s.protein+' g':'—',`avg · target ${s.proteinTarget} g`)}${tile('Weight',s.weightChange===null?'—':`${s.weightChange>=0?'+':''}${s.weightChange}`,s.plannedChange===null?unit()+' this week':`${unit()} · planned ${s.plannedChange>=0?'+':''}${s.plannedChange}`)}${tile('Training',`${s.workouts}`,`workouts · ${s.sets} sets${s.workoutCal?` · ~${fmt(s.workoutCal)} cal/day`:''}`)}</div>
   ${r.wins.length?`<section class="glass fit-card"><h3>Went well</h3><ul class="fit-list ok">${r.wins.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></section>`:''}
   ${r.slips.length?`<section class="glass fit-card"><h3>Slipped</h3><ul class="fit-list">${r.slips.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></section>`:''}
   <section class="glass fit-card fit-next"><h3>Next week</h3><ol class="fit-list">${r.next.map(x=>`<li>${esc(x)}</li>`).join('')}</ol></section>
   <section class="glass fit-card"><h3>Coach’s take</h3><div id="fitTake" class="small" role="status">${take?esc(take):'<span class="dim">A short read on the whole week from the AI coach, using only the numbers above.</span>'}</div><button type="button" class="btn ghost" style="margin-top:10px" data-act="fitTake">${take?'Ask again':'Get the coach’s take'}</button></section>
   <button type="button" class="btn ghost" data-act="fitTab" data-arg="progress">Back</button>`;
 }
 ACT.fitReport=()=>show('Weekly report',reportHtml(),'report');
 ACT.fitTake=async el=>{el.disabled=true;const box=$('#fitTake');if(box)box.textContent='Reading your week…';
   try{const r=weekReport(),j=await api('fit-coach',{stats:r.stats,next:r.next});take=j.text;if(box)box.textContent=take;el.textContent='Ask again'}
   catch(x){if(box)box.textContent=x.offline?'The coach needs a connection. Everything above works offline.':x.message}el.disabled=false};
 // ---------- water and supplements ----------
 const wUnit=()=>unit()==='kg'?'ml':'oz',wGoal=()=>F.plan?.waterGoal||(unit()==='kg'?3000:100),wSteps=()=>unit()==='kg'?[250,500]:[8,16];
 function streak(name){let n=0,d=todayIso();if(!(dayOf(d)?.took||[]).includes(name))d=isoAdd(d,-1);while((dayOf(d)?.took||[]).includes(name)){n++;d=isoAdd(d,-1)}return n}
 function dailyHtml(d){
   const supps=F.plan?.supps||[],took=d?.took||[],w=d?.water||0,g=wGoal();
   return `<section class="glass fit-card fit-daily"><div class="spread"><h3 style="margin:0">Water and supplements</h3><button type="button" class="tag" data-act="fitSuppEdit">Edit</button></div>
   <div class="fit-bar"><div class="spread small"><span>Water</span><span class="dim">${fmt(w)} / ${fmt(g)} ${wUnit()}</span></div><div class="fit-track" role="img" aria-label="Water ${fmt(w)} of ${fmt(g)} ${wUnit()}"><i style="width:${Math.min(100,w/g*100).toFixed(1)}%;background:var(--dw-secondary,var(--accent))"></i></div></div>
   <div class="row" style="gap:8px;margin:6px 0 ${supps.length?'12px':'0'}">${wSteps().map(n=>`<button type="button" class="chip" data-act="fitWater" data-arg="${n}">+${n} ${wUnit()}</button>`).join('')}${w?`<button type="button" class="chip" data-act="fitWater" data-arg="-${wSteps()[0]}" aria-label="Take back ${wSteps()[0]} ${wUnit()}">−${wSteps()[0]}</button>`:''}</div>
   ${supps.length?`<div class="row fit-supps" style="gap:8px">${supps.map(x=>{const on=took.includes(x.name),st=streak(x.name);return `<button type="button" class="chip" data-act="fitTook" data-arg="${esc(x.name)}" aria-pressed="${on}">${on?'✓ ':''}${esc(x.name)}${x.dose?` <span class="dim tiny">${esc(x.dose)}</span>`:''}${st>1?` <span class="tiny">· ${st} days</span>`:''}</button>`}).join('')}</div>`:'<p class="dim tiny" style="margin:0">Tap Edit to add creatine, vitamins or anything else you take daily.</p>'}</section>`;
 }
 ACT.fitWater=async el=>{const n=Number(el.dataset.arg);if(await saveDay(day,d=>({...d,water:Math.max(0,(d.water||0)+n)})))draw()};
 ACT.fitTook=async el=>{const n=el.dataset.arg;if(await saveDay(day,d=>{const t=new Set(d.took||[]);t.has(n)?t.delete(n):t.add(n);return {...d,took:[...t]}})){navigator.vibrate?.(20);draw()}};
 function suppHtml(){
   const supps=F.plan?.supps||[];
   return `<section class="glass fit-card list">${supps.length?supps.map((x,i)=>`<div class="li"><span class="grow">${esc(x.name)}${x.dose?` <span class="dim small">${esc(x.dose)}</span>`:''}${streak(x.name)?`<small class="dim tiny" style="display:block">${streak(x.name)}-day streak</small>`:''}</span><button type="button" class="tag" data-act="fitSuppDel" data-arg="${i}" aria-label="Remove ${esc(x.name)}">Remove</button></div>`).join(''):'<p class="dim small" style="margin:6px 0">Nothing yet.</p>'}</section>
   <form class="glass fit-card" data-act="fitSuppAdd"><div class="fit-two"><div class="field"><label for="fsN">Supplement</label><input id="fsN" maxlength="40" placeholder="Creatine" required list="fsList"><datalist id="fsList">${['Creatine','Protein powder','Multivitamin','Fish oil','Vitamin D','Magnesium','Zinc','Pre-workout','Electrolytes'].map(n=>`<option value="${n}">`).join('')}</datalist></div><div class="field"><label for="fsD">Dose (optional)</label><input id="fsD" maxlength="20" placeholder="5 g"></div></div><button class="btn">Add</button></form>
   <form class="glass fit-card" data-act="fitWaterGoal"><div class="field"><label for="fwg">Daily water goal (${wUnit()})</label><input id="fwg" type="number" inputmode="numeric" min="0" max="20000" value="${esc(wGoal())}"></div><p class="dim tiny" style="margin:-4px 0 10px">A common starting point is about half your body weight in ounces (or 35 ml per kg), more on hot or training days.</p><button class="btn ghost">Save goal</button></form>
   <p class="dim tiny">Siri: “took my creatine”, “drank 16 oz of water”.</p>
   <button type="button" class="btn ghost" data-act="fitTab" data-arg="today">Done</button>`;
 }
 ACT.fitSuppEdit=()=>{if(!F.plan)return;show('Water and supplements',suppHtml(),'supps')};
 ACT.fitSuppAdd=async(el,e)=>{e.preventDefault();const name=$('#fsN').value.trim(),dose=$('#fsD').value.trim();if(!name)return;if((F.plan.supps||[]).some(x=>x.name.toLowerCase()===name.toLowerCase()))return toast('Already on your list');if(await put('fitplan',{...F.plan,supps:[...(F.plan.supps||[]),{name,dose}]}))show('Water and supplements',suppHtml(),'supps')};
 ACT.fitSuppDel=async el=>{const i=Number(el.dataset.arg);if(await put('fitplan',{...F.plan,supps:(F.plan.supps||[]).filter((_,k)=>k!==i)}))show('Water and supplements',suppHtml(),'supps')};
 ACT.fitWaterGoal=async(el,e)=>{e.preventDefault();if(await put('fitplan',{...F.plan,waterGoal:Number($('#fwg').value)||0})){toast('Saved');show('Water and supplements',suppHtml(),'supps')}};
 // ---------- exercise library ----------
 const canon=n=>{const m=FitEx.find(n);return m&&m.score>=0.75?m.name:n};
 const isCardio=n=>!!FitEx.find(n)?.cardio;
 // names you've logged that the library reads as the same exercise (or one nickname for a library name)
 function dupes(){
   const names=[...new Set([...F.lift.flatMap(l=>l.exercises.map(e=>e.name)),...F.routine.flatMap(r=>r.exercises.map(e=>e.name))])],groups=new Map();
   for(const n of names){const c=canon(n);if(!groups.has(c))groups.set(c,new Set());groups.get(c).add(n)}
   return [...groups].map(([to,set])=>({to,from:[...set].filter(n=>n!==to)})).filter(g=>g.from.length).slice(0,3);
 }
 ACT.fitMerge=async el=>{
   const to=el.dataset.arg,from=new Set(dupes().find(g=>g.to===to)?.from||[]);if(!from.size)return;el.disabled=true;let n=0;
   for(const l of F.lift.filter(l=>l.exercises.some(e=>from.has(e.name)))){if(await put('fitlift',{...l,exercises:l.exercises.map(e=>from.has(e.name)?{...e,name:to}:e)}))n++}
   for(const r of F.routine.filter(r=>r.exercises.some(e=>from.has(e.name))))await put('fitroutine',{...r,exercises:r.exercises.map(e=>from.has(e.name)?{...e,name:to}:e)});
   if(lift)lift.exercises=lift.exercises.map(e=>from.has(e.name)?{...e,name:to}:e);
   toast(`Merged ${n} workout${n===1?'':'s'} into ${to}`);draw();
 };
 // working sets per muscle in the last 7 days (main muscle counts 1, the others ½)
 function muscleSets(){
   const out=Object.fromEntries(FitEx.MUSCLES.map(m=>[m,0])),from=isoAdd(todayIso(),-6);
   for(const l of F.lift.filter(l=>l.date>=from&&(l.done||l.id===lift?.id)))for(const e of (l.id===lift?.id?lift:l).exercises){const m=FitEx.find(e.name);if(!m||m.cardio)continue;const n=e.sets.filter(s=>s.done).length;m.muscles.forEach((x,i)=>{if(x in out)out[x]+=i?n/2:n})}
   return out;
 }
 function musclesHtml(){
   const m=muscleSets(),max=Math.max(20,...Object.values(m));if(!Object.values(m).some(Boolean))return '';
   return `<section class="glass fit-card"><h3>Sets per muscle, last 7 days</h3><p class="dim tiny" style="margin:-4px 0 8px">About 10–20 hard sets a week per muscle is where most growth happens.</p>${Object.entries(m).map(([k,v])=>`<div class="fit-week fit-mus"><span class="tiny ${v<10?'':'dim'}">${k}</span><div class="fit-track"><i style="width:${(v/max*100).toFixed(1)}%"></i></div><span class="tiny ${v<10?'fit-low':''}">${r1(v)}${v<10?' · low':''}</span></div>`).join('')}</section>`;
 }
 // ---------- workout calories ----------
 const kgNow=()=>{const w=latestWeight();return w?(unit()==='kg'?w:w/2.20462):75};
 // calories a workout burned: each exercise's MET × body weight × its share of the time (cardio: the minutes logged)
 function liftBurn(l){
   const done=e=>e.sets.filter(s=>s.done||s.r),ex=(l.exercises||[]).map(e=>({e,m:FitEx.find(e.name),n:done(e).length})).filter(x=>x.n);
   const strengthSets=ex.filter(x=>!x.m?.cardio).reduce((a,x)=>a+x.n,0),cardioMin=ex.filter(x=>x.m?.cardio).reduce((a,x)=>a+done(x.e).reduce((b,s)=>b+(s.r||0),0),0);
   const strengthMin=l.minutes>0?Math.max(0,l.minutes-cardioMin):strengthSets*2.5,kg=kgNow();
   return Math.round(ex.reduce((a,x)=>a+(x.m?.cardio?FitEx.burn(x.m.met,kg,done(x.e).reduce((b,s)=>b+(s.r||0),0)):FitEx.burn(x.m?.met||5,kg,strengthSets?strengthMin*x.n/strengthSets:0)),0));
 }
 const burnOn=iso=>F.lift.filter(l=>l.date===iso&&(l.done||l.id===lift?.id)).reduce((a,l)=>a+(l.done&&l.kcal?l.kcal:liftBurn(l.id===lift?.id?lift:l)),0);
 const burns=()=>{const o={};for(const l of F.lift.filter(l=>l.done))o[l.date]=(o[l.date]||0)+(l.kcal||liftBurn(l));return o};

 // ---------- screens ----------
 const tabs=()=>`<div class="seg fit-tabs" role="tablist" aria-label="Fitness">${[['today','Today'],['food','Food'],['train','Train'],['progress','Progress']].map(([k,n])=>`<button type="button" role="tab" aria-selected="${tab===k}" class="${tab===k?'on':''}" data-act="fitTab" data-arg="${k}">${n}</button>`).join('')}</div>`;
 function bar(name,have,goal,cls){
   const pct=goal?Math.min(100,have/goal*100):0, left=goal-have;
   return `<div class="fit-bar ${cls}"><div class="spread small"><span>${name}</span><span class="dim">${fmt(have)} / ${fmt(goal)}${name==='Calories'?'':' g'}</span></div><div class="fit-track" role="img" aria-label="${esc(name)} ${fmt(have)} of ${fmt(goal)}"><i style="width:${pct.toFixed(1)}%"></i></div>${left<0?`<span class="dim tiny">${fmt(-left)} over</span>`:''}</div>`;
 }
 function todayHtml(){
   const d=dayOf(day), t=total(d?.foods), g=target(day);
   const left=g?g.kcal-t.kcal:0, pLeft=g?g.p-t.p:0;
   const mine=(typeof D!=='undefined'?D.meal:[]).filter(m=>m.date===day&&!m.skipped&&Array.isArray(m.who)&&m.who.includes(ME.id)&&!(d?.foods||[]).some(f=>f.mealId===m.id));
   const groups=SLOTS.map(([k,n])=>[n,(d?.foods||[]).filter(f=>f.slot===k)]).filter(([,a])=>a.length);
   return `<div class="spread fit-date"><button type="button" class="iconbtn" data-act="fitDay" data-arg="-1" aria-label="Previous day"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><b>${esc(label(day))}</b><button type="button" class="iconbtn" data-act="fitDay" data-arg="1" aria-label="Next day" ${day>=todayIso()?'disabled':''}>${ico('chev','')}</button></div>
   <section class="glass fit-card fit-sum"><div class="fit-big"><span class="fit-num">${fmt(Math.abs(left))}</span><span class="dim small">${left>=0?'calories left':'calories over'}${g?.burn?` · includes ${fmt(g.burn)} from your workout`:''}</span></div>
   ${bar('Calories',t.kcal,g.kcal,'k')}${bar('Protein',t.p,g.p,'p')}${bar('Carbs',t.c,g.c,'c')}${bar('Fat',t.f,g.f,'f')}
   <p class="small" style="margin:10px 0 0">${pLeft>0?`${fmt(pLeft)} g protein to go${pLeft>=25?` — about ${Math.ceil(pLeft/30)} more high-protein serving${Math.ceil(pLeft/30)>1?'s':''}`:''}.`:'Protein target hit.'}</p></section>
   ${schedCard()}
   ${mine.length?`<section class="glass fit-card"><h3>From your meal plan</h3>${mine.map(m=>`<div class="spread fit-row"><span class="grow">${esc(m.name)}<small class="dim tiny" style="display:block">${esc(m.slot[0].toUpperCase()+m.slot.slice(1))}${m.recipeId&&F.food.some(f=>f.recipeId===m.recipeId)?' · macros saved':m.recipeId?' · counts from the recipe':''}</small></span><button type="button" class="chip" data-act="fitPlanMeal" data-arg="${esc(m.id)}">Log my serving</button></div>`).join('')}</section>`:''}
   ${adjCard()}
   ${dailyHtml(d)}
   ${photoDue()&&day===todayIso()?`<button type="button" class="glass fit-card fit-due" data-act="fitPhotos">${ico('images')}<span class="grow"><b>Monthly progress photos</b><small class="dim tiny">${F.photo?.length?'Time for this month’s set: front, side and back.':'Take your first set to see how much you grow.'}</small></span>${ico('chev')}</button>`:''}
   <div class="btns"><button type="button" class="btn" data-act="fitTab" data-arg="food">Add food</button><button type="button" class="btn ghost" data-act="fitWeigh">${d?.weight?`${r1(d.weight)} ${unit()}`:'Weigh in'}</button></div>
   ${groups.length?groups.map(([n,a])=>{const s=total(a);return `<section class="glass fit-card"><div class="spread"><h3>${n}</h3><span class="dim small">${fmt(s.kcal)} cal · ${fmt(s.p)} g protein</span></div>${a.map(f=>`<div class="spread fit-row"><button type="button" class="grow fit-item" data-act="fitEdit" data-arg="${esc(f.id)}">${esc(f.name)}<small class="dim tiny">${f.qty!==1?r1(f.qty)+' × ':''}${esc(f.serving||'serving')} · ${fmt(f.kcal*f.qty)} cal · P ${fmt(f.p*f.qty)} · C ${fmt(f.c*f.qty)} · F ${fmt(f.f*f.qty)}</small></button><button type="button" class="tag" data-act="fitDel" data-arg="${esc(f.id)}" aria-label="Remove ${esc(f.name)}">✕</button></div>`).join('')}</section>`}).join(''):`<p class="dim small" style="text-align:center;margin:18px 0">Nothing logged ${day===todayIso()?'yet today':'this day'}.</p>`}`;
 }
 function foodHtml(){
   const q=(draft?.q||'').toLowerCase();
   const recent=[];const seen=new Set(F.food.map(f=>f.name.toLowerCase()));
   for(const d of [...F.day].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30))for(const f of d.foods||[]){const k=f.name.toLowerCase();if(!seen.has(k)){seen.add(k);recent.push(f)}}
   const saved=[...F.food].sort((a,b)=>(!!b.fav-!!a.fav)||((b.uses||0)-(a.uses||0))||a.name.localeCompare(b.name)).filter(f=>!q||f.name.toLowerCase().includes(q));
   const rec=recent.filter(f=>!q||f.name.toLowerCase().includes(q)).slice(0,12);
   const tile=(mode,icon,title,sub)=>`<label class="glass fit-card fit-tile">${ico(icon)}<b>${title}</b><span class="dim tiny">${sub}</span><input type="file" accept="image/*" capture="environment" class="sr" data-act="fitPhoto" data-arg="${mode}"></label>`;
   return `<p class="dim small" style="margin:0 0 10px">Adding to ${esc(label(day).toLowerCase()==='today'?'today':label(day))}.</p>
   <div class="fit-tiles"><button type="button" class="glass fit-card fit-tile" data-act="fitPlate">${ico('images')}<b>Scan my plate</b><span class="dim tiny">Move around it, AI estimates</span></button>${tile('label','note','Scan a label','Reads Nutrition Facts')}<button type="button" class="glass fit-card fit-tile" data-act="fitLiveScan">${ico('list')}<b>Scan barcode</b><span class="dim tiny">Point the camera at it</span></button><button type="button" class="glass fit-card fit-tile" data-act="fitManual">${ico('plus')}<b>Quick add</b><span class="dim tiny">Type the numbers</span></button></div>
   <button type="button" class="glass fit-card fit-due" data-act="fitMenu">${ico('note')}<span class="grow"><b>Eating out?</b><small class="dim tiny">Photo the menu: dishes ranked by what fits your day</small></span>${ico('chev')}</button>
   <button type="button" class="glass fit-card fit-due" data-act="fitPantry">${ico('box')}<span class="grow"><b>What can I make right now?</b><small class="dim tiny">From the pantry and your recipes, sorted by protein</small></span>${ico('chev')}</button>
   <div id="fitMsg" class="small" role="status" style="min-height:20px;margin:2px 0 8px"></div>
   <form class="row" data-act="fitCode" style="gap:8px;margin-bottom:14px"><label for="fitCodeIn" class="sr">Barcode number</label><input id="fitCodeIn" inputmode="numeric" pattern="[0-9 ]{6,16}" placeholder="Or type the numbers under the barcode" class="grow"><button class="chip">Look up</button></form>
   <form data-act="fitDbSubmit">   <div class="field"><label for="fitQ">Search foods</label><input id="fitQ" type="search" value="${esc(draft?.q||'')}" data-act="fitSearch" placeholder="Coke, chicken breast, Chobani…" enterkeyhint="search"></div></form>
   ${q.length>=2?`<div class="row fit-dbbtns"><button type="button" class="chip" data-act="fitDb">${ico('search')} Search all foods for “${esc(draft.q)}”</button><button type="button" class="chip" data-act="fitGuess">${ico('sparkles')} Estimate it</button></div>`:''}
   <div id="fitDb">${dbHtml()}</div>
   <section class="glass fit-card list" id="fitSaved">${saved.length?saved.map(f=>`<div class="li"><button type="button" class="grow fit-item" data-act="fitUse" data-arg="${esc(f.id)}">${esc(f.name)}<small class="dim tiny">${esc(f.serving||'1 serving')} · ${fmt(f.kcal)} cal · P ${fmt(f.p)} · C ${fmt(f.c)} · F ${fmt(f.f)}</small></button><button type="button" class="tag" data-act="fitFav" data-arg="${esc(f.id)}" aria-pressed="${!!f.fav}" aria-label="${f.fav?'Unpin':'Pin'} ${esc(f.name)}">${f.fav?'★':'☆'}</button></div>`).join(''):`<p class="dim small" style="margin:6px 0">${q?'No saved foods match.':'Foods you save show up here for one-tap logging.'}</p>`}</section>
   ${rec.length?`<h3>Recent</h3><section class="glass fit-card list">${rec.map((f,i)=>`<div class="li"><button type="button" class="grow fit-item" data-act="fitRecent" data-arg="${i}">${esc(f.name)}<small class="dim tiny">${esc(f.serving||'1 serving')} · ${fmt(f.kcal)} cal · P ${fmt(f.p)}</small></button></div>`).join('')}</section>`:''}
   <p class="dim tiny">Photos are read once by Cloudflare’s AI and not kept. Barcode lookups send only the number to Open Food Facts. Check the numbers before you add them.</p>`;
 }
 function draftHtml(items,src){
   return `<p class="dim small">${src==='photo'?'These are estimates from the photo. Fix anything that looks off.':'Make sure these match what you’re eating.'}</p>
   <form data-act="fitDraftAdd">${items.map((x,i)=>`<section class="glass fit-card" data-i="${i}">
   <div class="field"><label for="fd${i}n">Food</label><input id="fd${i}n" name="n" maxlength="60" value="${esc(x.name)}" required></div>
   <div class="fit-two"><div class="field"><label for="fd${i}s">Serving</label><input id="fd${i}s" name="s" maxlength="30" value="${esc(x.serving||'')}"></div><div class="field"><label for="fd${i}q">How many</label><input id="fd${i}q" name="q" type="number" inputmode="decimal" step="any" min="0.05" max="50" value="${esc(x.qty||1)}"></div></div>
   <div class="fit-four">${[['kcal','Cal'],['p','Protein'],['c','Carbs'],['f','Fat']].map(([k,n])=>`<div class="field"><label for="fd${i}${k}">${n}</label><input id="fd${i}${k}" name="${k}" type="number" inputmode="decimal" step="any" min="0" max="6000" value="${esc(r1(x[k]))}"></div>`).join('')}</div>
   ${items.length>1?`<label class="row small"><input type="checkbox" name="on" checked> Include this</label>`:''}
   <label class="row small"><input type="checkbox" name="keep" ${x.keep?'checked':''}> Save to my foods</label></section>`).join('')}
   <div class="field"><label for="fdSlot">Meal</label><select id="fdSlot">${SLOTS.map(([k,n])=>`<option value="${k}" ${(items[0]?.slot||slotNow())===k?'selected':''}>${n}</option>`).join('')}</select></div>
   <button class="btn">Add to ${esc(label(day).toLowerCase()==='today'?'today':label(day))}</button></form><button type="button" class="btn ghost" data-act="fitTab" data-arg="food">Back</button>`;
 }
 // ---------- training ----------
 const STARTERS=[
   ['Push',[['Bench press',3,'6-8'],['Overhead press',3,'8-10'],['Incline dumbbell press',3,'8-12'],['Lateral raise',3,'12-15'],['Triceps pushdown',3,'10-12']]],
   ['Pull',[['Pull-up',3,'6-10'],['Barbell row',3,'8-10'],['Lat pulldown',3,'10-12'],['Face pull',3,'12-15'],['Dumbbell curl',3,'10-12']]],
   ['Legs',[['Back squat',3,'6-8'],['Romanian deadlift',3,'8-10'],['Leg press',3,'10-12'],['Lying leg curl',3,'10-12'],['Standing calf raise',3,'12-15']]],
   ['Upper',[['Bench press',3,'6-8'],['Barbell row',3,'6-8'],['Overhead press',3,'8-10'],['Lat pulldown',3,'10-12'],['Dumbbell curl',2,'10-12']]],
   ['Lower',[['Back squat',3,'6-8'],['Romanian deadlift',3,'8-10'],['Walking lunge',3,'10-12'],['Lying leg curl',3,'10-12'],['Standing calf raise',3,'12-15']]]];
 function history(name,before){
   const n=name.toLowerCase();
   return F.lift.filter(l=>l.date<before||(l.date===before&&l.id!==lift?.id)).filter(l=>l.exercises?.some(e=>e.name.toLowerCase()===n)).sort((a,b)=>b.date.localeCompare(a.date)).map(l=>({date:l.date,sets:l.exercises.find(e=>e.name.toLowerCase()===n).sets.filter(s=>s.r)}));
 }
 const best=(name,before)=>Math.max(0,...history(name,before).flatMap(h=>h.sets.map(e1rm)));
 // what to aim for next: all sets at the top of the rep range last time -> add weight, else add a rep
 // what to aim for next time, from the reps and (when rated) how many more reps you had left
 function aim(name,reps,before,secs){
   const last=history(name,before)[0]; if(!last||!last.sets.length)return '';
   if(secs){const top=Number(String(reps||'').split('-')[1])||0;return `Last: ${last.sets.map(s=>(s.w?`${r1(s.w)}×`:'')+s.r+'s').join(', ')} · ${top&&last.sets.every(s=>s.r>=top)?'top of the range: add a little weight or a harder version':'hold about 5 seconds longer'}`}
   const [lo,top]=String(reps||'').split('-').map(Number),w=Math.max(...last.sets.map(s=>s.w)),rated=last.sets.filter(s=>s.rir!==null&&s.rir!==undefined);
   const all=top&&last.sets.every(s=>s.r>=top),easy=rated.length&&rated.reduce((a,s)=>a+s.rir,0)/rated.length>=2.5&&(!lo||last.sets.every(s=>s.r>=lo)),grind=rated.length&&last.sets.at(-1).rir===0&&lo&&last.sets.at(-1).r<lo;
   const said=last.sets.map(s=>`${r1(s.w)}×${s.r}${s.rir!==null&&s.rir!==undefined?` (${s.rir>=4?'4+':s.rir} left)`:''}`).join(', ');
   return `Last: ${said} · ${all||easy?`try ${r1(w+step())} ${unit()}${easy&&!all?' (it looked easy)':''}`:grind?`drop to ${r1(Math.max(0,w-step()))} ${unit()} and own the reps`:`aim for one more rep at ${r1(w)}`}`;
 }
 // after a rated set: move the next set's weight if this one was far too easy or a grind
 function nextSet(e,j){
   const s=e.sets[j],n=e.sets[j+1];if(!s||!n||n.done||s.rir===null||s.rir===undefined||!s.w)return '';
   if(n.w&&n.w!==s.w)return '';  // you set it yourself
   if(s.rir>=3){n.w=r1(s.w+step());return `Next set: ${r1(n.w)} ${unit()}, since that had ${s.rir>=4?'4+':s.rir} left.`}
   if(s.rir===0){const plan=F.routine.find(x=>x.id===lift.routineId)?.exercises.find(x=>x.name===e.name),lo=Number(String(plan?.reps||'').split('-')[0])||0;if(lo&&s.r<lo){n.w=r1(Math.max(0,s.w-step()));return `Next set: ${r1(n.w)} ${unit()} so you hit your reps.`}}
   n.w=n.w||s.w;return '';
 }
 const RIR=[['','–'],[0,'0'],[1,'1'],[2,'2'],[3,'3'],[4,'4+']];
 const rirSel=(i,j,v)=>`<select class="fit-rir" aria-label="Reps left in the tank, set ${j+1}" data-act="fitRir" data-arg="${i}.${j}">${RIR.map(([k,n])=>`<option value="${k}" ${v===k||(v!==null&&v!==undefined&&String(v)===String(k))?'selected':''}>${n}</option>`).join('')}</select>`;
 function trainHtml(){
   const open=F.lift.find(l=>!l.done&&l.date>=isoAdd(todayIso(),-1));
   if(open&&(!lift||lift.id!==open.id))lift=structuredClone(open);
   if(lift&&!lift.done)return gym?gymHtml():workoutHtml();
   const recent=[...F.lift].filter(l=>l.done).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8);
   const st=stalls().filter(n=>!hidden.has(n)),dup=dupes().filter(g=>!hidden.has('m:'+g.to));
   return `${dup.map(g=>`<section class="glass fit-card fit-deload"><b>Same lift, different names?</b><p class="dim small" style="margin:4px 0 10px">${g.from.map(esc).join(', ')} look like <b>${esc(g.to)}</b>. Merging keeps your history, bests and stall checks together.</p><div class="row" style="gap:8px"><button type="button" class="chip" data-act="fitMerge" data-arg="${esc(g.to)}">Merge into ${esc(g.to)}</button><button type="button" class="chip" data-act="fitDeloadNo" data-arg="m:${esc(g.to)}">Keep separate</button></div></section>`).join('')}${st.map(n=>`<section class="glass fit-card fit-deload"><b>${esc(n)} has stalled for 3 sessions</b><p class="dim small" style="margin:4px 0 10px">A lighter session usually breaks it: one fewer set at about 90% of the weight, then back to normal the time after.</p><div class="row" style="gap:8px"><button type="button" class="chip" data-act="fitDeload" data-arg="${esc(n)}">Plan a deload</button><button type="button" class="chip" data-act="fitDeloadNo" data-arg="${esc(n)}">Not now</button></div></section>`).join('')}
   <section class="glass fit-card"><h3>Start a workout</h3>${F.routine.length?byDay(F.routine).map(r=>`<div class="spread fit-row"><button type="button" class="grow fit-item" data-act="fitStart" data-arg="${esc(r.id)}">${esc(r.name)}${r.optional?' <span class="tag">Optional</span>':''}<small class="dim tiny">${daysTxt(r)?`<b>${daysTxt(r)}</b> · `:''}${r.exercises.map(e=>esc(e.name)).slice(0,4).join(' · ')}${r.exercises.length>4?' …':''}</small></button><button type="button" class="tag" data-act="fitRoutine" data-arg="${esc(r.id)}" aria-label="Edit ${esc(r.name)}">Edit</button></div>`).join(''):'<p class="dim small">No routines yet. Add a starter or make your own.</p>'}
   <div class="btns"><button type="button" class="btn" data-act="fitStart" data-arg="">Empty workout</button><button type="button" class="btn ghost" data-act="fitRoutine" data-arg="">New routine</button></div><button type="button" class="btn ghost" style="margin-top:8px" data-act="fitImport">${ico('plus')} Import a plan</button></section>
   ${F.routine.length<3?`<section class="glass fit-card"><h3>Starter routines</h3><p class="dim tiny">Tap one to add it. Edit sets, reps and exercises any time.</p><div class="chips" style="display:flex;flex-wrap:wrap;gap:8px">${STARTERS.filter(([n])=>!F.routine.some(r=>r.name===n)).map(([n])=>`<button type="button" class="chip" data-act="fitStarter" data-arg="${esc(n)}">${n}</button>`).join('')}</div></section>`:''}
   ${recent.length?`<h3>Recent workouts</h3><section class="glass fit-card list">${recent.map(l=>{const vol=l.exercises.reduce((a,e)=>a+e.sets.filter(s=>s.done).reduce((b,s)=>b+s.w*s.r,0),0);return `<div class="li"><span class="grow">${esc(l.name)}<small class="dim tiny" style="display:block">${esc(label(l.date))} · ${l.exercises.length} exercises · ${fmt(vol)} ${unit()} moved${l.minutes?` · ${fmt(l.minutes)} min`:''}</small></span><button type="button" class="tag" data-act="fitLiftDel" data-arg="${esc(l.id)}" aria-label="Delete workout">✕</button></div>`}).join('')}</section>`:''}`;
 }
 function workoutHtml(){
   const r=F.routine.find(x=>x.id===lift.routineId), mins=lift.startedAt?Math.round((Date.now()-lift.startedAt)/60000):0;
   return `<div class="spread"><h3 style="margin:0">${esc(lift.name)}</h3><span class="dim small">${mins?mins+' min':''}</span></div>
   <button type="button" class="btn ghost" style="margin:10px 0" data-act="fitGym">${ico('timer')} Gym mode: big buttons${voice()?' and voice':''}</button>
   ${rest?`<div class="glass fit-card fit-rest" role="timer" aria-live="off"><span>Rest</span><b id="fitRestT">${clock(rest.until-Date.now())}</b><button type="button" class="chip" data-act="fitRest" data-arg="0">Skip</button></div>`:''}
   ${lift.exercises.map((e,i)=>{const plan=r?.exercises.find(x=>x.name===e.name),prior=best(e.name,lift.date),top=Math.max(0,...e.sets.map(e1rm));return `<section class="glass fit-card fit-ex" data-i="${i}">
     <div class="spread"><b>${esc(e.name)}</b>${e.deload?'<span class="tag">Deload</span>':prior&&top>prior+0.01?'<span class="tag fit-pr">New best</span>':''}</div>
     <p class="dim tiny" style="margin:2px 0 8px">${esc([FitEx.find(e.name)?.muscles.slice(0,2).join(' · '),isCardio(e.name)?'':[rx(plan),aim(e.name,plan?.reps,lift.date,plan?.unit==='secs')].filter(Boolean).join(' · ')||'First time logging this'].filter(Boolean).join(' — '))}</p>${isCardio(e.name)?'':howHtml(e.name,plan)}
     ${isCardio(e.name)?`<div class="fit-sets fit-cardio"><span class="dim tiny">Round</span><span class="dim tiny">Minutes</span><span class="dim tiny">Done</span>
     ${e.sets.map((s,j)=>`<span class="small">${j+1}</span><input aria-label="${esc(e.name)} round ${j+1} minutes" type="number" inputmode="numeric" min="0" max="300" value="${s.r||''}" data-act="fitSet" data-arg="${i}.${j}.r"><input type="checkbox" aria-label="Round ${j+1} done" ${s.done?'checked':''} data-act="fitSetDone" data-arg="${i}.${j}">`).join('')}</div>`:`<div class="fit-sets fit-rated"><span class="dim tiny">Set</span><span class="dim tiny">${unit()}</span><span class="dim tiny">${plan?.unit==='secs'?'Sec':'Reps'}</span><span class="dim tiny" title="Reps you had left in the tank">Left</span><span class="dim tiny">Done</span>
     ${e.sets.map((s,j)=>`<span class="small">${j+1}</span><input aria-label="${esc(e.name)} set ${j+1} weight" type="number" inputmode="decimal" step="any" min="0" max="2000" value="${s.w||''}" data-act="fitSet" data-arg="${i}.${j}.w"><input aria-label="${esc(e.name)} set ${j+1} ${plan?.unit==='secs'?'seconds':'reps'}" type="number" inputmode="numeric" min="0" max="300" value="${s.r||''}" data-act="fitSet" data-arg="${i}.${j}.r">${rirSel(i,j,s.rir)}<input type="checkbox" aria-label="Set ${j+1} done" ${s.done?'checked':''} data-act="fitSetDone" data-arg="${i}.${j}">`).join('')}</div>${e.hint?`<p class="small fit-hint">${esc(e.hint)}</p>`:''}`}
     <div class="row" style="gap:8px;margin-top:8px"><button type="button" class="chip" data-act="fitAddSet" data-arg="${i}">${ico('plus')} Set</button><button type="button" class="chip" data-act="fitDropEx" data-arg="${i}">Remove</button></div></section>`}).join('')}
   <form class="row" data-act="fitAddEx" style="gap:8px;margin-bottom:14px"><label for="fitExName" class="sr">Exercise name</label><input id="fitExName" class="grow" maxlength="50" placeholder="Add an exercise" list="fitExList"><datalist id="fitExList">${[...new Set([...F.lift.flatMap(l=>l.exercises.map(e=>e.name)),...FitEx.names])].map(n=>`<option value="${esc(n)}">`).join('')}</datalist><button class="chip">Add</button></form>
   <div class="btns"><button type="button" class="btn" data-act="fitFinish">Finish workout</button><button type="button" class="btn ghost" data-act="fitDiscard">Discard</button></div>`;
 }
 const clock=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
 // ---------- weekly schedule + plan import ----------
 const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],WDN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
 const wdOf=iso=>new Date(iso+'T12:00:00').getDay();
 const daysTxt=r=>[...(r.days||[])].sort((a,b)=>(a||7)-(b||7)).map(x=>WD[x]).join(' · ');
 const byDay=a=>[...a].sort((x,y)=>{const f=r=>r.days?.length?Math.min(...r.days.map(d=>d||7)):9;return f(x)-f(y)||(!!x.optional-!!y.optional)});
 // "3 × 8-12", "3 sets to near failure", "2 × 30-60 seconds each side" (one plan line, or the end of one)
 const rx=p=>p?`${p.sets} × ${p.reps==='max'?'near failure':p.reps}${p.unit==='secs'?' sec':''}${p.each?' each side':''}`:'';
 // step-by-step for an exercise: its own routine's steps, else the same exercise in another routine
 function howOf(name,plan){if(plan?.how?.length||plan?.tip)return plan;return F.routine.flatMap(r=>r.exercises).find(x=>x.name===name&&(x.how?.length||x.tip))||null}
 const howHtml=(name,plan)=>{const h=howOf(name,plan);return h?`<details class="fit-how"><summary>How to</summary>${h.how?.length?`<ol>${h.how.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`:''}${h.tip?`<p class="small fit-tip">${esc(h.tip)}</p>`:''}</details>`:''};
 function schedCard(){
   if(day!==todayIso()||!F.routine.some(r=>r.days?.length))return '';
   const wd=wdOf(day),on=byDay(F.routine.filter(r=>r.days?.includes(wd))),open=F.lift.find(l=>!l.done&&l.date===day);
   if(!on.length)return `<section class="glass fit-card fit-sched"><b>Rest day</b><p class="dim small" style="margin:4px 0 0">Nothing on your plan for ${WDN[wd]}.</p></section>`;
   return `<section class="glass fit-card fit-sched"><h3>Today’s workout</h3>${on.map(r=>{const done=F.lift.some(l=>l.done&&l.date===day&&l.routineId===r.id),going=open&&open.routineId===r.id;
     return `<div class="spread fit-row"><span class="grow">${esc(r.name)}${r.optional?' <span class="tag">Optional</span>':''}<small class="dim tiny" style="display:block">${r.exercises.length} exercise${r.exercises.length===1?"":"s"} · ${r.exercises.map(e=>esc(e.name)).slice(0,3).join(' · ')}${r.exercises.length>3?' …':''}</small></span>${done?'<span class="tag fit-pr">Done ✓</span>':going?`<button type="button" class="chip" data-act="fitTab" data-arg="train">Continue</button>`:open?'':`<button type="button" class="chip" data-act="fitGo" data-arg="${esc(r.id)}">Start</button>`}</div>`}).join('')}</section>`;
 }
 const DAYW='sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?';
 const HDR=new RegExp(`^((?:${DAYW})\\.?(?:\\s*(?:/|&|\\+|,|and)\\s*(?:${DAYW})\\.?)*)(?![a-z])[\\s.:\\-]*(.*)$`,'i');
 const SETX=/(^|[\s:(\-,])(\d{1,2})\s*(x|sets?\b)\s*/i;
 function parseItem(str){
   const m=str.match(SETX);if(!m)return null;
   let tail=str.slice(m.index+m[0].length).trim().replace(/^(of|x|by)\s+/i,'');
   if(/^x$/i.test(m[3])&&!/^(\d|max|amrap|near|to\b)/i.test(tail))return null;
   const name=str.slice(0,m.index+m[1].length).replace(/[\s:(\-,]+$/,'').trim();
   let reps='8-12',unit='reps';
   const rm=tail.match(/^(\d{1,3})(?:\s*(?:-|to)\s*(\d{1,3}))?/);
   if(rm){let a=+rm[1],b=rm[2]?+rm[2]:0;const after=tail.slice(rm[0].length);
     if(/^\s*(?:s|secs?|seconds?)\b/i.test(after))unit='secs';
     else if(/^\s*(?:m|mins?|minutes?)\b/i.test(after)){unit='secs';a*=60;b*=60}
     reps=(b?`${a}-${b}`:`${a}`).slice(0,10)}
   else if(/fail|amrap|max/i.test(tail))reps='max';
   return {name,sets:Math.max(1,Math.min(12,+m[2])),reps,unit,each:/\beach\b|per side|\/side|a side|per (?:leg|arm)/i.test(tail)};
 }
 function restFor(name){const m=FitEx.find(name);if(!m||m.score<0.75)return 90;return m.muscles[0]==='Core'?45:m.kind==='i'?75:m.kind==='b'?90:105}
 // a workout plan pasted as text: days become routines (with their weekday), lines with sets × reps become exercises
 function parsePlan(text){
   const out=[];let cur=null,pend='',last=null;
   const add=(it,name)=>{name=name.replace(/^\d+[.)]\s*/,'').trim();if(!name||name.length>50)return;if(!cur){cur={name:'Workout',days:[],optional:false,exercises:[]};out.push(cur)}
     const n=canon(name);last={name:n,sets:it.sets,reps:it.reps,unit:it.unit,each:it.each,rest:restFor(n),how:[],tip:''};cur.exercises.push(last)};
   const tip=t=>{last.tip=(last.tip?last.tip+' ':'')+t};
   for(const raw of String(text||'').split(/\r?\n/)){
     let l=raw.replace(/[×✕]/g,'x').replace(/[‐-―−]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim().replace(/^[•*·▪◦-]\s+/,'');
     if(!l)continue;
     const prose=/\.$/.test(l)&&l.split(' ').length>=6||l.length>110;
     if(/^\d+[.)]\s/.test(l)){const it=parseItem(l.replace(/^\d+[.)]\s*/,''));if(it?.name&&!prose)add(it,it.name);else if(last)last.how.push(l.replace(/^\d+[.)]\s*/,''));pend='';continue}
     const open=last&&(last.tip?!/[.!?]$/.test(last.tip):last.how.length&&!/[.!?]$/.test(last.how.at(-1)));
     if(open&&/^[a-z(]/.test(l)&&!parseItem(l)){if(last.tip)tip(l);else last.how[last.how.length-1]+=' '+l;continue}  // a wrapped line carries on the step or tip above
     const h=!prose||/:.*\d\s*(x|sets?\b)/i.test(l)?l.match(HDR):null;
     const dn=h?h[1].toLowerCase().split(/[^a-z]+/).map(w=>WDN.findIndex(x=>x.toLowerCase().startsWith(w.slice(0,3)))).filter((d,i,a)=>d>=0&&a.indexOf(d)===i):[];
     const dayN=!h&&l.match(/^day\s*(\d{1,2})\b[\s.:\-]*(.*)$/i);
     if(dn.length||dayN){
       let rest=(dayN?dayN[2]:h[2]).trim(),items=[];
       const c=rest.indexOf(':');if(c>=0&&parseItem(rest.slice(c+1))){items=rest.slice(c+1).split(/[,;]/);rest=rest.slice(0,c).trim()}else if(parseItem(rest)?.name){items=rest.split(/[,;]/);rest=''}
       const same=cur&&dn.length&&dn.join()===cur.days.join();
       if(!(same&&/^(core|core block|abs|finisher|cardio|warm[\s-]?up|cool[\s-]?down)?$/i.test(rest))){
         cur={name:(rest.replace(/^optional\s+/i,'')||(dn.length?dn.map(d=>WDN[d]).join(' & '):'Day '+dayN[1])).slice(0,40),days:dn,optional:/^optional\b/i.test(rest),exercises:[]};out.push(cur)}
       for(const x of items){const it=parseItem(x.trim());if(it)add(it,it.name)}
       pend='';last=null;continue}
     if(last&&/\.$/.test(l)&&!parseItem(l)){tip(l);pend='';continue}  // a tip under the exercise
     if(prose){pend='';continue}
     const parts=l.split(/[,;]/);
     if(parts.length>1){const its=parts.map(x=>parseItem(x.trim())).filter(x=>x?.name);if(its.length>=2){its.forEach(it=>add(it,it.name));pend='';continue}}
     const it=parseItem(l);
     if(it){add(it,it.name||pend);pend='';continue}
     pend=l.length<=50&&!/[.:]$/.test(l)?l:'';if(pend)last=null;
   }
   return out.filter(r=>r.exercises.length).map(r=>({...r,exercises:r.exercises.slice(0,20).map(e=>({...e,how:e.how.map(x=>x.slice(0,220)).slice(0,8),tip:e.tip.slice(0,300)}))}));
 }
 const importHtml=t=>`<form data-act="fitImportGo"><div class="field"><label for="fiT">Your plan</label><textarea id="fiT" rows="12" maxlength="20000" placeholder="Monday Push&#10;Push ups 3 sets to near failure&#10;Dumbbell floor press 3x8-12&#10;Plank 2x30-60 seconds&#10;&#10;Tuesday Pull&#10;One arm dumbbell row 4x8-12 each side">${esc(t||'')}</textarea></div>
   <p class="dim tiny">Paste it or open a text file. Start each day with its name (“Monday Push”), then each exercise with its sets × reps. Numbered steps under an exercise become its “How to”, and a sentence after them becomes its tip.</p>
   <label class="btn ghost fit-file">Open a text file<input type="file" accept=".txt,.md,text/plain" data-act="fitImportFile"></label>
   <button class="btn">Preview</button></form><button type="button" class="btn ghost" style="margin-top:10px" data-act="fitTab" data-arg="train">Back</button>`;
 function previewHtml(){
   const n=imp.list.length;
   return `<p class="small">Found ${n} routine${n===1?'':'s'}. Untick any you don’t want.</p>${imp.list.map((r,i)=>{const old=F.routine.find(x=>x.name.toLowerCase()===r.name.toLowerCase());
     return `<section class="glass fit-card"><label class="spread fit-row"><span class="grow"><b>${esc(r.name)}</b>${r.optional?' <span class="tag">Optional</span>':''}<small class="dim tiny" style="display:block">${daysTxt(r)||'No day set'}${old?' · replaces your routine with this name':''}</small></span><input type="checkbox" data-k="imp" value="${i}" checked aria-label="Add ${esc(r.name)}"></label>
     <div class="list">${r.exercises.map(e=>{const known=(FitEx.find(e.name)?.score||0)>=0.75;return `<div class="li"><span class="grow">${esc(e.name)}<small class="dim tiny" style="display:block">${esc(rx(e))} · rest ${e.rest}s${e.how.length?` · ${e.how.length} steps`:''}${e.tip?' · tip':''}${known?'':' · new to the exercise library'}</small></span></div>`}).join('')}</div></section>`}).join('')}
   <div class="btns"><button type="button" class="btn" data-act="fitImportSave">Add routines</button><button type="button" class="btn ghost" data-act="fitImport">Edit text</button></div>`;
 }
 ACT.fitImport=()=>show('Import a plan',importHtml(imp?.text));
 ACT.fitImportFile=async el=>{const f=el.files?.[0];if(!f)return;if(f.size>200000){toast('That file is too big for a workout plan.');return}$('#fiT').value=(await f.text()).slice(0,20000);el.value=''};
 ACT.fitImportGo=(el,e)=>{e.preventDefault();const text=$('#fiT').value,list=parsePlan(text);imp={text,list};if(!list.length){toast('I couldn’t find any exercises with sets and reps in that. Try lines like “Goblet squat 4x8-12”.');return}show('Import a plan',previewHtml())};
 ACT.fitImportSave=async el=>{if(!imp)return;el.disabled=true;let n=0;
   for(const c of document.querySelectorAll('[data-k=imp]:checked')){const r=imp.list[Number(c.value)];if(!r)continue;const old=F.routine.find(x=>x.name.toLowerCase()===r.name.toLowerCase());
     if(await put('fitroutine',{...(old?{id:old.id,version:old.version}:{}),name:r.name,exercises:r.exercises,days:r.days,optional:r.optional}))n++}
   imp=null;tab='train';draw();if(n)toast(`Added ${n} routine${n===1?'':'s'} to Train.`)};
 ACT.fitGo=async el=>{tab='train';await ACT.fitStart(el)};
 function routineHtml(r){
   const ex=r?.exercises?.length?r.exercises:[{name:'',sets:3,reps:'8-12',rest:90}];
   return `<form data-act="fitRoutineSave" data-arg="${esc(r?.id||'')}">
   <div class="field"><label for="frN">Name</label><input id="frN" maxlength="40" value="${esc(r?.name||'')}" placeholder="Push day" required></div>
   <fieldset class="fit-days"><legend class="tiny dim">Days</legend><div class="row">${[1,2,3,4,5,6,0].map(d=>`<label class="chip"><input type="checkbox" data-k="day" value="${d}" ${r?.days?.includes(d)?'checked':''}>${WD[d]}</label>`).join('')}</div></fieldset>
   <label class="row small fit-opt"><input type="checkbox" id="frOpt" ${r?.optional?'checked':''}> Optional extra session</label>
   <div id="frRows">${ex.map(e=>rowHtml(e)).join('')}</div>
   <button type="button" class="chip" data-act="fitRoutineRow" style="margin-bottom:14px">${ico('plus')} Exercise</button>
   <button class="btn">Save routine</button></form>${r?`<button type="button" class="btn bad" style="margin-top:10px" data-act="fitRoutineDel" data-arg="${esc(r.id)}">Delete routine</button>`:''}<button type="button" class="btn ghost" style="margin-top:10px" data-act="fitTab" data-arg="train">Back</button>`;
 }
 const rowHtml=e=>`<div class="glass fit-card fit-rrow"><input aria-label="Exercise" maxlength="50" value="${esc(e.name)}" placeholder="Exercise" data-k="name"><div class="fit-three"><label class="tiny dim">Sets<input type="number" min="1" max="12" value="${esc(e.sets)}" data-k="sets"></label><label class="tiny dim">Reps<input maxlength="10" value="${esc(e.reps)}" data-k="reps"></label><label class="tiny dim">Rest (s)<input type="number" min="0" max="900" step="15" value="${esc(e.rest)}" data-k="rest"></label></div><div class="row fit-rx"><label class="tiny dim">Count<select data-k="unit"><option value="reps">Reps</option><option value="secs" ${e.unit==='secs'?'selected':''}>Seconds</option></select></label><label class="tiny dim row"><input type="checkbox" data-k="each" ${e.each?'checked':''}> Each side</label></div><details class="fit-how"><summary>Steps and tip${e.how?.length?` (${e.how.length} steps)`:''}</summary><label class="tiny dim">Steps, one per line<textarea data-k="how" rows="4" maxlength="1800">${esc((e.how||[]).join('\n'))}</textarea></label><label class="tiny dim">Tip<textarea data-k="tip" rows="2" maxlength="300">${esc(e.tip||'')}</textarea></label></details></div>`;
 // ---------- progress ----------
 function weekly(){
   const out=[];const t=todayIso();
   for(let w=7;w>=0;w--){const to=isoAdd(t,-7*w),from=isoAdd(to,-6);const ds=F.day.filter(d=>d.date>=from&&d.date<=to&&(d.foods||[]).length);const tt=ds.map(d=>total(d.foods));out.push({from,to,n:ds.length,kcal:ds.length?tt.reduce((a,x)=>a+x.kcal,0)/ds.length:0,p:ds.length?tt.reduce((a,x)=>a+x.p,0)/ds.length:0})}
   return out;
 }
 function weightSvg(){
   const pts=[...F.day].filter(d=>d.weight&&d.date>=isoAdd(todayIso(),-90)).sort((a,b)=>a.date.localeCompare(b.date));
   if(pts.length<2)return `<p class="dim small">Weigh in a few mornings to see your trend.</p>`;
   const avg=pts.map((p,i)=>{const w=pts.slice(Math.max(0,i-6),i+1);return {date:p.date,w:p.weight,a:w.reduce((s,x)=>s+x.weight,0)/w.length}});
   const lo=Math.min(...avg.map(p=>Math.min(p.w,p.a)))-0.5,hi=Math.max(...avg.map(p=>Math.max(p.w,p.a)))+0.5;
   const t0=Date.parse(avg[0].date),t1=Math.max(t0+864e5,Date.parse(avg.at(-1).date));
   const X=d=>((Date.parse(d)-t0)/(t1-t0)*296+2).toFixed(1),Y=v=>((hi-v)/(hi-lo)*96+2).toFixed(1);
   return `<svg class="fit-chart" viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label="Weight from ${r1(avg[0].w)} to ${r1(avg.at(-1).w)} ${unit()}">${avg.map(p=>`<circle cx="${X(p.date)}" cy="${Y(p.w)}" r="1.8"/>`).join('')}<polyline points="${avg.map(p=>X(p.date)+','+Y(p.a)).join(' ')}"/></svg><div class="spread dim tiny"><span>${esc(longDate(avg[0].date))}</span><span>${r1(lo+0.5)}–${r1(hi-0.5)} ${unit()}</span></div>`;
 }
 function progressHtml(){
   const wk=weekly(), maxK=Math.max(1,...wk.map(w=>w.kcal)), g=F.plan;
   const ws=[...F.day].filter(d=>d.weight).sort((a,b)=>a.date.localeCompare(b.date));
   const avgIn=(a,b)=>{const x=ws.filter(d=>d.date>a&&d.date<=b);return x.length?x.reduce((s,d)=>s+d.weight,0)/x.length:null};
   const t=todayIso(),now=avgIn(isoAdd(t,-7),t),prev=avgIn(isoAdd(t,-14),isoAdd(t,-7));
   const lifts=[...new Set(F.lift.filter(l=>l.done).flatMap(l=>l.exercises.map(e=>e.name)))].map(n=>{const h=history(n,'9999-12-31');const b=h.map(x=>Math.max(0,...x.sets.map(e1rm)));return {n,cur:b[0]||0,old:b[Math.min(b.length-1,5)]||0,times:h.length}}).filter(x=>x.cur).sort((a,b)=>b.times-a.times).slice(0,8);
   return `<section class="glass fit-card"><div class="spread"><h3>Bodyweight</h3><span class="small">${now?`${r1(now)} ${unit()}`:''}${now&&prev?` · <span class="dim">${now-prev>=0?'+':''}${r1(now-prev)}/week</span>`:''}</span></div>${weightSvg()}<p class="dim tiny">Dots are weigh-ins; the line is the 7-day average, which evens out water weight.</p></section>
   <section class="glass fit-card"><h3>Weekly averages</h3><p class="dim tiny" style="margin-top:-4px">Calories per logged day${g?`, target ${fmt(g.kcal)}`:''}</p>${wk.map(w=>`<div class="fit-week"><span class="tiny dim">${esc(new Date(w.to+'T12:00:00Z').toLocaleDateString(undefined,{timeZone:'UTC',month:'short',day:'numeric'}))}</span><div class="fit-track"><i style="width:${(w.kcal/maxK*100).toFixed(1)}%"></i></div><span class="tiny">${w.n?`${fmt(w.kcal)} · ${fmt(w.p)} g`:'—'}</span></div>`).join('')}</section>
   ${musclesHtml()}
   <section class="glass fit-card"><h3>Strength</h3>${lifts.length?lifts.map(l=>`<div class="spread fit-row"><span>${esc(l.n)}</span><span class="small">${fmt(l.cur)} ${unit()} est. max${l.old&&l.cur!==l.old?` <span class="dim">${l.cur>l.old?'+':''}${fmt(l.cur-l.old)}</span>`:''}</span></div>`).join('')+'<p class="dim tiny">Estimated one-rep max from your best set, compared with about five sessions ago.</p>':'<p class="dim small">Finish a few workouts to see your strength trend.</p>'}</section>
   <button type="button" class="glass fit-card fit-due" data-act="fitPhotos">${ico('images')}<span class="grow"><b>Progress photos</b><small class="dim tiny">${(F.photo||[]).length?`${new Set(F.photo.map(p=>month(p.date))).size} month${new Set(F.photo.map(p=>month(p.date))).size===1?'':'s'} · compare side by side`:'Once a month, to see how much you grow'}${photoDue()?' · this month’s set is due':''}</small></span>${ico('chev')}</button>
   <button type="button" class="glass fit-card fit-due" data-act="fitReport">${ico('chart')}<span class="grow"><b>Weekly report</b><small class="dim tiny">What went well, what slipped, and three changes for next week</small></span>${ico('chev')}</button>
   ${goalLine()}
   <button type="button" class="btn ghost" data-act="fitSetup">Change goal and targets</button>`;
 }

 function draw(){
   if(!F)return;stopCam();stopPlate();
   const body=!F.plan||tab==='setup'?setupHtml():tab==='food'?foodHtml():tab==='train'?trainHtml():tab==='progress'?progressHtml():todayHtml();
   const note=F.offline||F.queued?`<p class="fit-off small" role="status">${F.offline?'Offline. ':''}${F.queued?`${F.queued} change${F.queued===1?'':'s'} saved on this phone, waiting to sync.`:'Showing the copy on this phone; changes sync when you’re back online.'}</p>`:'';
   show(F.plan&&tab!=='setup'?'':(F.plan?'Targets':'Set up'),note+(F.plan&&tab!=='setup'?tabs():'')+body,'tab:'+tab);
   if(!F.plan||tab==='setup')calc();
 }
 // Every Fitness screen keeps the same title, so the sheet's back button always returns to where Fitness was opened.
 // The same screen redrawn keeps its scroll position (ticking a set mid-workout mustn't jump to the top).
 let shown='';
 function show(sub,html,key=sub){
   SHEET_LIVE=null;
   const sh=$('#sheet'),y=key===shown&&sh.classList.contains('on')&&$('#sheetBody .fit')?sh.scrollTop:0;
   openSheet(`<h2>Fitness</h2><div class="fit">${sub?`<h3 class="fit-sub">${esc(sub)}</h3>`:''}${html}</div>`);
   shown=key;if(y)sh.scrollTop=y;
 }
 const hideKeep=()=>{for(const k of document.querySelectorAll('#sheetBody input[name=keep]'))k.closest('label').style.display='none'};
 // ---------- plate scanner: a slow move around the plate, the sharpest views side by side, read once ----------
 function sharp(g,w,h){const d=g.getImageData(0,0,w,h).data;let s=0,n=0;for(let y=1;y<h-1;y+=2)for(let x=1;x<w-1;x+=2){const i=(y*w+x)*4,c=d[i]+d[i+1]+d[i+2],gx=c-(d[i+4]+d[i+5]+d[i+6]),gy=c-(d[i+w*4]+d[i+w*4+1]+d[i+w*4+2]);s+=gx*gx+gy*gy;n++}return s/n}
 let plateCam=null;
 function stopPlate(){if(!plateCam)return;plateCam.stop=true;clearInterval(plateCam.t);plateCam.stream?.getTracks().forEach(t=>t.stop());plateCam=null}
 ACT.fitPlate=async()=>{
   stopCam();stopPlate();
   show('Scan my plate',`<div class="fit-live fit-plate"><video id="fitPlateVid" playsinline muted autoplay aria-label="Camera view"></video><div class="fit-plate-ring" id="fitPlateRing" hidden><span id="fitPlateLeft">4</span></div></div>
   <p class="small" id="fitPlateMsg" role="status" style="text-align:center;margin:10px 0">Starting the camera…</p>
   <ol class="small fit-steps"><li>Start above the plate, then tap <b>Scan</b>.</li><li>Slowly move down and around to the side for 4 seconds, like you’re filming it.</li><li>A fork, can or your hand in the shot helps it judge size.</li></ol>
   <button type="button" class="btn" id="fitPlateGo" data-act="fitPlateGo" disabled>Scan</button>
   <div class="btns" style="margin-top:10px"><label class="btn ghost">${ico('images')} One photo instead<input type="file" accept="image/*" capture="environment" class="sr" data-act="fitPhoto" data-arg="meal"></label><button type="button" class="btn ghost" data-act="fitTab" data-arg="food">Back</button></div>
   <div id="fitMsg" class="small" role="status"></div>`,'plate');
   const say=t=>{const m=$('#fitPlateMsg');if(m)m.textContent=t};
   try{const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}},audio:false});const v=$('#fitPlateVid');if(!v){stream.getTracks().forEach(t=>t.stop());return}plateCam={stream};v.srcObject=stream;try{await v.play()}catch{}say('Point it at your plate from above.');const b=$('#fitPlateGo');if(b)b.disabled=false}
   catch(x){say(x?.name==='NotAllowedError'?'Camera access is off for DayWeaver. Use one photo instead, or allow it in Settings.':'The camera isn’t available. Use one photo instead.')}
 };
 ACT.fitPlateGo=el=>{
   const v=$('#fitPlateVid');if(!plateCam||!v?.videoWidth)return;el.disabled=true;
   const W=640,H=Math.round(v.videoHeight*W/v.videoWidth),frames=[],t0=Date.now(),ring=$('#fitPlateRing'),left=$('#fitPlateLeft');if(ring)ring.hidden=false;
   const probe=document.createElement('canvas');probe.width=160;probe.height=Math.round(160*H/W);const pg=probe.getContext('2d',{willReadFrequently:true});
   plateCam.t=setInterval(()=>{
     if(!plateCam||!$('#sheet.on #fitPlateVid')){stopPlate();return}
     const c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').drawImage(v,0,0,W,H);pg.drawImage(c,0,0,probe.width,probe.height);
     frames.push({c,at:Date.now()-t0,s:sharp(pg,probe.width,probe.height)});
     const secs=Math.ceil((4000-(Date.now()-t0))/1000);if(left)left.textContent=Math.max(0,secs);
     if(Date.now()-t0>=4000){clearInterval(plateCam.t);stopPlate();finishPlate(frames,W,H)}
   },160);
   const m=$('#fitPlateMsg');if(m)m.textContent='Keep moving slowly around the plate…';navigator.vibrate?.(30);
 };
 async function finishPlate(frames,W,H){
   const m=$('#fitPlateMsg');if(m)m.textContent='Picking the clearest views…';
   // the sharpest frame from each quarter of the move: top-down at the start, side views at the end
   const pick=[0,1,2,3].map(q=>frames.filter(f=>f.at>=q*1000&&f.at<(q+1)*1000).sort((a,b)=>b.s-a.s)[0]).filter(Boolean);
   if(pick.length<2)return msg('That was too quick. Try again, or use one photo.');
   const cols=2,rows=Math.ceil(pick.length/2),out=document.createElement('canvas');out.width=W*cols;out.height=H*rows;const g=out.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,out.width,out.height);
   pick.forEach((f,i)=>g.drawImage(f.c,(i%cols)*W,Math.floor(i/cols)*H));
   const blob=await new Promise(r=>out.toBlob(r,'image/jpeg',0.82));
   ACT.fitPhoto(null,null,{ready:true,blob,mode:'plate'});
 }
 // ---------- restaurant mode: photo the menu, dishes ranked by what fits the rest of today ----------
 let menu=null;
 function ranked(){
   const g=target(todayIso()),t=total(dayOf(todayIso())?.foods),remK=g?Math.max(0,g.kcal-t.kcal):800,remP=g?Math.max(0,g.p-t.p):40;
   return (menu?.dishes||[]).map(d=>{
     const pS=Math.min(d.p,Math.max(remP,1))/Math.max(remP,25),kS=d.kcal<=remK?1-(remK-d.kcal)/(remK+1)*0.3:Math.max(0,1-(d.kcal-remK)/400),dens=Math.min(1,(d.p*4/Math.max(d.kcal,1))/0.4);
     const why=d.kcal<=remK?`Fits: leaves ${fmt(remK-d.kcal)} cal${remP?` · ${fmt(Math.min(d.p,remP))} of your ${fmt(remP)} g protein left`:''}`:`${fmt(d.kcal-remK)} over today’s calories${d.kcal>remK*1.4?' · eat half, box the rest':''}`;
     return {...d,score:0.45*pS+0.35*kS+0.2*dens,why,fits:d.kcal<=remK*1.05};
   }).sort((a,b)=>b.score-a.score);
 }
 function menuHtml(){
   const g=target(todayIso()),t=total(dayOf(todayIso())?.foods),remK=g?Math.max(0,g.kcal-t.kcal):null,remP=g?Math.max(0,g.p-t.p):null;
   const list=ranked(),best=list.slice(0,3),rest=list.slice(3);
   const card=(d,i,top)=>`<section class="glass fit-card ${top?'fit-best':''}"><div class="spread"><b>${esc(d.name)}</b>${d.price?`<span class="dim small">${esc(d.price)}</span>`:''}</div>
     <p class="small" style="margin:4px 0">${fmt(d.kcal)} cal · P ${fmt(d.p)} · C ${fmt(d.c)} · F ${fmt(d.f)}</p><p class="dim tiny" style="margin:0 0 ${d.swaps.length?6:8}px">${esc(d.why)}</p>
     ${d.swaps.length?`<p class="tiny fit-swaps">${d.swaps.map(w=>`<span>Ask: ${esc(w)}</span>`).join('')}</p>`:''}
     <button type="button" class="chip" data-act="fitMenuLog" data-arg="${i}">Log this</button></section>`;
   return `${remK!==null?`<p class="small"><b>${fmt(remK)} cal</b> and <b>${fmt(remP)} g protein</b> left today.</p>`:''}
   <div class="btns"><label class="btn">${ico('images')} ${menu?'Add another page':'Photo the menu'}<input type="file" accept="image/*" capture="environment" class="sr" data-act="fitMenuShot"></label>${menu?'<button type="button" class="btn ghost" data-act="fitMenuClear">New menu</button>':''}</div>
   <div id="fitMsg" class="small" role="status" style="min-height:18px;margin:6px 0"></div>
   ${menu?`<h3>Best fits</h3>${best.map((d,i)=>card(d,i,true)).join('')}${rest.length?`<h3>Everything else</h3>${rest.map((d,i)=>card(d,i+3,false)).join('')}`:''}<p class="dim tiny">Restaurant numbers are estimates from the menu. Big portions and butter vary; when in doubt, log a bit more.</p>`:'<p class="dim small">One page at a time, flat and in good light. Add more pages if the menu has them.</p>'}
   <button type="button" class="btn ghost" data-act="fitTab" data-arg="food">Back</button>`;
 }
 ACT.fitMenu=()=>show('Eating out',menuHtml(),'menu');
 ACT.fitMenuClear=()=>{menu=null;show('Eating out',menuHtml(),'menu')};
 ACT.fitMenuShot=async el=>{
   const f=el.files&&el.files[0];if(!f)return;el.value='';msg('Reading the menu… this can take 10–20 seconds');
   try{const j=await readPhoto(f,'menu');const have=new Set((menu?.dishes||[]).map(d=>d.name.toLowerCase()));menu={dishes:[...(menu?.dishes||[]),...j.dishes.filter(d=>!have.has(d.name.toLowerCase()))]};show('Eating out',menuHtml(),'menu')}
   catch(x){msg(x.offline||!navigator.onLine?'Reading a menu needs a connection.':x.message)}
 };
 ACT.fitMenuLog=el=>{const d=ranked()[Number(el.dataset.arg)];if(!d)return;draft={items:[{name:d.name,serving:'restaurant serving',kcal:d.kcal,p:d.p,c:d.c,f:d.f,qty:1,src:'photo',keep:false}]};show('Check and add',draftHtml(draft.items,'manual').replace('Make sure these match what you’re eating.','Estimated from the menu. Ate half? Change “How many” to 0.5.'))};
 // ---------- live barcode scanner ----------
 // The camera feeds frames to FitScan (or the phone's own reader where there is one) until two frames agree.
 let cam=null;
 function stopCam(){if(!cam)return;cam.stop=true;clearTimeout(cam.t);cam.stream?.getTracks().forEach(t=>t.stop());cam=null}
 ACT.fitLiveScan=async()=>{
   stopCam();
   show('Scan a barcode',`<div class="fit-live"><video id="fitVid" playsinline muted autoplay aria-label="Camera view"></video><i class="fit-live-box" aria-hidden="true"></i></div>
   <p class="small" id="fitLiveMsg" role="status" style="text-align:center;margin:10px 0">Starting the camera…</p>
   <p class="dim tiny" style="text-align:center;margin:0 0 12px">Hold the barcode inside the box, flat and in good light, about a hand’s width away.</p>
   <div class="btns"><label class="btn ghost">${ico('images')} Use a photo instead<input type="file" accept="image/*" capture="environment" class="sr" data-act="fitPhoto" data-arg="barcode"></label><button type="button" class="btn ghost" data-act="fitScanStop">Type the numbers</button></div>
   <div id="fitMsg" class="small" role="status"></div>`,'live');
   const say=t=>{const m=$('#fitLiveMsg');if(m)m.textContent=t};
   let stream;
   try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false})}
   catch(x){say(x?.name==='NotAllowedError'?'Camera access is off for DayWeaver. Allow it in Settings, or use a photo instead.':'The camera isn’t available. Use a photo or type the numbers.');return}
   const v=$('#fitVid');if(!v){stream.getTracks().forEach(t=>t.stop());return}
   cam={stream,last:'',hits:0};v.srcObject=stream;try{await v.play()}catch{}
   say('Looking for a barcode…');
   const det='BarcodeDetector' in window?(()=>{try{return new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e']})}catch{return null}})():null;
   const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true});
   const tick=async()=>{
     if(!cam||cam.stop)return;
     if(!$('#sheet.on #fitVid')){stopCam();return}  // left or closed the scanner
     if(v.videoWidth){
       let code='';
       try{
         if(det){const r=await det.detect(v);code=(r[0]?.rawValue||'').replace(/\D/g,'')}
         else{const W=Math.min(1600,v.videoWidth),H=Math.round(v.videoHeight*W/v.videoWidth),band=Math.round(H*0.36),y0=Math.round((H-band)/2);c.width=W;c.height=band;g.drawImage(v,0,y0*v.videoHeight/H,v.videoWidth,band*v.videoHeight/H,0,0,W,band);
           const px=g.getImageData(0,0,W,band).data,lum=new Uint8Array(W*band);for(let i=0,j=0;i<lum.length;i++,j+=4)lum[i]=(px[j]*77+px[j+1]*150+px[j+2]*29)>>8;code=FitScan.readFrame(lum,W,band)}
       }catch{}
       if(code){if(code===cam.last)cam.hits++;else{cam.last=code;cam.hits=1}
         if(cam.hits>=(det?1:2)){navigator.vibrate?.(60);stopCam();return lookup(code)}
         say('Hold steady…')}
     }
     cam.t=setTimeout(tick,det?150:90);
   };
   tick();
 };
 ACT.fitScanStop=()=>{stopCam();tab='food';draw();setTimeout(()=>$('#fitCodeIn')?.focus(),50)};
 // food database search (Open Food Facts) and AI estimates for anything typed
 let db=null;
 function dbHtml(){
   if(!db||db.q!==(draft?.q||''))return '';
   if(db.loading)return '<p class="dim small" role="status">Searching…</p>';
   if(db.error)return `<p class="small" role="status">${esc(db.error)}</p>`;
   if(!db.foods.length)return '<p class="dim small">Nothing found. Try fewer words, or tap “Estimate it”.</p>';
   return `<h3>From the food database</h3><section class="glass fit-card list">${db.foods.map((f,i)=>`<div class="li"><button type="button" class="grow fit-item" data-act="fitDbUse" data-arg="${i}">${esc(f.name)}${f.src==='usda'?' <span class="tag fit-src">USDA</span>':''}<small class="dim tiny">${esc(f.serving||'1 serving')} · ${fmt(f.kcal)} cal · P ${fmt(f.p)} · C ${fmt(f.c)} · F ${fmt(f.f)}</small></button></div>`).join('')}</section>`;
 }
 ACT.fitDbSubmit=(el,e)=>{e.preventDefault();if((draft?.q||'').length>=2)ACT.fitDb()};
 ACT.fitDb=async()=>{const q=draft?.q||'';db={q,loading:true,foods:[]};$('#fitDb').innerHTML=dbHtml();
   try{const j=await api('fit-search',{q});db={q,foods:j.foods}}catch(x){db={q,error:x.offline?'Searching needs a connection.':x.message,foods:[]}}
   const box=$('#fitDb');if(box)box.innerHTML=dbHtml()};
 ACT.fitDbUse=el=>{const f=db?.foods[Number(el.dataset.arg)];if(!f)return;draft={items:[{...f,qty:1,src:f.barcode?'barcode':'manual',keep:true}]};show('Add food',draftHtml(draft.items,'manual'))};
 ACT.fitGuess=async el=>{const q=draft?.q||'';el.disabled=true;const box=$('#fitDb');if(box)box.innerHTML='<p class="dim small" role="status">Estimating…</p>';
   try{const j=await api('fit-guess',{text:q});draft={items:[{...j.food,qty:1,src:'manual',keep:true}]};show('Check and add',draftHtml(draft.items,'manual').replace('Make sure these match what you’re eating.','An AI estimate for what you typed. Check it before adding.'))}
   catch(x){if(box)box.innerHTML=`<p class="small">${esc(x.offline?'Estimating needs a connection.':x.message)}</p>`;el.disabled=false}};
 const msg=t=>{const m=$('#fitMsg');if(m)m.textContent=t};

 // ---------- actions ----------
 ACT.openFit=async()=>{
   if(!on())return toast('That isn’t available.');
   if(!day)day=todayIso();
   show('','<p class="dim">Loading…</p>','loading');
   try{await load(true);await autoAdjust().catch(()=>{});draw()}catch(x){show('',`<p class="dim">${esc(x.message||'Couldn’t load. Check your connection.')}</p><button type="button" class="btn" data-act="openFit">Try again</button>`,'error')}
 };
 ACT.fitTab=el=>{tab=el.dataset.arg||'today';if(tab!=='food')draft=null;draw()};
 ACT.fitDay=el=>{const n=Number(el.dataset.arg)||0,next=isoAdd(day,n);if(next>todayIso())return;day=next;draw()};
 ACT.fitSetup=()=>{tab='setup';draw()};
 ACT.fitSeg=el=>{const [id,v]=el.dataset.arg.split('|');$('#'+id).value=v;el.parentNode.querySelectorAll('button').forEach(b=>{const o=b===el;b.classList.toggle('on',o);b.setAttribute('aria-checked',o)});
   if(id==='fpU'){const w=$('#fpW').value,g=$('#fpG').value;show(F.plan?'Targets':'Set up',setupHtml({...formPlan(),unit:v}),'tab:setup');$('#fpW').value=w;$('#fpG').value=g}
   if(id==='fpP')$('#fpByRow').hidden=v!=='date';calc()};
 ACT.fitCalc=()=>calc();
 ACT.fitManualNum=()=>{const a=$('#fpAuto');if(a)a.checked=false};
 ACT.fitPlanSave=async(el,e)=>{
   e.preventDefault();const t=calc(),p=formPlan(),v=k=>Number($('#fp_'+k)?.value)||0,w=Number($('#fpW').value);
   const kcal=p.auto&&t?t.kcal:v('kcal')||t?.kcal,mac=p.auto&&t?t:{p:v('p')||t?.p,c:v('c')||t?.c,f:v('f')||t?.f};
   if(!kcal)return toast('Enter your current and goal weight first');
   const r=await put('fitplan',{...p,...(F.plan?{id:F.plan.id,version:F.plan.version}:{}),kcal,p:mac.p,c:mac.c,f:mac.f,trainKcal:0,goal:t?.dir==='lose'?'cut':t?.dir==='maintain'?'maintain':'muscle',maint:t?.src==='measured'?t.maint:F.plan?.maint||null,adjusted:todayIso(),why:'',prev:null});
   if(!r)return;
   if(w&&dayOf(todayIso())?.weight!==w)await saveDay(todayIso(),d=>({...d,weight:w,wSrc:''}));
   toast('Targets saved');tab='today';draw();
 };
 ACT.fitWeigh=()=>{const d=dayOf(day);show('Weigh in',`<p class="dim small">${esc(label(day))}. Morning, after the bathroom, is the most consistent.</p><form data-act="fitWeighSave"><div class="field"><label for="fwW">Weight (${unit()})</label><input id="fwW" type="number" inputmode="decimal" step="any" min="40" max="900" value="${esc(d?.weight||latestWeight()||'')}" required></div><button class="btn">Save</button></form>${d?.weight?'<button type="button" class="btn ghost" style="margin-top:10px" data-act="fitWeighClear">Clear this day’s weight</button>':''}<button type="button" class="btn ghost" style="margin-top:10px" data-act="fitTab" data-arg="today">Back</button>`)};
 ACT.fitWeighSave=async(el,e)=>{e.preventDefault();const w=Number($('#fwW').value);if(await saveDay(day,d=>({...d,weight:w,wSrc:''}))){toast('Saved');tab='today';draw()}};
 ACT.fitWeighClear=async()=>{if(await saveDay(day,d=>({...d,weight:null}))){tab='today';draw()}};
 ACT.fitDel=async el=>{const id=el.dataset.arg;if(await saveDay(day,d=>({...d,foods:d.foods.filter(f=>f.id!==id)})))draw()};
 ACT.fitEdit=el=>{const f=dayOf(day)?.foods.find(x=>x.id===el.dataset.arg);if(!f)return;draft={edit:f.id,items:[{...f}]};show('Edit food',draftHtml(draft.items,f.src).replace(/Add to [^<]+<\/button><\/form>/,'Save changes</button></form>'));hideKeep()};
 ACT.fitSearch=el=>{draft={...(draft||{}),q:el.value};const pos=el.selectionStart;draw();const i=$('#fitQ');if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch{}}};
 ACT.fitFav=async el=>{const f=F.food.find(x=>x.id===el.dataset.arg);if(f&&await put('fitfood',{...f,fav:!f.fav}))draw()};
 ACT.fitUse=el=>{const f=F.food.find(x=>x.id===el.dataset.arg);if(!f)return;draft={items:[{...f,qty:1,src:'saved',savedId:f.id,keep:false}]};show('Add food',draftHtml(draft.items,'saved'));hideKeep()};
 ACT.fitRecent=el=>{const all=[];const seen=new Set(F.food.map(f=>f.name.toLowerCase()));for(const d of [...F.day].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30))for(const f of d.foods||[]){const k=f.name.toLowerCase();if(!seen.has(k)){seen.add(k);all.push(f)}}const q=(draft?.q||'').toLowerCase(),rec=all.filter(f=>!q||f.name.toLowerCase().includes(q)).slice(0,12),f=rec[Number(el.dataset.arg)];if(!f)return;draft={items:[{...f,id:'',qty:f.qty||1,src:f.src||'manual'}]};show('Add food',draftHtml(draft.items,'manual'))};
 ACT.fitManual=()=>{draft={items:[{name:'',serving:'',qty:1,kcal:'',p:'',c:'',f:'',src:'manual',keep:true}]};show('Add food',draftHtml(draft.items,'manual'))};
 ACT.fitDraftAdd=async(el,e)=>{
   e.preventDefault();if(!draft)return;
   const slot=$('#fdSlot').value, rows=[...el.querySelectorAll('section[data-i]')];
   const picked=rows.map(s=>{const i=Number(s.dataset.i),g=n=>s.querySelector(`[name=${n}]`);return {...draft.items[i],name:g('n').value.trim(),serving:g('s').value.trim(),qty:Number(g('q').value)||1,kcal:Number(g('kcal').value)||0,p:Number(g('p').value)||0,c:Number(g('c').value)||0,f:Number(g('f').value)||0,slot,on:!g('on')||g('on').checked,keep:g('keep')?.checked}}).filter(x=>x.on&&x.name);
   if(!picked.length)return toast('Nothing to add');
   const btn=el.querySelector('button.btn');if(btn)btn.disabled=true;
   if(draft.edit){const x=picked[0];if(await saveDay(day,d=>({...d,foods:d.foods.map(f=>f.id===draft.edit?{...f,name:x.name,serving:x.serving,qty:x.qty,kcal:x.kcal,p:x.p,c:x.c,f:x.f,slot}:f)}))){draft=null;tab='today';draw()}else if(btn)btn.disabled=false;return}
   const add=picked.map(x=>({id:fid(),name:x.name,kcal:r0(x.kcal),p:r1(x.p),c:r1(x.c),f:r1(x.f),qty:x.qty,serving:x.serving,slot,src:x.src||'manual',recipeId:x.recipeId||'',mealId:x.mealId||'',at:Date.now()}));
   const ok=await saveDay(day,d=>({...d,foods:[...d.foods,...add]}));
   if(!ok){if(btn)btn.disabled=false;return}
   for(const x of picked){
     if(x.savedId){const s=F.food.find(y=>y.id===x.savedId);if(s)await put('fitfood',{...s,uses:(s.uses||0)+1});continue}
     if(x.keep&&!F.food.some(f=>f.name.toLowerCase()===x.name.toLowerCase()))await put('fitfood',{name:x.name,serving:x.serving,kcal:x.kcal,p:x.p,c:x.c,f:x.f,barcode:x.barcode||'',recipeId:x.recipeId||'',uses:1});
   }
   const learned=picked.filter(x=>x.src==='photo'&&x.est>20);
   if(learned.length&&F.plan){let pl={...F.plan};for(const x of learned)pl.portions=FitMath.learn(pl,x.name,x.est,x.kcal*x.qty);await put('fitplan',pl)}
   toast(add.length>1?`Added ${add.length} foods`:'Added');draft=null;tab='today';draw();
 };
 async function readPhoto(file,mode){
   const fd=new FormData();fd.append('image',file.ready?file.blob:await shrinkShot(file),'fit.jpg');fd.append('mode',mode);
   const r=await fetch('/api/dw/fit-read',{method:'POST',credentials:'same-origin',body:fd}),j=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(j.error||'That photo couldn’t be read.');
   return j;
 }
 async function detectCode(file){
   if(!('BarcodeDetector' in window))return '';
   try{const bmp=await createImageBitmap(file),det=new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e']}),c=await det.detect(bmp);bmp.close?.();return (c[0]?.rawValue||'').replace(/\D/g,'')}catch{return ''}
 }
 async function lookup(code){
   msg('Looking up '+code+'…');
   try{const j=await api('fit-barcode',{code});draft={items:[{...j.food,qty:1,src:'barcode',keep:!j.saved,savedId:j.saved?F.food.find(f=>f.barcode===code)?.id:''}]};show('Add food',draftHtml(draft.items,'barcode'))}
   catch(x){msg(x.message)}
 }
 ACT.fitPhoto=async (el,e,given)=>{
   const f=given||(el.files&&el.files[0]),mode=given?given.mode:el.dataset.arg;if(!f)return;if(el?.value)el.value='';
   if(mode==='barcode'){msg('Reading the barcode…');let code=await detectCode(f);if(!code){try{code=(await readPhoto(f,'barcode')).code}catch(x){return msg(x.message)}}return lookup(code)}
   msg(mode==='meal'||mode==='plate'?'Looking at your plate… this takes a few seconds':'Reading the label…');
   try{
     const j=await readPhoto(f,mode);
     const meal=mode==='meal'||mode==='plate';
     draft={items:meal?j.items.map(x=>{const k=FitMath.portion(F.plan,x.name),sc=v=>k===1?v:Math.round(v*k*10)/10;return {...x,kcal:Math.round(sc(x.kcal)),p:sc(x.p),c:sc(x.c),f:sc(x.f),est:x.kcal,k,qty:1,src:'photo',keep:false}}):[{...j.food,qty:1,src:'label',keep:true}]};
     show('Check and add',draftHtml(draft.items,meal?'photo':'label'));
     if(draft.items.some(x=>x.k&&x.k!==1))$('#sheetBody form[data-act=fitDraftAdd]')?.insertAdjacentHTML('afterbegin','<p class="small fit-learned">Adjusted for how big your portions usually are, from your past corrections.</p>');
     if(meal&&j.ask&&draft.items[j.ask.item]){const it=draft.items[j.ask.item];draft.ask={...j.ask,base:{kcal:it.kcal,p:it.p,c:it.c,f:it.f}};
       $('#sheetBody form[data-act=fitDraftAdd]')?.insertAdjacentHTML('afterbegin',`<section class="glass fit-card fit-ask"><b>${esc(j.ask.question)}</b><div class="row" style="gap:8px;margin-top:8px">${j.ask.options.map((o,i)=>`<button type="button" class="chip" data-act="fitAsk" data-arg="${i}" aria-pressed="false">${esc(o.label)}</button>`).join('')}</div><p class="dim tiny" style="margin:6px 0 0">Changes ${esc(it.name)} below.</p></section>`)}
   }catch(x){msg(x.message)}
 };
 // the photo's question: scale that one food by the answer
 ACT.fitAsk=el=>{const a=draft?.ask;if(!a)return;const o=a.options[Number(el.dataset.arg)],sec=$(`#sheetBody section[data-i="${a.item}"]`);if(!o||!sec)return;
   for(const k of ['kcal','p','c','f']){const v=Math.round(a.base[k]*o.factor*10)/10;sec.querySelector(`[name=${k}]`).value=k==='kcal'?Math.round(v):v}
   el.parentNode.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===el));sec.scrollIntoView({block:'nearest'})};
 ACT.fitCode=(el,e)=>{e.preventDefault();const c=$('#fitCodeIn').value.replace(/\D/g,'');if(!/^\d{6,14}$/.test(c))return msg('Type all the numbers under the barcode: 6 to 14 digits.');lookup(c)};
 // a meal from the shared meal plan: one serving for me, macros from my saved copy of the recipe (or estimated once)
 ACT.fitPlanMeal=async el=>{
   const m=D.meal.find(x=>x.id===el.dataset.arg);if(!m)return;
   let base=m.recipeId&&F.food.find(f=>f.recipeId===m.recipeId);
   if(!base&&m.recipeId){el.disabled=true;el.textContent='Counting…';try{const j=await api('fit-recipe',{recipeId:m.recipeId});base=j.food;draft={items:[{...base,name:m.name,qty:1,src:'recipe',mealId:m.id,slot:m.slot,keep:true}]};return show('Check and add',draftHtml(draft.items,'photo').replace('These are estimates from the photo.','Estimated from the recipe’s ingredients.'))}catch(x){toast(x.message);base=null}}
   draft={items:[{...(base||{name:m.name,serving:'1 serving',kcal:'',p:'',c:'',f:''}),name:m.name,qty:1,src:base?'saved':'plan',savedId:base?.id||'',mealId:m.id,slot:m.slot,recipeId:m.recipeId||'',keep:!base&&!!m.recipeId}]};
   show('Add food',draftHtml(draft.items,'manual'));
 };
 // training
 const blank=()=>({w:0,r:0,done:false});
 function startFrom(r){
   lift={id:newId(),date:todayIso(),name:r?.name||'Workout',routineId:r?.id||'',startedAt:Date.now(),exercises:(r?.exercises||[]).map(e=>{const last=history(e.name,todayIso())[0];let w=last?Math.max(...last.sets.map(s=>s.w)):0,n=e.sets;const dl=deloading(e.name);if(dl&&w){w=Math.round(w*0.9/step())*step();n=Math.max(1,n-1)}return {id:fid(),name:e.name,deload:!!dl,sets:Array.from({length:n},()=>({w,r:0,done:false}))}}),done:false};
 }
 const keep=()=>{clearTimeout(liftT);liftT=setTimeout(()=>{if(lift&&!lift.done)put('fitlift',{...lift,minutes:lift.startedAt?Math.round((Date.now()-lift.startedAt)/60000):lift.minutes}).then(x=>{if(x&&lift&&x.id===lift.id)lift.version=x.version})},900)};
 ACT.fitStart=async el=>{startFrom(F.routine.find(r=>r.id===el.dataset.arg));const x=await put('fitlift',lift);if(x)lift={...lift,version:x.version};draw()};
 ACT.fitStarter=async el=>{const s=STARTERS.find(([n])=>n===el.dataset.arg);if(!s)return;if(await put('fitroutine',{name:s[0],exercises:s[1].map(([name,sets,reps])=>({name,sets,reps,rest:sets>=3&&/6-8/.test(reps)?150:90}))}))draw()};
 ACT.fitSet=el=>{const [i,j,k]=el.dataset.arg.split('.');const s=lift?.exercises[i]?.sets[j];if(!s)return;s[k]=Number(el.value)||0;keep()};
 ACT.fitSetDone=el=>{const [i,j]=el.dataset.arg.split('.').map(Number);const e=lift?.exercises[i],s=e?.sets[j];if(!s)return;s.done=el.checked;
   if(el.checked){if(!s.r){const plan=F.routine.find(x=>x.id===lift.routineId)?.exercises.find(x=>x.name===e.name);s.r=Number(String(plan?.reps||'').split('-')[0])||0}
     e.hint=nextSet(e,j);if(j+1<e.sets.length&&!e.sets[j+1].w)e.sets[j+1].w=s.w;
     const secs=F.routine.find(x=>x.id===lift.routineId)?.exercises.find(x=>x.name===e.name)?.rest||90;startRest(secs)}
   keep();draw()};
 ACT.fitRir=el=>{const [i,j]=el.dataset.arg.split('.').map(Number);const e=lift?.exercises[i],s=e?.sets[j];if(!s)return;s.rir=el.value===''?null:Number(el.value);if(s.done){e.hint=nextSet(e,j);draw()}keep()};
 ACT.fitAddSet=el=>{const e=lift?.exercises[el.dataset.arg];if(!e)return;const l=e.sets.at(-1);e.sets.push({...(l||blank()),done:false});keep();draw()};
 ACT.fitDropEx=el=>{lift.exercises.splice(Number(el.dataset.arg),1);keep();draw()};
 ACT.fitAddEx=(el,e)=>{e.preventDefault();const typed=$('#fitExName').value.trim();if(!typed)return;const n=canon(typed);if(n!==typed)toast('Added as '+n);const last=history(n,todayIso())[0],w=last?Math.max(...last.sets.map(s=>s.w)):0;lift.exercises.push({id:fid(),name:n,sets:Array.from({length:Math.max(1,last?.sets.length||(isCardio(n)?1:3))},()=>({w:isCardio(n)?0:w,r:0,done:false}))});keep();draw()};
 ACT.fitFinish=async()=>{
   clearTimeout(liftT);stopRest();
   lift.exercises=lift.exercises.map(e=>({...e,sets:e.sets.filter(s=>s.done||s.r)})).filter(e=>e.sets.length);
   if(!lift.exercises.length)return toast('Log at least one set first');
   const prs=lift.exercises.filter(e=>{const b=best(e.name,lift.date);return b&&Math.max(...e.sets.map(e1rm))>b+0.01}).map(e=>e.name);
   const mins=lift.startedAt?Math.round((Date.now()-lift.startedAt)/60000):lift.minutes||0,fin={...lift,done:true,minutes:mins};fin.kcal=liftBurn(fin);
   const x=await put('fitlift',fin);
   if(!x)return;
   const ended=lift.exercises.filter(e=>e.deload).map(e=>e.name.toLowerCase());
   if(ended.length&&F.plan)await put('fitplan',{...F.plan,deloads:(F.plan.deloads||[]).filter(d=>!ended.includes(d.name.toLowerCase()))});
   lift=null;gym=null;wake(false);toast((prs.length?'New best: '+prs.join(', '):ended.length?'Deload done. Back to normal weights next time.':'Workout saved')+(fin.kcal?` · about ${fmt(fin.kcal)} cal burned`:''));draw();
 };
 ACT.fitDiscard=async()=>{clearTimeout(liftT);stopRest();gym=null;wake(false);const id=lift?.id;lift=null;if(id&&F.lift.some(l=>l.id===id))await drop('fitlift',id);draw()};
 ACT.fitLiftDel=async el=>{if(await drop('fitlift',el.dataset.arg))draw()};
 ACT.fitRoutine=el=>{const r=F.routine.find(r=>r.id===el.dataset.arg);show(r?'Edit routine':'New routine',routineHtml(r))};
 ACT.fitRoutineRow=()=>$('#frRows').insertAdjacentHTML('beforeend',rowHtml({name:'',sets:3,reps:'8-12',rest:90}));
 ACT.fitRoutineSave=async(el,e)=>{e.preventDefault();const old=F.routine.find(r=>r.id===el.dataset.arg);
   const exercises=[...el.querySelectorAll('.fit-rrow')].map(r=>{const g=k=>r.querySelector(`[data-k=${k}]`).value;return {name:canon(g('name').trim()),sets:Number(g('sets'))||3,reps:g('reps')||'8-12',rest:Number(g('rest'))||90,unit:g('unit')==='secs'?'secs':'reps',each:r.querySelector('[data-k=each]').checked,how:g('how').split('\n').map(x=>x.replace(/^\s*\d+[.)]\s*/,'').trim()).filter(Boolean).slice(0,8),tip:g('tip').trim()}}).filter(x=>x.name);
   const days=[...el.querySelectorAll('[data-k=day]:checked')].map(x=>Number(x.value));
   if(await put('fitroutine',{...(old?{id:old.id,version:old.version}:{}),name:$('#frN').value,exercises,days,optional:$('#frOpt').checked})){tab='train';draw()}};
 ACT.fitRoutineDel=async el=>{if(await drop('fitroutine',el.dataset.arg)){tab='train';draw()}};
 function startRest(secs){stopRest();rest={until:Date.now()+secs*1000,t:setInterval(()=>{const n=$('#fitRestT');if(!n||!$('#sheet.on .fit')){stopRest();return}n.textContent=clock(rest.until-Date.now());if(Date.now()>=rest.until){stopRest();navigator.vibrate?.(200);const c=$('#sheetBody .fit-rest');if(c)c.remove()}},500)}}
 function stopRest(){if(rest)clearInterval(rest.t);rest=null}
 ACT.fitRest=()=>{stopRest();$('#sheetBody .fit-rest')?.remove()};
 // ---------- weekly self-adjusting targets ----------
 async function autoAdjust(){
   const w=FitMath.weekly(F.plan,F.day,todayIso(),burns());if(!w)return;
   const base={...F.plan,adjusted:todayIso(),maint:w.maintNew||F.plan.maint||null};
   if(w.changed)await put('fitplan',{...base,prev:{kcal:F.plan.kcal,p:F.plan.p,c:F.plan.c,f:F.plan.f},kcal:w.kcal,p:w.p,c:w.c,f:w.f,why:w.why,goal:w.dir==='lose'?'cut':w.dir==='maintain'?'maintain':'muscle'});
   else await put('fitplan',{...base,why:''});
 }
 function adjCard(){
   const p=F.plan;if(!p?.why||!p.adjusted||p.adjusted<isoAdd(todayIso(),-3)||day!==todayIso())return '';
   return `<section class="glass fit-card fit-adj"><b>Targets updated</b><p class="small" style="margin:4px 0 10px">${esc(p.why)}</p><div class="row" style="gap:8px">${p.prev?'<button type="button" class="chip" data-act="fitAdjUndo">Undo</button>':''}<button type="button" class="chip" data-act="fitAdjOk">Got it</button></div></section>`;
 }
 ACT.fitAdjOk=async()=>{if(await put('fitplan',{...F.plan,why:''}))draw()};
 ACT.fitAdjUndo=async()=>{const p=F.plan;if(!p.prev)return;if(await put('fitplan',{...p,...p.prev,prev:null,why:''})){toast('Back to your previous targets');draw()}};
 function goalLine(){
   const p=F.plan;if(!p?.goalW)return '';const t=FitMath.targets(p,F.day,todayIso(),burns());if(!t)return '';
   return `<section class="glass fit-card"><div class="spread"><b>Goal: ${esc(r1(p.goalW))} ${unit()}</b><span class="small">${t.dir==='maintain'?'At goal':`about ${t.weeks} week${t.weeks===1?'':'s'} to go`}</span></div><p class="dim tiny" style="margin:4px 0 0">${r1(t.cur)} ${unit()} now · ${t.dir==='maintain'?'holding':`${t.dir==='gain'?'gaining':'losing'} ${r1(t.wk)} ${unit()} a week`} · ${p.auto!==false?'targets adjust weekly':'weekly adjusting is off'}</p>${t.warn.map(w=>`<p class="small fit-warn">${esc(w)}</p>`).join('')}</section>`;
 }
 // ---------- deloads ----------
 const deloading=name=>(F.plan?.deloads||[]).find(d=>d.name.toLowerCase()===name.toLowerCase());
 // a lift whose last 3 normal sessions never beat the best before them (needs 4+ sessions, no deload in the last 3 weeks)
 function stalls(){
   const names=[...new Set(F.lift.filter(l=>l.done).flatMap(l=>l.exercises.map(e=>e.name)))];
   return names.filter(n=>{
     if(deloading(n))return false;
     const k=n.toLowerCase(),rows=F.lift.filter(l=>l.done).sort((a,b)=>b.date.localeCompare(a.date)).flatMap(l=>l.exercises.filter(e=>e.name.toLowerCase()===k).map(e=>({date:l.date,deload:e.deload,best:Math.max(0,...e.sets.map(e1rm))})));
     if(rows.some(r=>r.deload&&r.date>=isoAdd(todayIso(),-21)))return false;
     const normal=rows.filter(r=>!r.deload&&r.best);if(normal.length<4)return false;
     const recent=Math.max(...normal.slice(0,3).map(r=>r.best)),before=Math.max(...normal.slice(3).map(r=>r.best));
     return recent<=before+0.01;
   }).slice(0,3);
 }
 ACT.fitDeload=async el=>{const n=el.dataset.arg;if(!F.plan)return;if(await put('fitplan',{...F.plan,deloads:[...(F.plan.deloads||[]).filter(d=>d.name!==n),{name:n,from:todayIso()}]})){toast(n+': next session is a deload');draw()}};
 ACT.fitDeloadNo=el=>{hidden.add(el.dataset.arg);draw()};
 // ---------- gym mode ----------
 const voice=()=>'SpeechRecognition' in window||'webkitSpeechRecognition' in window;
 let lockScreen=null;
 async function wake(on){try{if(on&&!lockScreen&&navigator.wakeLock)lockScreen=await navigator.wakeLock.request('screen');else if(!on&&lockScreen){await lockScreen.release();lockScreen=null}}catch{}}
 function cur(){const e=lift.exercises[gym.i];if(!e)return {};const j=Math.min(gym.j,e.sets.length-1);return {e,s:e.sets[j],j}}
 function gymHtml(){
   if(!lift.exercises.length)return `<p class="dim">Add an exercise first.</p><button type="button" class="btn" data-act="fitGymExit">Back to the list</button>`;
   gym.i=Math.min(gym.i,lift.exercises.length-1);const {e,s,j}=cur(),plan=F.routine.find(x=>x.id===lift.routineId)?.exercises.find(x=>x.name===e.name);
   return `<div class="fit-gym">
   <div class="spread"><button type="button" class="iconbtn" data-act="fitGymEx" data-arg="-1" aria-label="Previous exercise" ${gym.i?'':'disabled'}><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><span class="dim small">Exercise ${gym.i+1} of ${lift.exercises.length}</span><button type="button" class="iconbtn" data-act="fitGymEx" data-arg="1" aria-label="Next exercise" ${gym.i<lift.exercises.length-1?'':'disabled'}>${ico('chev','')}</button></div>
   <h3 class="fit-gym-name">${esc(e.name)}${e.deload?' <span class="tag">Deload</span>':''}</h3>
   <p class="dim small" style="margin:0 0 12px">Set ${j+1} of ${e.sets.length}${plan?` · ${esc(rx(plan))}`:''}${aim(e.name,plan?.reps,lift.date,plan?.unit==='secs')?' · '+esc(aim(e.name,plan?.reps,lift.date,plan?.unit==='secs').split(' · ')[1]):''}</p>${howHtml(e.name,plan)}
   ${rest?`<div class="glass fit-card fit-rest" role="timer" aria-live="off"><span>Rest</span><b id="fitRestT">${clock(rest.until-Date.now())}</b><button type="button" class="chip" data-act="fitRest">Skip</button></div>`:''}
   <div class="fit-gym-grid ${isCardio(e.name)?'one':''}">
     ${isCardio(e.name)?'':`<div class="glass fit-card"><span class="dim small">${unit()}</span><b class="fit-gym-num">${r1(s.w)}</b><div class="fit-gym-pm"><button type="button" class="chip" data-act="fitGymAdj" data-arg="w.-1" aria-label="Less weight">−${step()}</button><button type="button" class="chip" data-act="fitGymAdj" data-arg="w.1" aria-label="More weight">+${step()}</button></div></div>`}
     ${isCardio(e.name)?`<div class="glass fit-card"><span class="dim small">Minutes</span><b class="fit-gym-num">${s.r||'–'}</b><div class="fit-gym-pm"><button type="button" class="chip" data-act="fitGymAdj" data-arg="r.-5" aria-label="Five minutes less">−5</button><button type="button" class="chip" data-act="fitGymAdj" data-arg="r.5" aria-label="Five minutes more">+5</button></div></div>`:`<div class="glass fit-card"><span class="dim small">${plan?.unit==='secs'?'Seconds':'Reps'}</span><b class="fit-gym-num">${s.r||'–'}</b><div class="fit-gym-pm"><button type="button" class="chip" data-act="fitGymAdj" data-arg="r.${plan?.unit==='secs'?-5:-1}" aria-label="One less rep">−${plan?.unit==='secs'?5:1}</button><button type="button" class="chip" data-act="fitGymAdj" data-arg="r.${plan?.unit==='secs'?5:1}" aria-label="One more rep">+${plan?.unit==='secs'?5:1}</button></div></div>`}
   </div>
   ${isCardio(e.name)||plan?.unit==='secs'?'':`<div class="fit-gym-rir"><span class="dim small">Reps left in the tank</span><div class="row">${RIR.slice(1).map(([k,n])=>`<button type="button" class="chip" data-act="fitGymRir" data-arg="${k}" aria-pressed="${s.rir===k}">${n}</button>`).join('')}</div></div>`}
   ${gym.hint?`<p class="small fit-hint" role="status">${esc(gym.hint)}</p>`:''}
   <button type="button" class="btn fit-gym-done" data-act="fitGymDone">${s.done?'Done ✓ · next set':'Done set'}</button>
   ${voice()?`<button type="button" class="btn ghost fit-mic ${gym.listening?'on':''}" data-act="fitMic" aria-pressed="${!!gym.listening}">${gym.listening?'Listening… tap to stop':(isCardio(e.name)?'Tap and say “30 minutes”':'Tap and say “185 for 8”')}</button><p class="dim tiny" id="fitHeard" role="status" style="text-align:center;min-height:18px">${esc(gym.heard||'Also: “same again”, “skip rest”, “next is incline dumbbell press”, “add lateral raises”')}</p>`:''}
   <div class="fit-gym-sets">${e.sets.map((x,k)=>`<span class="${k===j?'on':''} ${x.done?'done':''}">${r1(x.w)}×${x.r||'–'}</span>`).join('')}</div>
   <div class="btns"><button type="button" class="btn ghost" data-act="fitGymExit">List view</button><button type="button" class="btn ghost" data-act="fitFinish">Finish</button></div></div>`;
 }
 ACT.fitGym=()=>{const e=lift.exercises.findIndex(x=>x.sets.some(s=>!s.done));gym={i:Math.max(0,e),j:0,listening:false};const {e:ex}=cur();if(ex){const k=ex.sets.findIndex(s=>!s.done);gym.j=k<0?0:k}wake(true);draw()};
 ACT.fitGymExit=()=>{stopMic();gym=null;wake(false);draw()};
 ACT.fitGymEx=el=>{gym.i=Math.max(0,Math.min(lift.exercises.length-1,gym.i+Number(el.dataset.arg)));const k=lift.exercises[gym.i].sets.findIndex(s=>!s.done);gym.j=k<0?0:k;draw()};
 ACT.fitGymAdj=el=>{const [k,d]=el.dataset.arg.split('.');const {s}=cur();if(!s)return;s[k]=Math.max(0,r1((s[k]||0)+Number(d)*(k==='w'?step():1)));keep();draw()};
 function doneSet(){
   const {e,s,j}=cur();if(!s)return;
   if(!s.r){const plan=F.routine.find(x=>x.id===lift.routineId)?.exercises.find(x=>x.name===e.name);s.r=Number(String(plan?.reps||'').split('-')[0])||0}
   s.done=true;gym.hint=nextSet(e,j);if(j+1<e.sets.length){if(!e.sets[j+1].w)e.sets[j+1].w=s.w;gym.j=j+1}
   else if(gym.i+1<lift.exercises.length){gym.i++;const k=lift.exercises[gym.i].sets.findIndex(x=>!x.done);gym.j=k<0?0:k}
   const secs=F.routine.find(x=>x.id===lift.routineId)?.exercises.find(x=>x.name===e.name)?.rest||90;startRest(secs);navigator.vibrate?.(40);keep();
 }
 ACT.fitGymDone=()=>{doneSet();draw()};
 ACT.fitGymRir=el=>{const {s}=cur();if(!s)return;const v=Number(el.dataset.arg);s.rir=s.rir===v?null:v;keep();draw()};
 // what was said -> an action. Exported for tests.
 function heard(t){
   { const raw=String(t||'').toLowerCase().replace(/[.!?]+$/,'').trim(),g=raw.match(/^(?:next(?: up)?(?: is)?|switch to|go to|now|do|let'?s do)\s+(.+)$/),ad=raw.match(/^(?:add|start|also)\s+(.+)$/);
     if(ad&&/^(?:a |another |one more )?(?:set|round)$/.test(ad[1]))return {addSet:true};
     if(/^(?:another|one more) (?:set|round)$/.test(raw))return {addSet:true};
     if(ad)return {add:ad[1]};
     if(g&&!/^(?:exercise|one|set|lift|movement)$/.test(g[1]))return {go:g[1]}; }
   t=String(t||'').toLowerCase().replace(/pounds?|lbs?|kilos?|kg/g,'').replace(/\s+/g,' ').trim();
   const words={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20};
   t=t.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\b/g,w=>words[w]);
   let m=t.match(/(\d+(?:\.\d+)?)\s*(?:for|by|x|times|at)\s*(\d+)/);if(m)return {w:Number(m[1]),r:Number(m[2]),done:true};
   if(/\b(same|again|repeat)\b/.test(t))return {same:true,done:true};
   if(/\bskip\b.*\brest\b|\bskip\b|\bno rest\b/.test(t))return {skip:true};
   if(/\bnext\b/.test(t))return {next:true};
   if(/\b(back|previous)\b/.test(t))return {prev:true};
   m=t.match(/^(\d+)\s*reps?$/);if(m)return {r:Number(m[1]),done:true};
   m=t.match(/^(\d+)\s*(?:min|mins|minutes?)$/);if(m)return {r:Number(m[1]),done:true};
   m=t.match(/^(\d)\s*(?:left|in the tank|in reserve|more)$/);if(m)return {rir:Math.min(4,Number(m[1]))};
   if(/\b(done|finished|got it|that'?s it)\b/.test(t))return {done:true};
   m=t.match(/^(\d+(?:\.\d+)?)$/);if(m)return Number(m[1])>30?{w:Number(m[1])}:{r:Number(m[1])};
   return null;
 }
 let rec=null;
 function stopMic(){try{rec?.abort()}catch{}rec=null;if(gym)gym.listening=false}
 ACT.fitMic=()=>{
   if(gym.listening){stopMic();return draw()}
   const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return;
   rec=new SR();rec.lang='en-US';rec.interimResults=false;rec.continuous=false;rec.maxAlternatives=3;
   rec.onresult=ev=>{
     const alts=[...ev.results[0]].map(a=>a.transcript);let a=null,said=alts[0];for(const x of alts){a=heard(x);if(a){said=x;break}}
     gym.heard=a?'Heard “'+said.trim()+'”':'Didn’t get “'+said.trim()+'”. Try “185 for 8”.';
     if(a){const {e,s,j}=cur();
       if(a.rir!==undefined){const {s}=cur();if(s){s.rir=a.rir;gym.heard=`Heard: ${a.rir>=4?'4+':a.rir} left`;keep()}}
       else if(a.addSet){const e=lift.exercises[gym.i];if(e){const l=e.sets.at(-1);e.sets.push({...(l||blank()),done:false});gym.j=e.sets.length-1;gym.heard='Added a set';keep()}}
       else if(a.go||a.add){const n=canon(a.go||a.add),i=lift.exercises.findIndex(x=>x.name.toLowerCase()===n.toLowerCase());if(i>=0&&!a.add){gym.i=i;const k=lift.exercises[i].sets.findIndex(x=>!x.done);gym.j=k<0?0:k;gym.heard='Switched to '+n}else if(i>=0){gym.i=i;gym.j=0;gym.heard=n+' is already in this workout'}else{const last=history(n,todayIso())[0],w=last&&!isCardio(n)?Math.max(...last.sets.map(x=>x.w)):0;lift.exercises.push({id:fid(),name:n,sets:Array.from({length:isCardio(n)?1:Math.max(1,last?.sets.length||3)},()=>({w,r:0,done:false}))});gym.i=lift.exercises.length-1;gym.j=0;gym.heard='Added '+n;keep()}}
       else if(a.skip)ACT.fitRest();else if(a.next)ACT.fitGymEx({dataset:{arg:'1'}});else if(a.prev)ACT.fitGymEx({dataset:{arg:'-1'}});
       else{if(a.same&&j>0){s.w=e.sets[j-1].w;s.r=e.sets[j-1].r}if(a.w!==undefined)s.w=a.w;if(a.r!==undefined)s.r=a.r;if(a.done)doneSet();keep()}}
     stopMic();draw();
   };
   rec.onerror=ev=>{gym.heard=ev.error==='not-allowed'?'Microphone access is off for DayWeaver.':'Didn’t catch that. Tap and try again.';stopMic();draw()};
   rec.onend=()=>{if(gym?.listening){gym.listening=false;draw()}};
   try{rec.start();gym.listening=true;gym.heard='';draw()}catch{gym.heard='The microphone isn’t available right now.';draw()}
 };
 // ---------- monthly progress photos ----------
 const POSES=[['front','Front'],['side','Side'],['back','Back']];
 const month=iso=>iso.slice(0,7);
 const photoDue=()=>!(F.photo||[]).some(p=>month(p.date)===month(todayIso()));
 const src=(p,small)=>`/api/dw/fit-photo?id=${encodeURIComponent(p.id)}${small?'&s=t':''}`;
 const mName=m=>new Date(m+'-15T12:00:00Z').toLocaleDateString(undefined,{timeZone:'UTC',month:'long',year:'numeric'});
 const mShort=m=>new Date(m+'-15T12:00:00Z').toLocaleDateString(undefined,{timeZone:'UTC',month:'short',year:'numeric'});
 function statsOn(iso){
   const w=[...F.day].filter(d=>d.weight&&d.date<=iso).sort((a,b)=>b.date.localeCompare(a.date))[0]?.weight;
   const lifts=['bench','squat','deadlift'].map(k=>{const n=[...new Set(F.lift.flatMap(l=>l.exercises.map(e=>e.name)))].find(x=>x.toLowerCase().includes(k));if(!n)return null;const b=Math.max(0,...F.lift.filter(l=>l.date<=iso).flatMap(l=>l.exercises.filter(e=>e.name===n).flatMap(e=>e.sets.map(e1rm))));return b?[n,b]:null}).filter(Boolean);
   return `${w?`${r1(w)} ${unit()}`:'No weigh-in yet'}${lifts.map(([n,b])=>` · ${esc(n)} ${fmt(b)}`).join('')}`;
 }
 function photosHtml(){
   const months=[...new Set((F.photo||[]).map(p=>month(p.date)))].sort();
   const a=draft?.pa&&months.includes(draft.pa)?draft.pa:months[0],b=draft?.pb&&months.includes(draft.pb)?draft.pb:months.at(-1);
   const pic=(m,pose)=>{const p=(F.photo||[]).filter(x=>month(x.date)===m&&x.pose===pose).sort((x,y)=>y.date.localeCompare(x.date))[0];return p?`<img src="${src(p)}" alt="${esc(pose)}, ${esc(mName(m))}" loading="lazy">`:`<span class="dim tiny">No ${pose}</span>`};
   const sel=(id,v)=>`<select id="${id}" data-act="fitPhotoPick" aria-label="${id==='fpa'?'Earlier month':'Later month'}">${months.map(m=>`<option value="${m}" ${m===v?'selected':''}>${esc(mShort(m))}</option>`).join('')}</select>`;
   const thisMonth=(F.photo||[]).filter(p=>month(p.date)===month(todayIso()));
   return `<p class="dim small">Once a month, same spot and light: front, side and back. Only your account can open these.</p>
   <section class="glass fit-card"><h3>${esc(mName(month(todayIso())))}</h3><div class="fit-poses">${POSES.map(([k,n])=>{const have=thisMonth.find(p=>p.pose===k);return `<label class="fit-pose">${have?`<img src="${src(have,true)}" alt="">`:ico('user')}<b>${n}</b><span class="dim tiny">${have?'Retake':'Take'}</span><input type="file" accept="image/*" capture="user" class="sr" data-act="fitPhotoTake" data-arg="${k}"></label>`}).join('')}</div><div id="fitMsg" class="small" role="status" style="min-height:18px;margin-top:6px"></div></section>
   ${months.length>1?`<section class="glass fit-card"><h3>Compare</h3><div class="fit-two">${sel('fpa',a)}${sel('fpb',b)}</div>
     ${POSES.map(([k,n])=>`<div class="fit-cmp"><div>${pic(a,k)}</div><div>${pic(b,k)}</div></div>`).join('')}
     <div class="fit-two small"><span>${statsOn(months.includes(a)?a+'-31':todayIso())}</span><span>${statsOn(b===month(todayIso())?todayIso():b+'-31')}</span></div></section>`:months.length===1?'<p class="dim small">Next month you’ll be able to compare side by side.</p>':''}
   ${months.length?`<h3>All months</h3>${months.slice().reverse().map(m=>`<section class="glass fit-card"><div class="spread"><b>${esc(mName(m))}</b><span class="dim tiny">${statsOn(m===month(todayIso())?todayIso():m+'-31')}</span></div><div class="fit-poses small">${POSES.map(([k])=>{const p=(F.photo||[]).filter(x=>month(x.date)===m&&x.pose===k)[0];return p?`<span class="fit-pose"><img src="${src(p,true)}" alt="${k}"><button type="button" class="tag" data-act="fitPhotoDel" data-arg="${esc(p.id)}" aria-label="Delete ${k} photo from ${esc(mName(m))}">Delete</button></span>`:'<span class="fit-pose dim tiny">—</span>'}).join('')}</div></section>`).join('')}`:''}
   <button type="button" class="btn ghost" data-act="fitTab" data-arg="progress">Back</button>`;
 }
 ACT.fitPhotos=()=>{if(F.offline)return toast('Progress photos need a connection.');show('Progress photos',photosHtml(),'photos')};
 ACT.fitPhotoPick=()=>{draft={...(draft||{}),pa:$('#fpa').value,pb:$('#fpb').value};show('Progress photos',photosHtml(),'photos')};
 async function shrinkTo(file,max,q){const bmp=await createImageBitmap(file);const k=Math.min(1,max/Math.max(bmp.width,bmp.height)),w=Math.round(bmp.width*k),h=Math.round(bmp.height*k);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(bmp,0,0,w,h);bmp.close?.();return {blob:await new Promise(r=>c.toBlob(r,'image/jpeg',q)),w,h}}
 ACT.fitPhotoTake=async el=>{
   const f=el.files&&el.files[0],pose=el.dataset.arg;if(!f)return;el.value='';msg('Saving…');
   try{
     const full=await shrinkTo(f,1600,0.85),th=await shrinkTo(f,480,0.75);  // redrawn on the phone: no location or camera data
     const fd=new FormData();fd.append('full',full.blob,'p.jpg');fd.append('thumb',th.blob,'t.jpg');fd.append('w',full.w);fd.append('h',full.h);fd.append('pose',pose);fd.append('date',todayIso());
     const r=await fetch('/api/dw/fit-photo',{method:'POST',credentials:'same-origin',body:fd}),j=await r.json().catch(()=>({}));
     if(!r.ok)throw Error(j.error||'That photo couldn’t be saved.');
     const old=(F.photo||[]).filter(p=>month(p.date)===month(todayIso())&&p.pose===pose);
     F.photo=[...(F.photo||[]).filter(p=>!old.includes(p)),j.item];
     for(const o of old)api('remove',{id:o.id,kind:'fitphoto'}).catch(()=>{});  // a retake replaces this month's photo
     show('Progress photos',photosHtml(),'photos');toast('Saved');
   }catch(x){msg(x.offline||!navigator.onLine?'Photos need a connection.':x.message)}
 };
 ACT.fitPhotoDel=async el=>{if(await drop('fitphoto',el.dataset.arg))show('Progress photos',photosHtml(),'photos')};
 // ---------- what can I make right now? ----------
 const STAPLE=/^(salt|pepper|black pepper|water|oil|olive oil|vegetable oil|cooking spray|ice)$/;
 const norm=x=>String(x||'').toLowerCase().replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim().split(' ').map(w=>w.length>3?w.replace(/(es|s)$/,''):w).join(' ');
 function pantryList(){
   const have=(D.inv||[]).filter(i=>(i.qty??1)>0).map(i=>norm(i.name)).filter(Boolean);
   const has=name=>{const n=norm(name);return !!n&&have.some(h=>h===n||h.includes(n)||n.includes(h))};
   const left=(()=>{const g=target(todayIso());return g?Math.max(0,g.p-total(dayOf(todayIso())?.foods).p):0})();
   const recipes=(D.recipe||[]).filter(r=>(r.ingredients||[]).length).map(r=>{
     const ing=r.ingredients.filter(i=>!STAPLE.test(norm(i.name))),got=ing.filter(i=>has(i.name)),miss=ing.filter(i=>!has(i.name));
     const m=F.food.find(f=>f.recipeId===r.id);
     return {r,got:got.length,total:ing.length,miss:miss.map(i=>i.name),m,cover:ing.length?got.length/ing.length:0};
   }).filter(x=>x.cover>=0.5).sort((a,b)=>(b.cover-a.cover)||((b.m?.p||0)-(a.m?.p||0))).slice(0,8);
   const quick=F.food.filter(f=>f.p>=15&&!f.recipeId&&has(f.name)).sort((a,b)=>b.p-a.p).slice(0,6);
   return {left,recipes,quick};
 }
 function pantryHtml(){
   const {left,recipes,quick}=pantryList();
   return `<p class="small">${left?`<b>${fmt(left)} g protein</b> left today.`:'Protein target hit for today.'} Nothing here changes the pantry.</p>
   ${quick.length?`<h3>Grab and go</h3><section class="glass fit-card list">${quick.map(f=>`<div class="li"><button type="button" class="grow fit-item" data-act="fitUse" data-arg="${esc(f.id)}">${esc(f.name)}<small class="dim tiny">${fmt(f.p)} g protein · ${fmt(f.kcal)} cal</small></button></div>`).join('')}</section>`:''}
   <h3>Cook from what you have</h3>${recipes.length?recipes.map(x=>`<section class="glass fit-card"><div class="spread"><b>${esc(x.r.name)}</b><span class="small">${x.m?`${fmt(x.m.p)} g protein`:`<button type="button" class="chip" data-act="fitEstimate" data-arg="${esc(x.r.id)}">Count protein</button>`}</span></div>
     <p class="dim tiny" style="margin:4px 0 0">You have ${x.got} of ${x.total} ingredients${x.miss.length?` · missing ${esc(x.miss.slice(0,3).join(', '))}${x.miss.length>3?'…':''}`:''}${x.m&&left?` · ${x.m.p>=left?'covers the rest of today':`${fmt(Math.max(0,left-x.m.p))} g left after`}`:''}</p></section>`).join(''):'<p class="dim small">No recipes with at least half their ingredients in the pantry. Keep the pantry list up to date and this gets smarter.</p>'}
   <button type="button" class="btn ghost" data-act="fitTab" data-arg="food">Back</button>`;
 }
 ACT.fitPantry=()=>show('What can I make?',pantryHtml(),'pantry');
 ACT.fitEstimate=async el=>{el.disabled=true;el.textContent='Counting…';try{const j=await api('fit-recipe',{recipeId:el.dataset.arg});await put('fitfood',{name:j.food.name,serving:'1 serving',kcal:j.food.kcal,p:j.food.p,c:j.food.c,f:j.food.f,recipeId:el.dataset.arg});show('What can I make?',pantryHtml(),'pantry')}catch(x){toast(x.offline?'Counting needs a connection.':x.message);el.disabled=false;el.textContent='Count protein'}};
 // ---------- sign-out: nothing of Fitness stays on the phone ----------
 if(typeof ACT.signout==='function'){const out=ACT.signout;ACT.signout=async(...a)=>{const id=ME?.id;if(id&&on()){const n=await store.pending(id);if(n&&!confirm(`${n} Fitness change${n===1?' hasn’t':'s haven’t'} synced yet. Signing out deletes ${n===1?'it':'them'} from this phone. Sign out anyway?`))return}await out(...a);if(id&&!ME){await store.wipe(id);F=null;lift=null;gym=null}}}
 return {on,load,suggest,total,e1rm,heard,liftBurn,parsePlan,rx,wipe:id=>store.wipe(id),reset:()=>{F=null;lift=null;draft=null;imp=null;coach=null;take=null;gym=null;menu=null;stopRest();stopCam();stopPlate();day='';tab='today'}};
})();
