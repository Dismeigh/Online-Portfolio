'use strict';
// Only a reviewed, single-use draft can reach the inference endpoint.
const Weaver=(()=>{
 const {chip}=Refine;
 const strip=(...items)=>'<div class="rf-strip" style="flex-wrap:wrap">'+items.join('')+'</div>';
 const names={openings:'Shared openings',meals:'Recent meal titles',pantry:'Pantry items',chores:'Shared tasks',pets:'Pet care tasks',recipe:'Selected recipe title',checkin:'My mood & energy',preferences:'My preferences',previous:'Previous answer excerpt'};
 const button=(a,t)=>`<button class="btn" type="button" data-act="${a}">${esc(t)}</button>`;
 const check=(key,text,on=false)=>`<label style="display:flex;gap:12px;align-items:center;min-height:44px;overflow-wrap:anywhere"><input id="wv-${key}" type="checkbox" style="width:20px;height:20px;flex:none" ${on?'checked':''}>${esc(text)}</label>`;
 const note=t=>`<p class="small dim" style="margin:10px 0">${esc(t)}</p>`;
 const card=t=>`<section class="glass card" style="padding:14px;white-space:pre-wrap;overflow-wrap:anywhere">${esc(t)}</section>`;
 const show=(title,html)=>{SHEET_LIVE=null;openSheet(`<h2>${ico('sparkles')} ${esc(title)}</h2>${html}`)};
 const quick=()=>strip(chip('openAssist','Quick · on device'),chip('wvPrivacy','AI & privacy'));
 let state;
 const active=()=>state&&state.owner===ME?.id;
 async function request(body,done){
   const s=state,marker=document.createElement('div');
   show('Weaver',note(body.action==='ask'?'Thinking…':'Checking permissions…')+strip(chip('openAssist','Use Quick')));
   $('#sheetBody').append(marker);
   const here=()=>active()&&s===state&&marker.isConnected&&$('#sheet').classList.contains('on');
   try{
     const r=body.action==='status'?await api('weaver'):await api('weaver',{account:s.owner,...body});
     if(body.action!=='ask'&&(!r.flags||!Array.isArray(r.allowed)))throw Error('Could not load Weaver permissions.');
     if(here())done(r);
   }catch(e){if(!here())return;
     const message=e.status&&!e.data?.error?'Weaver is unavailable (HTTP '+e.status+'). Please retry.':e.message;
     show('Weaver',note(message)+(body.action==='status'?button('wvRetry','Retry connection'):button('wvPrivacy','Check AI permissions'))+strip(chip('wvLocal','Continue on device')))}
 }
 function begin(mode,q='',plan=null,previous='',scopes=[]){
   state={owner:ME.id,mode,q:q.slice(0,480),plan,previous,scopes};
   request({action:'status'},r=>{state.status=r;if(mode==='Settings'||!r.flags.enabled)settings();else compose()});
 }
 function settings(){
   const {flags,ready}=state.status;
   show('AI & privacy',note('Weaver uses Cloudflare Workers AI. Quick stays on this device. You review every external request, including text you type. Never enter passwords or private notes.')+
   check('enabled','Enable external AI for my account',flags.enabled)+
   '<h3>Shared details</h3>'+note('Both partners must allow each category. Either partner can then choose it for a request. Turning off AI clears your permissions.')+
   Object.keys(names).map(k=>(k==='checkin'?'<h3>Personal details</h3>':'')+check(k,names[k],flags[k])).join('')+
   note('Optional preferences are saved on this device only when enabled. No chat history is saved by DayWeaver.')+
   `<div class="field"><label for="wvPref">Preferences, such as vegetarian meals</label><input autocomplete="off" maxlength="160" id="wvPref" value="${esc(Organize.get('wvPref'))}"></div>`+
   note(ready?'15 attempts per person per day, resetting at midnight UTC.':'AI unavailable. Quick still works.')+button('wvSave','Save permissions')+strip(chip('openAssist','Back to Ask')));
 }
 function save(){
   if(!active())return;
   const flags=Object.fromEntries(['enabled',...Object.keys(names)].map(k=>[k,$('#wv-'+k).checked]));
   const pref=flags.enabled&&flags.preferences?$('#wvPref').value.trim():'';
   request({action:'settings',flags},r=>{
     Organize.put('wvPref',pref);state.status=r;toast('AI settings saved');
     if(!r.flags.enabled){state=null;DayGuide.open();return}
     if(state.mode==='Settings')state.mode='Smart';
     compose();
   });
 }
 function details(){
   const d=todayIso(),ctx={},plan=state.plan;
   const safe=x=>!x.private&&!x.secret&&x.visibility!=='private'&&!x.busy;
   const list=(k,xs)=>{const text=xs.filter(safe).map(x=>x.name||x.title).filter(Boolean).slice(0,8).join(', ').slice(0,275);if(text)ctx[k]=text};
   if(plan){
     if(plan.options.length)ctx.openings=plan.date+' '+plan.options.map(([a,b])=>restRange(a,b)).join(', ');
     if(plan.recipe)ctx.recipe=plan.recipe;
   }else if(PARTNER){
     const cal=Schedule25.forPeople(people(),true),slots=[];
     for(let i=0;i<7;i++){
       const date=isoAdd(d,i),day=cal.day(date);
       if(day.known)for(const [a,b] of DWMatch.gaps(day.rows,540,1320,60).slice(0,2))slots.push(date+' '+restRange(a,b));
     }
     if(slots.length)ctx.openings=slots.slice(0,8).join(', ');
   }
   list('meals',D.meal.filter(x=>x.date<=d&&x.date>=isoAdd(d,-7)&&(!x.who?.length||people().every(p=>x.who.includes(p.id)))).sort((a,b)=>b.date.localeCompare(a.date)));
   list('pantry',D.inv.filter(x=>x.qty>0&&(!x.area||x.area==='pantry')&&(!x.expires||x.expires>=d)));
   const tasks=D.task.filter(x=>!x.done&&['both','either'].includes(x.assign));
   list('chores',tasks.filter(x=>!x.petId));list('pets',tasks.filter(x=>x.petId));
   const m=moodOf(ME.id),en=D.energy.filter(x=>x.owner===ME.id&&x.date===d).sort((a,b)=>b.updated-a.updated)[0];
   const checkin=[MOODS[m?.weather],en?.level?'Energy '+en.level+'/5':''].filter(Boolean).join(', ');
   if(checkin)ctx.checkin=checkin;
   // "My preferences": what you typed, plus what DayWeaver learned from your own choices (never your partner's private ones).
   const pref=[Organize.get('wvPref'),DWTastes.summary()].filter(Boolean).join(' ').slice(0,900);if(pref)ctx.preferences=pref;
   if(state.previous&&state.scopes.every(k=>state.status.allowed.includes(k)))ctx.previous=state.previous;
   return Object.fromEntries(Object.entries(ctx).filter(([k])=>state.status.allowed.includes(k)));
 }
 function compose(){
   if(!active())return;
   const s=state,r=s.status;
   if(!r.ready||!r.remaining){show('Weaver',note(r.ready?'Daily limit reached. Quick is still available.':'AI unavailable.')+button('wvLocal','Continue on device')+quick());return}
   s.fields=details();
   const pending=Object.keys(names).filter(k=>r.flags[k]&&!r.allowed.includes(k));
   show('Weaver · '+s.mode,note((s.mode==='Creative'?'Explore two different ideas.':'Ask about meals, schedules or home life.')+' '+r.remaining+' requests left today.')+
   `<div class="field"><label for="wvQ">Your request</label><textarea id="wvQ" rows="3" maxlength="480" autocomplete="off" placeholder="Help us plan a relaxed evening">${esc(s.q)}</textarea></div>`+
   (Object.keys(s.fields).length?'<h3>Include this time</h3>'+Object.keys(s.fields).map(k=>check(k,names[k],!!s.context?.[k])).join(''):note('Question only. Add optional details in AI & privacy.'))+
   (pending.length?note('Needs both partners’ permission — '+pending.map(k=>names[k]).join(', ')):'')+
   button('wvReview','Preview request')+quick());
 }
 function review(){
   if(!active())return;
   const s=state;s.q=$('#wvQ').value.trim();if(!s.q)return toast('Enter a question first.');
   s.context=Object.fromEntries(Object.entries(s.fields).filter(([k])=>$('#wv-'+k).checked));
   const payload={mode:s.mode,question:s.q,context:s.context};
   if(new TextEncoder().encode(JSON.stringify(payload)).length>2000)return toast('Shorten your request or select fewer details.');
   s.payload=payload;
   show('Review before sharing',note('Cloudflare Workers AI will receive this '+s.mode+' request once. Check your wording for personal information.')+
   card(s.q)+Object.entries(s.context).map(([k,v])=>'<h3>'+names[k]+'</h3>'+card(v)).join('')+
   strip(chip('wvEdit','Edit request'),chip('wvLocal','Use Quick'))+button('wvSend','Send once to Weaver'));
 }
 function send(){
   if(!active()||!state.payload)return;
   const s=state,payload=s.payload;delete s.payload;
   request({action:'ask',confirm:true,priorScopes:payload.context.previous?s.scopes:[],...payload},r=>{
     s.answer=r.answer;
     show('Weaver',card(r.answer)+note('Suggestion only. Check details before using it. '+r.remaining+' requests left.')+
     strip(chip('wvFollow','Follow up'),chip('wvAgain','Try another'),chip('wvPlan',s.plan?'Review times':'Plan an evening'),chip('dwOffers','Plan together'),chip('openAssist','Done')));
   });
 }
 Object.assign(ACT,{
   wvRetry:()=>{if(active())begin(state.mode,state.q,state.plan,state.previous,state.scopes)},wvPrivacy:()=>begin('Settings'),wvSave:save,wvReview:review,wvEdit:compose,wvSend:send,
   wvLocal:()=>{if(!active())return;const q=state.q;state=null;DayGuide.open();if(q)DayGuide.ask(q)},
   wvSmart:el=>{const q=$('#askQ')?.value.trim()||el.dataset.arg||'';
     if(q&&DayGuide.intent(q.toLowerCase())&&!/suggest|recommend|ideas?|creative|help|brainstorm|optimi[sz]e|inspire/i.test(q)){DayGuide.open();DayGuide.ask(q);return}
     begin('Smart',q)},
   wvCreative:el=>begin('Creative',$('#askQ')?.value.trim()||el.dataset.arg||''),
   wvFollow:()=>{if(active()&&state.answer)begin(state.mode,'',state.plan,state.answer.slice(0,800),[...new Set([...state.scopes,...Object.keys(state.context)])])},
   wvAgain:()=>{if(active())begin(state.mode,state.q,state.plan)},
   wvPlan:()=>{if(active()&&state.plan)Planning.resume();else ACT.aiPlan()}
 });
 return {begin};
})();
