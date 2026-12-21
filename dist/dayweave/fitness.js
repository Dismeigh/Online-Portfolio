'use strict';
// DayWeaver Fitness: one member's private meal, macro and workout tracker (lib/dayweave-fit.js). It only appears when
// `me` says fitness: true, which the server sends to that one member. Its records never enter D, the offline copy,
// Weaver, search, history or the bell: they're loaded here, on open, and kept in memory only.
// Looks: only theme variables and the shared classes (glass, card, seg, chip, btn, field), so every theme carries it.
const Fitness=(()=>{
 Object.assign(P,{dumbbell:'<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>'});
 const KINDS=['fitday','fitlift','fitfood','fitroutine','fitplan'];
 const SLOTS=[['breakfast','Breakfast'],['lunch','Lunch'],['dinner','Dinner'],['snack','Snacks']];
 let F=null,tab='today',day='',draft=null,lift=null,liftT=null,rest=null,coach=null,loading=null;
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
     const r=await api('data?kinds='+KINDS.join(',')+'&from=0000-01-01&to=9999-12-31');
     F={owner:ME.id,day:r.fitday||[],lift:r.fitlift||[],food:r.fitfood||[],routine:r.fitroutine||[],plan:(r.fitplan||[])[0]||null};
     return F;
   })();
   try{return await loading}finally{loading=null}
 }
 const list={fitday:'day',fitlift:'lift',fitfood:'food',fitroutine:'routine'};
 async function put(kind,item){
   if(!item.id)item={...item,id:newId()};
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
     toast(x.message);return null;
   }
 }
 async function drop(kind,id){
   try{await api('remove',{id,kind});F[list[kind]]=F[list[kind]].filter(x=>x.id!==id);return true}catch(x){toast(x.message);return false}
 }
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
 function setupHtml(){
   const pl=F.plan||{unit:'lb',goal:'muscle'};
   return `<p class="dim small">Just for you. Set a starting point — you can change any number later.</p>
   <form class="glass fit-card" data-act="fitPlanSave">
   <div class="seg" role="tablist" aria-label="Goal">${[['muscle','Build muscle'],['maintain','Maintain'],['cut','Lose fat']].map(([k,n])=>`<button type="button" role="tab" aria-selected="${pl.goal===k}" class="${pl.goal===k?'on':''}" data-act="fitGoal" data-arg="${k}">${n}</button>`).join('')}</div>
   <input type="hidden" id="fpGoal" value="${esc(pl.goal||'muscle')}">
   <div class="fit-two"><div class="field"><label for="fpW">Your weight</label><input id="fpW" type="number" inputmode="decimal" step="any" min="40" max="900" value="${esc(latestWeight()||'')}" data-act="fitSuggest"></div>
   <div class="field"><label for="fpU">Unit</label><select id="fpU" data-act="fitSuggest"><option value="lb" ${pl.unit!=='kg'?'selected':''}>lb</option><option value="kg" ${pl.unit==='kg'?'selected':''}>kg</option></select></div></div>
   <div class="fit-two">${[['kcal','Calories'],['p','Protein (g)'],['c','Carbs (g)'],['f','Fat (g)']].map(([k,n])=>`<div class="field"><label for="fp_${k}">${n}</label><input id="fp_${k}" type="number" inputmode="numeric" min="0" max="9000" value="${esc(F.plan?.[k]??'')}" required></div>`).join('')}</div>
   <div class="field"><label for="fp_t">Extra calories on workout days (optional)</label><input id="fp_t" type="number" inputmode="numeric" min="0" max="1500" value="${esc(F.plan?.trainKcal||'')}" placeholder="0"></div>
   <p class="dim tiny" id="fpHint">Enter your weight to fill these in. For building muscle that’s a small surplus and about 0.85 g protein per lb.</p>
   <button class="btn">Save targets</button></form>
   ${F.plan?'<button type="button" class="btn ghost" style="margin-top:10px" data-act="fitTab" data-arg="progress">Cancel</button>':''}`;
 }
 const latestWeight=()=>[...F.day].filter(d=>d.weight).sort((a,b)=>b.date.localeCompare(a.date))[0]?.weight||'';
 const target=iso=>{const p=F.plan;if(!p)return null;const trained=F.lift.some(l=>l.date===iso&&l.exercises?.some(e=>e.sets.some(s=>s.done)));return {...p,kcal:p.kcal+(trained?p.trainKcal||0:0),trained}};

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
   <section class="glass fit-card fit-sum"><div class="fit-big"><span class="fit-num">${fmt(Math.abs(left))}</span><span class="dim small">${left>=0?'calories left':'calories over'}${g?.trained&&g.trainKcal?' · workout day':''}</span></div>
   ${bar('Calories',t.kcal,g.kcal,'k')}${bar('Protein',t.p,g.p,'p')}${bar('Carbs',t.c,g.c,'c')}${bar('Fat',t.f,g.f,'f')}
   <p class="small" style="margin:10px 0 0">${pLeft>0?`${fmt(pLeft)} g protein to go${pLeft>=25?` — about ${Math.ceil(pLeft/30)} more high-protein serving${Math.ceil(pLeft/30)>1?'s':''}`:''}.`:'Protein target hit.'}</p></section>
   ${mine.length?`<section class="glass fit-card"><h3>From your meal plan</h3>${mine.map(m=>`<div class="spread fit-row"><span class="grow">${esc(m.name)}<small class="dim tiny" style="display:block">${esc(m.slot[0].toUpperCase()+m.slot.slice(1))}${m.recipeId&&F.food.some(f=>f.recipeId===m.recipeId)?' · macros saved':m.recipeId?' · counts from the recipe':''}</small></span><button type="button" class="chip" data-act="fitPlanMeal" data-arg="${esc(m.id)}">Log my serving</button></div>`).join('')}</section>`:''}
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
   <div class="fit-tiles">${tile('meal','images','Snap a meal','AI estimates it')}${tile('label','note','Scan a label','Reads Nutrition Facts')}${tile('barcode','list','Barcode','Photo of the barcode')}<button type="button" class="glass fit-card fit-tile" data-act="fitManual">${ico('plus')}<b>Quick add</b><span class="dim tiny">Type the numbers</span></button></div>
   <div id="fitMsg" class="small" role="status" style="min-height:20px;margin:2px 0 8px"></div>
   <form class="row" data-act="fitCode" style="gap:8px;margin-bottom:14px"><label for="fitCodeIn" class="sr">Barcode number</label><input id="fitCodeIn" inputmode="numeric" pattern="[0-9]{8,14}" placeholder="Or type barcode digits" class="grow"><button class="chip">Look up</button></form>
   <div class="field"><label for="fitQ">Search your foods</label><input id="fitQ" type="search" value="${esc(draft?.q||'')}" data-act="fitSearch" placeholder="Chicken, shake, rice…"></div>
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
   ['Legs',[['Back squat',3,'6-8'],['Romanian deadlift',3,'8-10'],['Leg press',3,'10-12'],['Leg curl',3,'10-12'],['Calf raise',3,'12-15']]],
   ['Upper',[['Bench press',3,'6-8'],['Barbell row',3,'6-8'],['Overhead press',3,'8-10'],['Lat pulldown',3,'10-12'],['Dumbbell curl',2,'10-12']]],
   ['Lower',[['Back squat',3,'6-8'],['Romanian deadlift',3,'8-10'],['Walking lunge',3,'10-12'],['Leg curl',3,'10-12'],['Calf raise',3,'12-15']]]];
 function history(name,before){
   const n=name.toLowerCase();
   return F.lift.filter(l=>l.date<before||(l.date===before&&l.id!==lift?.id)).filter(l=>l.exercises?.some(e=>e.name.toLowerCase()===n)).sort((a,b)=>b.date.localeCompare(a.date)).map(l=>({date:l.date,sets:l.exercises.find(e=>e.name.toLowerCase()===n).sets.filter(s=>s.r)}));
 }
 const best=(name,before)=>Math.max(0,...history(name,before).flatMap(h=>h.sets.map(e1rm)));
 // what to aim for next: all sets at the top of the rep range last time -> add weight, else add a rep
 function aim(name,reps,before){
   const last=history(name,before)[0]; if(!last||!last.sets.length)return '';
   const top=Number(String(reps||'').split('-').pop())||0, w=Math.max(...last.sets.map(s=>s.w));
   const all=top&&last.sets.every(s=>s.r>=top);
   return `Last: ${last.sets.map(s=>`${r1(s.w)}×${s.r}`).join(', ')} · ${all?`try ${r1(w+step())} ${unit()}`:`aim for one more rep at ${r1(w)}`}`;
 }
 function trainHtml(){
   const open=F.lift.find(l=>!l.done&&l.date>=isoAdd(todayIso(),-1));
   if(open&&(!lift||lift.id!==open.id))lift=structuredClone(open);
   if(lift&&!lift.done)return workoutHtml();
   const recent=[...F.lift].filter(l=>l.done).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8);
   return `<section class="glass fit-card"><h3>Start a workout</h3>${F.routine.length?F.routine.map(r=>`<div class="spread fit-row"><button type="button" class="grow fit-item" data-act="fitStart" data-arg="${esc(r.id)}">${esc(r.name)}<small class="dim tiny">${r.exercises.map(e=>esc(e.name)).slice(0,4).join(' · ')}${r.exercises.length>4?' …':''}</small></button><button type="button" class="tag" data-act="fitRoutine" data-arg="${esc(r.id)}" aria-label="Edit ${esc(r.name)}">Edit</button></div>`).join(''):'<p class="dim small">No routines yet. Add a starter or make your own.</p>'}
   <div class="btns"><button type="button" class="btn" data-act="fitStart" data-arg="">Empty workout</button><button type="button" class="btn ghost" data-act="fitRoutine" data-arg="">New routine</button></div></section>
   ${F.routine.length<3?`<section class="glass fit-card"><h3>Starter routines</h3><p class="dim tiny">Tap one to add it. Edit sets, reps and exercises any time.</p><div class="chips" style="display:flex;flex-wrap:wrap;gap:8px">${STARTERS.filter(([n])=>!F.routine.some(r=>r.name===n)).map(([n])=>`<button type="button" class="chip" data-act="fitStarter" data-arg="${esc(n)}">${n}</button>`).join('')}</div></section>`:''}
   ${recent.length?`<h3>Recent workouts</h3><section class="glass fit-card list">${recent.map(l=>{const vol=l.exercises.reduce((a,e)=>a+e.sets.filter(s=>s.done).reduce((b,s)=>b+s.w*s.r,0),0);return `<div class="li"><span class="grow">${esc(l.name)}<small class="dim tiny" style="display:block">${esc(label(l.date))} · ${l.exercises.length} exercises · ${fmt(vol)} ${unit()} moved${l.minutes?` · ${fmt(l.minutes)} min`:''}</small></span><button type="button" class="tag" data-act="fitLiftDel" data-arg="${esc(l.id)}" aria-label="Delete workout">✕</button></div>`}).join('')}</section>`:''}`;
 }
 function workoutHtml(){
   const r=F.routine.find(x=>x.id===lift.routineId), mins=lift.startedAt?Math.round((Date.now()-lift.startedAt)/60000):0;
   return `<div class="spread"><h3 style="margin:0">${esc(lift.name)}</h3><span class="dim small">${mins?mins+' min':''}</span></div>
   ${rest?`<div class="glass fit-card fit-rest" role="timer" aria-live="off"><span>Rest</span><b id="fitRestT">${clock(rest.until-Date.now())}</b><button type="button" class="chip" data-act="fitRest" data-arg="0">Skip</button></div>`:''}
   ${lift.exercises.map((e,i)=>{const plan=r?.exercises.find(x=>x.name===e.name),prior=best(e.name,lift.date),top=Math.max(0,...e.sets.map(e1rm));return `<section class="glass fit-card fit-ex" data-i="${i}">
     <div class="spread"><b>${esc(e.name)}</b>${prior&&top>prior+0.01?'<span class="tag fit-pr">New best</span>':''}</div>
     <p class="dim tiny" style="margin:2px 0 8px">${esc(aim(e.name,plan?.reps,lift.date)||(plan?`${plan.sets} × ${plan.reps}`:'First time logging this'))}</p>
     <div class="fit-sets"><span class="dim tiny">Set</span><span class="dim tiny">${unit()}</span><span class="dim tiny">Reps</span><span class="dim tiny">Done</span>
     ${e.sets.map((s,j)=>`<span class="small">${j+1}</span><input aria-label="${esc(e.name)} set ${j+1} weight" type="number" inputmode="decimal" step="any" min="0" max="2000" value="${s.w||''}" data-act="fitSet" data-arg="${i}.${j}.w"><input aria-label="${esc(e.name)} set ${j+1} reps" type="number" inputmode="numeric" min="0" max="300" value="${s.r||''}" data-act="fitSet" data-arg="${i}.${j}.r"><input type="checkbox" aria-label="Set ${j+1} done" ${s.done?'checked':''} data-act="fitSetDone" data-arg="${i}.${j}">`).join('')}</div>
     <div class="row" style="gap:8px;margin-top:8px"><button type="button" class="chip" data-act="fitAddSet" data-arg="${i}">${ico('plus')} Set</button><button type="button" class="chip" data-act="fitDropEx" data-arg="${i}">Remove</button></div></section>`}).join('')}
   <form class="row" data-act="fitAddEx" style="gap:8px;margin-bottom:14px"><label for="fitExName" class="sr">Exercise name</label><input id="fitExName" class="grow" maxlength="50" placeholder="Add an exercise" list="fitExList"><datalist id="fitExList">${[...new Set([...F.lift.flatMap(l=>l.exercises.map(e=>e.name)),...STARTERS.flatMap(([,a])=>a.map(x=>x[0]))])].map(n=>`<option value="${esc(n)}">`).join('')}</datalist><button class="chip">Add</button></form>
   <div class="btns"><button type="button" class="btn" data-act="fitFinish">Finish workout</button><button type="button" class="btn ghost" data-act="fitDiscard">Discard</button></div>`;
 }
 const clock=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
 function routineHtml(r){
   const ex=r?.exercises?.length?r.exercises:[{name:'',sets:3,reps:'8-12',rest:90}];
   return `<form data-act="fitRoutineSave" data-arg="${esc(r?.id||'')}">
   <div class="field"><label for="frN">Name</label><input id="frN" maxlength="40" value="${esc(r?.name||'')}" placeholder="Push day" required></div>
   <div id="frRows">${ex.map(e=>rowHtml(e)).join('')}</div>
   <button type="button" class="chip" data-act="fitRoutineRow" style="margin-bottom:14px">${ico('plus')} Exercise</button>
   <button class="btn">Save routine</button></form>${r?`<button type="button" class="btn bad" style="margin-top:10px" data-act="fitRoutineDel" data-arg="${esc(r.id)}">Delete routine</button>`:''}<button type="button" class="btn ghost" style="margin-top:10px" data-act="fitTab" data-arg="train">Back</button>`;
 }
 const rowHtml=e=>`<div class="glass fit-card fit-rrow"><input aria-label="Exercise" maxlength="50" value="${esc(e.name)}" placeholder="Exercise" data-k="name"><div class="fit-three"><label class="tiny dim">Sets<input type="number" min="1" max="12" value="${esc(e.sets)}" data-k="sets"></label><label class="tiny dim">Reps<input maxlength="10" value="${esc(e.reps)}" data-k="reps"></label><label class="tiny dim">Rest (s)<input type="number" min="0" max="900" step="15" value="${esc(e.rest)}" data-k="rest"></label></div></div>`;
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
   <section class="glass fit-card"><h3>Strength</h3>${lifts.length?lifts.map(l=>`<div class="spread fit-row"><span>${esc(l.n)}</span><span class="small">${fmt(l.cur)} ${unit()} est. max${l.old&&l.cur!==l.old?` <span class="dim">${l.cur>l.old?'+':''}${fmt(l.cur-l.old)}</span>`:''}</span></div>`).join('')+'<p class="dim tiny">Estimated one-rep max from your best set, compared with about five sessions ago.</p>':'<p class="dim small">Finish a few workouts to see your strength trend.</p>'}</section>
   <section class="glass fit-card"><h3>Weekly check-in</h3><div id="fitCoach" class="small" role="status">${coach?esc(coach):'<span class="dim">A short read on your week: food, weight and lifts together.</span>'}</div><button type="button" class="btn ghost" style="margin-top:10px" data-act="fitCoach">${coach?'Check again':'Check my week'}</button></section>
   <button type="button" class="btn ghost" data-act="fitSetup">Change targets</button>`;
 }

 function draw(){
   if(!F)return;
   const body=!F.plan||tab==='setup'?setupHtml():tab==='food'?foodHtml():tab==='train'?trainHtml():tab==='progress'?progressHtml():todayHtml();
   show(F.plan&&tab!=='setup'?'':(F.plan?'Targets':'Set up'),(F.plan&&tab!=='setup'?tabs():'')+body,'tab:'+tab);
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
 const msg=t=>{const m=$('#fitMsg');if(m)m.textContent=t};

 // ---------- actions ----------
 ACT.openFit=async()=>{
   if(!on())return toast('That isn’t available.');
   if(!day)day=todayIso();
   show('','<p class="dim">Loading…</p>','loading');
   try{await load(true);draw()}catch(x){show('',`<p class="dim">${esc(x.message||'Couldn’t load. Check your connection.')}</p><button type="button" class="btn" data-act="openFit">Try again</button>`,'error')}
 };
 ACT.fitTab=el=>{tab=el.dataset.arg||'today';if(tab!=='food')draft=null;draw()};
 ACT.fitDay=el=>{const n=Number(el.dataset.arg)||0,next=isoAdd(day,n);if(next>todayIso())return;day=next;draw()};
 ACT.fitSetup=()=>{tab='setup';draw()};
 ACT.fitGoal=el=>{$('#fpGoal').value=el.dataset.arg;el.parentNode.querySelectorAll('button').forEach(b=>{const o=b===el;b.classList.toggle('on',o);b.setAttribute('aria-selected',o)});ACT.fitSuggest()};
 ACT.fitSuggest=()=>{const s=suggest(Number($('#fpW')?.value),$('#fpU')?.value,$('#fpGoal')?.value);if(!s)return;for(const k of ['kcal','p','c','f'])$('#fp_'+k).value=s[k];$('#fpHint').textContent='Filled in from your weight. A starting point: if your weight doesn’t move the way you want in 2–3 weeks, change calories by about 150.'};
 ACT.fitPlanSave=async(el,e)=>{
   e.preventDefault();const v=k=>Number($('#fp_'+k).value);
   const w=Number($('#fpW').value);
   const r=await put('fitplan',{...(F.plan?{id:F.plan.id,version:F.plan.version}:{}),kcal:v('kcal'),p:v('p'),c:v('c'),f:v('f'),trainKcal:Number($('#fp_t').value)||0,unit:$('#fpU').value,goal:$('#fpGoal').value});
   if(!r)return;
   if(w&&!dayOf(todayIso())?.weight)await saveDay(todayIso(),d=>({...d,weight:w}));
   toast('Targets saved');tab='today';draw();
 };
 ACT.fitWeigh=()=>{const d=dayOf(day);show('Weigh in',`<p class="dim small">${esc(label(day))}. Morning, after the bathroom, is the most consistent.</p><form data-act="fitWeighSave"><div class="field"><label for="fwW">Weight (${unit()})</label><input id="fwW" type="number" inputmode="decimal" step="any" min="40" max="900" value="${esc(d?.weight||latestWeight()||'')}" required></div><button class="btn">Save</button></form>${d?.weight?'<button type="button" class="btn ghost" style="margin-top:10px" data-act="fitWeighClear">Clear this day’s weight</button>':''}<button type="button" class="btn ghost" style="margin-top:10px" data-act="fitTab" data-arg="today">Back</button>`)};
 ACT.fitWeighSave=async(el,e)=>{e.preventDefault();const w=Number($('#fwW').value);if(await saveDay(day,d=>({...d,weight:w}))){toast('Saved');tab='today';draw()}};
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
   toast(add.length>1?`Added ${add.length} foods`:'Added');draft=null;tab='today';draw();
 };
 async function readPhoto(file,mode){
   const fd=new FormData();fd.append('image',await shrinkShot(file),'fit.jpg');fd.append('mode',mode);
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
 ACT.fitPhoto=async el=>{
   const f=el.files&&el.files[0],mode=el.dataset.arg;if(!f)return;el.value='';
   if(mode==='barcode'){msg('Reading the barcode…');let code=await detectCode(f);if(!code){try{code=(await readPhoto(f,'barcode')).code}catch(x){return msg(x.message)}}return lookup(code)}
   msg(mode==='meal'?'Looking at your plate… this takes a few seconds':'Reading the label…');
   try{
     const j=await readPhoto(f,mode);
     draft={items:mode==='meal'?j.items.map(x=>({...x,qty:1,src:'photo',keep:false})):[{...j.food,qty:1,src:'label',keep:true}]};
     show('Check and add',draftHtml(draft.items,mode==='meal'?'photo':'label'));
   }catch(x){msg(x.message)}
 };
 ACT.fitCode=(el,e)=>{e.preventDefault();const c=$('#fitCodeIn').value.replace(/\D/g,'');if(!/^\d{8,14}$/.test(c))return msg('A barcode is 8 to 14 digits.');lookup(c)};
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
   lift={id:newId(),date:todayIso(),name:r?.name||'Workout',routineId:r?.id||'',startedAt:Date.now(),exercises:(r?.exercises||[]).map(e=>{const last=history(e.name,todayIso())[0];const w=last?Math.max(...last.sets.map(s=>s.w)):0;return {id:fid(),name:e.name,sets:Array.from({length:e.sets},()=>({w,r:0,done:false}))}}),done:false};
 }
 const keep=()=>{clearTimeout(liftT);liftT=setTimeout(()=>{if(lift&&!lift.done)put('fitlift',{...lift,minutes:lift.startedAt?Math.round((Date.now()-lift.startedAt)/60000):lift.minutes}).then(x=>{if(x&&lift&&x.id===lift.id)lift.version=x.version})},900)};
 ACT.fitStart=async el=>{startFrom(F.routine.find(r=>r.id===el.dataset.arg));const x=await put('fitlift',lift);if(x)lift={...lift,version:x.version};draw()};
 ACT.fitStarter=async el=>{const s=STARTERS.find(([n])=>n===el.dataset.arg);if(!s)return;if(await put('fitroutine',{name:s[0],exercises:s[1].map(([name,sets,reps])=>({name,sets,reps,rest:sets>=3&&/6-8/.test(reps)?150:90}))}))draw()};
 ACT.fitSet=el=>{const [i,j,k]=el.dataset.arg.split('.');const s=lift?.exercises[i]?.sets[j];if(!s)return;s[k]=Number(el.value)||0;keep()};
 ACT.fitSetDone=el=>{const [i,j]=el.dataset.arg.split('.').map(Number);const e=lift?.exercises[i],s=e?.sets[j];if(!s)return;s.done=el.checked;
   if(el.checked){if(!s.r){const plan=F.routine.find(x=>x.id===lift.routineId)?.exercises.find(x=>x.name===e.name);s.r=Number(String(plan?.reps||'').split('-')[0])||0}
     if(j+1<e.sets.length&&!e.sets[j+1].w)e.sets[j+1].w=s.w;
     const secs=F.routine.find(x=>x.id===lift.routineId)?.exercises.find(x=>x.name===e.name)?.rest||90;startRest(secs)}
   keep();draw()};
 ACT.fitAddSet=el=>{const e=lift?.exercises[el.dataset.arg];if(!e)return;const l=e.sets.at(-1);e.sets.push({...(l||blank()),done:false});keep();draw()};
 ACT.fitDropEx=el=>{lift.exercises.splice(Number(el.dataset.arg),1);keep();draw()};
 ACT.fitAddEx=(el,e)=>{e.preventDefault();const n=$('#fitExName').value.trim();if(!n)return;const last=history(n,todayIso())[0],w=last?Math.max(...last.sets.map(s=>s.w)):0;lift.exercises.push({id:fid(),name:n,sets:Array.from({length:Math.max(1,last?.sets.length||3)},()=>({w,r:0,done:false}))});keep();draw()};
 ACT.fitFinish=async()=>{
   clearTimeout(liftT);stopRest();
   lift.exercises=lift.exercises.map(e=>({...e,sets:e.sets.filter(s=>s.done||s.r)})).filter(e=>e.sets.length);
   if(!lift.exercises.length)return toast('Log at least one set first');
   const prs=lift.exercises.filter(e=>{const b=best(e.name,lift.date);return b&&Math.max(...e.sets.map(e1rm))>b+0.01}).map(e=>e.name);
   const x=await put('fitlift',{...lift,done:true,minutes:lift.startedAt?Math.round((Date.now()-lift.startedAt)/60000):0});
   if(!x)return;lift=null;toast(prs.length?'New best: '+prs.join(', '):'Workout saved');draw();
 };
 ACT.fitDiscard=async()=>{clearTimeout(liftT);stopRest();const id=lift?.id;lift=null;if(id&&F.lift.some(l=>l.id===id))await drop('fitlift',id);draw()};
 ACT.fitLiftDel=async el=>{if(await drop('fitlift',el.dataset.arg))draw()};
 ACT.fitRoutine=el=>{const r=F.routine.find(r=>r.id===el.dataset.arg);show(r?'Edit routine':'New routine',routineHtml(r))};
 ACT.fitRoutineRow=()=>$('#frRows').insertAdjacentHTML('beforeend',rowHtml({name:'',sets:3,reps:'8-12',rest:90}));
 ACT.fitRoutineSave=async(el,e)=>{e.preventDefault();const old=F.routine.find(r=>r.id===el.dataset.arg);
   const exercises=[...el.querySelectorAll('.fit-rrow')].map(r=>{const g=k=>r.querySelector(`[data-k=${k}]`).value;return {name:g('name').trim(),sets:Number(g('sets'))||3,reps:g('reps')||'8-12',rest:Number(g('rest'))||90}}).filter(x=>x.name);
   if(await put('fitroutine',{...(old?{id:old.id,version:old.version}:{}),name:$('#frN').value,exercises})){tab='train';draw()}};
 ACT.fitRoutineDel=async el=>{if(await drop('fitroutine',el.dataset.arg)){tab='train';draw()}};
 function startRest(secs){stopRest();rest={until:Date.now()+secs*1000,t:setInterval(()=>{const n=$('#fitRestT');if(!n||!$('#sheet.on .fit')){stopRest();return}n.textContent=clock(rest.until-Date.now());if(Date.now()>=rest.until){stopRest();navigator.vibrate?.(200);const c=$('#sheetBody .fit-rest');if(c)c.remove()}},500)}}
 function stopRest(){if(rest)clearInterval(rest.t);rest=null}
 ACT.fitRest=()=>{stopRest();$('#sheetBody .fit-rest')?.remove()};
 ACT.fitCoach=async el=>{el.disabled=true;const box=$('#fitCoach');if(box)box.textContent='Looking at your week…';try{const j=await api('fit-coach',{});coach=j.text;if(box)box.textContent=coach;el.textContent='Check again'}catch(x){if(box)box.textContent=x.message}el.disabled=false};
 return {on,load,suggest,total,e1rm,reset:()=>{F=null;lift=null;draft=null;coach=null;stopRest();day='';tab='today'}};
})();
