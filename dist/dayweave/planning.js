// Local draft parser. Only explicitly submitted, structured choices go to the household.
const Planning=(()=>{
 const {chip,strip}=Refine,{plus,labels}=DWMatch;
 const heading=d=>fmtDate(d,{weekday:'short',month:'short',day:'numeric'});
 const note=t=>`<p class="small dim" style="margin:8px 0">${esc(t)}</p>`;
 const card=s=>`<section class="glass card" style="padding:15px;overflow-wrap:anywhere">${s}</section>`;
 const open=s=>{SHEET_LIVE=null;openSheet(s)};
 const btn=(act,text,arg='')=>`<button type="button" class="btn" data-act="${act}" data-arg="${esc(arg)}">${esc(text)}</button>`;
 const protect=f=>async(el={},e)=>{e?.preventDefault();if(el.disabled)return;el.disabled=true;try{await f(el)}catch(err){toast(err.message)}finally{el.disabled=false}};
 const field=(title,key,type,val,attrs='')=>`<div class="field"><label for="pln${key}">${title}</label><input id="pln${key}" type="${type}" value="${esc(String(val))}" ${attrs} required></div>`;
 const val=k=>$('#pln'+k).value;
 let data=null,draft,owner,pending=0;
 function local(goal,forId=ME.id){
   return Schedule25.forPeople(people(),true,goal,forId);
 }
 function timeline(plan){
   const {date,start,length,split,title}=plan,x=local(plan.goal,plan.forId).day(date);
   const item=(a,b,t)=>`<div style="padding:5px 12px;border-left:3px solid var(--dw-primary);margin:5px 0"><strong>${esc(t)}</strong><br><span class="small">${esc(restRange(a,b))}</span></div>`;
   return `<b>${esc(heading(date))}</b>`+(split?item(start,start+split,'Dinner'):'')+item(start+(split||0),start+length,title)+
    (plan.goal?note('Sleep minimum · '+restDuration(plan.goal)+' for '+nameOf(plan.forId)):'')+
    (!x.known?note('Work hours are unconfirmed. Check with each other before accepting.'):'')+(x.early?note('Check the following morning’s schedule.'):'')+
    (people().some(p=>!sleepPlan(p.id))?note('Some sleep settings are missing.'):'');
 }
 const activity=s=>[
   [/\b(movie|cinema|film)\b/,'Movie',120],[/\bbowling\b/,'Bowling',90],[/\bwalk\b/,'Walk',30],
   [/\bmini[- ]?golf\b/,'Mini golf',60],[/\bgame night\b/,'Game night',90],[/\bice cream\b/,'Ice cream',30],
   [/\bstargazing\b/,'Stargazing',60],[/\bcoffee\b/,'Coffee',45]
 ].find(([pattern])=>pattern.test(s));
 function parse(s,ds,prev){
   const match=activity(s),title=match?.[1]||prev?.title||'Movie';
   const words={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
   const text=s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g,w=>words[w]).replace(/(\d+) and a half/g,'$1.5').replace(/(\d)-(hour|minute)/g,'$1 $2');
   const goal=text.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\s*(?:of )?(?:my )?sleep|sleep(?: goal| minimum)?(?: of| is)?\s*(\d+(?:\.\d+)?)/);
   const movie=text.replace(goal?.[0]||'','').match(/(\d+(?:\.\d+)?)\s*(hour|hr|minute|min|h\b|m\b)/);
   const boundary=text.match(/\b(after|gets? off(?: at)?|finishes(?: at)?|ends at|from)\s+(\d{1,2})(?::(\d\d))?\s*(am|pm)?\b/);
   const start=boundary?((+boundary[2]%12)+(boundary[4]==='pm'||!boundary[4]&&(+boundary[2]>=12||+boundary[2]<9)?12:0))*60+Number(boundary[3]||0):prev?.after??1020;
   const split=/without dinner|skip dinner/.test(text)?0:/dinner|supper/.test(text)?60:prev?.split||0;
   const length=movie?Math.round(+movie[1]*(movie[2][0]==='h'?60:1)):match&&title!==prev?.title?match[2]:prev?.film||120;
   const minimum=goal?Math.round(60*Number(goal[1]||goal[2])):prev?.goal||0;
   const ctx={topic:'itinerary',title,ds,after:start,split,film:length,goal:minimum};
   if(!PARTNER)return {html:note('Link both accounts to plan together.')};
   if(!ds.length||ds.some(d=>d>plus(todayIso(),60))||length<15||length+split>720||minimum&&(minimum<60||minimum>960)||Number(boundary?.[2])>(boundary?.[4]?12:23)||start>=1440||Number(boundary?.[3])>59)return {html:note('Check your date and times. Try “Dinner and a 90 minute movie Friday after 5 PM”.')};
   const cal=local(minimum),options=[];
   for(const date of ds){
     if(date<todayIso())continue;
     const a=cal.fit(date,length+split,start,1439);
     if(a!==null)options.push({date,start:a,title,length:length+split,goal:minimum,forId:ME.id,split,known:cal.day(date).known});
   }
   options.sort((a,b)=>Number(b.known)-Number(a.known));
   ctx.options=options.slice(0,4);
   return {ctx,html:note('Starting from '+tfmt(start)+' · '+(split?'1h dinner + ':'')+restDuration(length)+' '+title.toLowerCase()+' · '+heading(ds[0])+(ds.length>1?' – '+heading(ds.at(-1)):''))
     +(ctx.options.map((p,i)=>card(timeline(p)+btn('plReview','Review proposal',i))).join('')||note('No opening fits. Try a shorter activity or another day.'))+note('Uses saved shifts, commitments and sleep settings. Any time you mention applies to this draft only.')};
 }
 function watchForm(type='sat',ctx={}){
   const choices=Object.keys(labels);
   if(!choices.includes(type))type='sat';
   const timed=['movie','evening'].includes(type);
   open(`<h2>Tell me when</h2>${note('Choose what to look for. Only confirmed work schedules count.')}
     <div style="display:grid;gap:7px">${choices.map(k=>`<button class="btn ${type===k?'':'ghost'}" data-act="plWatch" data-arg="${k}">${type===k?'✓ ':''}${labels[k]}</button>`).join('')}</div>
     <form data-act="plWatchSave" data-arg="${type}" style="margin-top:15px">
     ${timed?field('Earliest start','After','time',DWRest.hh(ctx.after??1020))+field('Minutes together','Length','number',ctx.minutes||(type==='movie'?120:60),'min="15" max="360"')+`<label class="row"><input type="checkbox" id="plnWeek" style="width:auto" ${ctx.week?'checked':''}> Through Sunday only</label>`+note('Checks openings through 11 PM, including saved sleep and travel buffers.'):note('Requires days marked off, vacation or PTO for both of you. Overnight shifts count on both dates.')}
     ${note('Checks the next six weeks in the background. Existing matches are included. Alerts follow your Dates and time together settings and quiet hours.')}
     <button class="btn">Save my alert</button></form>`);
 }
 function watchList(){
   const cal=local();
   return `<h2>Tell me when</h2>${strip(chip('plWatch','New alert'),chip('dwWatches','Refresh'),chip('openAssist','Ask DayWeaver'))}
   ${note('Personal alerts · new matching dates are grouped on each check. Times are shown in your household time zone.')}
   ${data.watches.map(w=>{
     const result=cal.matches(w);
     return card(`<b>${labels[w.type]}</b>`+note([w.active?'Watching':'Paused',w.length?restDuration(w.length)+' from '+tfmt(w.after):'',w.until?'Through '+heading(w.until):'Rolling 6 weeks'].filter(Boolean).join(' · '))+
     (result.length?strip(...result.slice(0,6).map(x=>chip('dayOpen',heading(x.d)+(x.start!=null?' · '+tfmt(x.start):''),x.d))):note('No current matches'))+
     strip(chip(w.active?'plPause':'plResume',w.active?'Pause':'Resume',w.id),chip('plRemove','Remove',w.id)));
   }).join('')||card(note('Save a question and DayWeaver will check it even when the app is closed.')+btn('plWatch','Choose an alert'))}`;
 }
 function offers(){
   const rows=data.offers;
   return `<div id="plBoard"><h2>Plan together</h2>${strip(chip('plNew','Propose a plan'),chip('dwOffers','Refresh'),chip('plPrompt','Plan with Ask'))}
     ${note('Only an accepted proposal goes on the shared calendar. A counterproposal needs a fresh yes.')}
     ${rows.map(o=>{
       const mine=o.sender===ME.id,active=['open','later'].includes(o.state);
       const status=!active?(o.state==='accepted'?'Confirmed':'Closed'):o.state==='later'?'Decide later':mine?'Waiting for '+nameOf(o.recipient):'Your turn';
       return card(`<p class="tiny dim">${esc(status)} · v${o.rev} · ${esc(nameOf(o.sender))}</p>`+timeline(o.plan)+
         (!active?(o.state==='accepted'?chip('dayOpen','See day',o.plan.date):''):mine?chip('plWithdraw','Withdraw',o.id):
           btn('plAccept','Accept & add to calendar',o.id)+strip(chip('plCounter','Suggest a change',o.id),o.state==='later'?'':chip('plLater','Decide later',o.id),chip('plWithdraw','Decline',o.id))));
     }).join('')||card(note('Start with an activity, then choose an opening that suits you both.')+btn('plNew','Propose a plan'))}</div>`;
 }
 const get=el=>data.offers.find(o=>o.id===el.dataset.arg);
 function form(plan={},row){
   draft={plan,row,owner:ME.id};
   const date=plan.date||plus(todayIso(),1),split=plan.split||0;
   open(`<h2>${row?'Suggest a change':'Plan together'}</h2>
   <form data-act="plPreview">
   ${field(split?'Activity after dinner':'Activity','Title','text',plan.title||'','maxlength="70" placeholder="Dinner by the water"')}
   ${field('Day','Date','date',date,`min="${todayIso()}" max="${plus(todayIso(),60)}"`)}
   ${field(split?'Dinner starts':'Start','Start','time',DWRest.hh(plan.start??1080))}
   ${split?field('Dinner minutes','Split','number',split,'min="15" max="360"'):''}
   ${field('Activity minutes','Length','number',(plan.length||90)-split,'min="15" max="720"')}
   <button class="btn">Check times & review</button></form>${strip(chip('dwOffers','All proposals'))}`);
 }
 function review(plan,row){
   const cal=local(plan.goal,plan.forId),now=todayIso();
   const choices=[];
   const changed=!row||['date','title','start','length','split'].some(k=>(plan[k]||0)!==(row.plan[k]||0));
   const ok=plan.date>=now&&cal.fit(plan.date,plan.length,plan.start,plan.start+plan.length)!==null&&plan.start+plan.length<1440;
   for(let i=0;i<15;i++){
     const d=plus(plan.date,i);if(d>plus(now,60)||d<now)continue;
     for(const hour of [1020,720,1140]){
       const a=cal.fit(d,plan.length,hour,1380);
       if(a===null||d===plan.date&&a===plan.start||choices.some(x=>x.date===d&&x.start===a))continue;
       choices.push({...plan,date:d,start:a,known:cal.day(d).known});
       if(i>0)break;
     }
   }
   choices.sort((a,b)=>Number(b.known)-Number(a.known));
   draft={plan,row,choices,owner:ME.id};
   open(`<h2>Review together</h2>${card(timeline(plan)+(!changed?note('Pick another opening below, or edit the activity, day and time.'):ok?note('Send to '+PARTNER.name+' for approval. No time is reserved yet.')+btn('plSend',row?'Send counterproposal':'Send proposal'):note('This time is unavailable. Pick another opening.')))}
    ${strip(chip('plEdit','Edit activity, day or time'),chip('dwOffers','All proposals'))}
    <h3>Other openings</h3>${choices.slice(0,5).map((x,i)=>`<button class="btn ghost" style="white-space:normal;margin:4px 0" data-act="plPick" data-arg="${i}">${esc(heading(x.date)+' · '+tfmt(x.start)+(x.known?'':' · Check work'))}</button>`).join('')||note('Try another date or a shorter activity.')}`);
 }


 async function fetchList(which,body,quiet=false){
   const id=ME.id,ticket=++pending;
   const res=await api('planning',body);
   if(id!==ME?.id||ticket!==pending)return;
   if(quiet&&(!$('#sheet.on #plBoard')||JSON.stringify(res.offers)===JSON.stringify(data?.offers)))return;
   data=res;owner=id;
   if(body?.action==='accept'){await loadData(['event']);refresh()}
   if(quiet){const scroll=$('#sheet').scrollTop;$('#plBoard').outerHTML=offers();$('#sheet').scrollTop=scroll}
   else open(which==='watch'?watchList():offers());
 }
 // Build the preview from an allowlist. Never copy a calendar row or a recipe object.
 function requestPreview(date,activity,length,recipe,day){
   const options=day.known?DWMatch.gaps(day.rows,1020,1439,length).slice(0,3).map(([start])=>[start,start+length]):[];
   return {date,activity,minutes:length,...(recipe?{recipe}:{}),options};
 }
 let preview;
 const recipeChoices=()=>D.recipe.filter(r=>r.name&&!r.private&&r.visibility!=='private');
 function aiForm(prev={}){
   preview=null;
   open(`<h2>Plan an evening</h2>${note('Find openings on this device. Optionally ask Weaver for ideas after checking times.')}
   <form data-act="aiCheck">
   ${field('Day','Evening','date',prev.date||plus(todayIso(),1),`min="${todayIso()}" max="${plus(todayIso(),60)}"`)}
   <div class="field"><label for="plnActivity">After dinner</label><select id="plnActivity">${['Movie','Walk','Bowling','Mini golf'].map(a=>`<option ${a===prev.activity?'selected':''}>${a}</option>`).join('')}</select></div>
   ${field('Activity minutes','Minutes','number',prev.duration||120,'min="15" max="300"')}
   ${note('Includes one hour for dinner. Looks for time after 5 PM.')}
   <div class="field"><label for="plnRecipe">Include a recipe title</label><select id="plnRecipe"><option value="">No recipe</option>${recipeChoices().map(r=>`<option value="${esc(r.id)}" ${r.id===prev.id?'selected':''}>${esc(r.name)}</option>`).join('')}</select></div>
   <button class="btn">Preview request</button></form>`);
 }
 function snapshot(input){
   const {date,activity,duration,id}=input;
   return requestPreview(date,activity,duration+60,recipeChoices().find(r=>r.id===id)?.name,
     PARTNER?local().day(date):{known:false});
 }
 function aiCheck(input){
   const payload=snapshot(input);
   preview={input,payload,owner:ME.id};
   const {date,activity,recipe,options,minutes}=payload;
   open(`<h2>Evening options</h2>${note('Calculated on this device. Nothing has been sent.')}
   ${card(`<b>${esc(date)} · ${minutes} minutes</b><p>Dinner${recipe?' · '+esc(recipe):''} + ${esc(activity)}</p>
   ${options.map(([a,b])=>note(restRange(a,b))).join('')||note(!PARTNER?'Link both accounts to plan together.':!local().day(date).known?'Confirm both work schedules to see openings.':'No opening fits. Try a shorter activity or another day.')}`)}
   ${note('Ask Weaver or choose a time below. Sharing times or a recipe title requires both partners’ permission.')}
   ${strip(chip('aiWeaver','Ask Weaver'),chip('aiEdit','Edit'),chip('openAssist','Back to Ask'))}
   ${options.length?'<h3>Review on this device</h3>'+note('Choose a time to review before sending a proposal.')+options.map(([a,b],i)=>btn('aiPick',restRange(a,b),i)).join(''):''}`);
 }
 function aiPick(el){
   if(preview?.owner!==ME.id)return;
   const {input,payload}=preview;
   if(input.date<todayIso())return aiForm();
   if(JSON.stringify(payload)!==JSON.stringify(snapshot(input))){aiCheck(input);toast('Availability or recipe changed. Review again.');return}
   const slot=payload.options[+el.dataset.arg];if(!slot)return;
   const {activity,recipe,date,minutes}=payload;
   review({date,start:slot[0],length:minutes,split:60,title:(activity+(recipe?' after '+recipe:'')).slice(0,70),forId:ME.id,known:true});
 }

 function install(){
   const respond=action=>protect(el=>{const o=get(el);return fetchList('offers',{action,id:o.id,rev:o.rev})});
   const manage=action=>protect(el=>fetchList('watch',{action,id:el.dataset.arg}));
   const guard=fn=>el=>{if(draft?.owner===ME.id)return fn(el)};
   Object.assign(ACT,{
    aiWeaver:()=>{if(preview?.owner!==ME.id)return;
      const fresh=snapshot(preview.input);
      if(JSON.stringify(fresh)!==JSON.stringify(preview.payload))return aiCheck(preview.input);
      Weaver.begin('Creative',`Suggest a dinner and ${fresh.activity.toLowerCase()} evening with 60 minutes for dinner and ${fresh.minutes-60} minutes for the activity.`,fresh)},
    aiPlan:()=>aiForm(),aiEdit:()=>{if(preview?.owner===ME.id)aiForm(preview.input)},aiPick,
    aiCheck:protect(()=>aiCheck({date:val('Evening'),activity:val('Activity'),duration:+val('Minutes'),id:val('Recipe')})),
    dwWatches:protect(()=>fetchList('watch')),dwOffers:protect(()=>fetchList('offers')),
    plWatch:el=>watchForm(el.dataset.arg),plPause:manage('pause'),plResume:manage('resume'),plRemove:manage('remove'),
    plWatchSave:protect(el=>fetchList('watch',{action:'watch',type:el.dataset.arg,...($('#plnLength')?{after:tmin(val('After')),length:+val('Length'),week:$('#plnWeek').checked}:{})})),
    plPrompt:()=>{DayGuide.open();DayGuide.ask('Find dinner and a two-hour movie this weekend')},
    plNew:()=>form(),plEdit:guard(()=>form(draft.plan,draft.row)),plPick:guard(el=>review(draft.choices[+el.dataset.arg],draft.row)),
    plCounter:el=>{const o=get(el);review(o.plan,o)},
    plPreview:protect(()=>{if(draft.owner!==ME.id)return;
      const split=$('#plnSplit')?+val('Split'):0;
      review({...draft.plan,date:val('Date'),start:tmin(val('Start')),length:+val('Length')+split,split,title:val('Title').trim()},draft.row)}),
    plSend:protect(()=>{if(draft.owner!==ME.id)return;
      const {row,plan}=draft;return fetchList('offers',{title:plan.title,date:plan.date,length:plan.length,start:plan.start,split:plan.split,goal:plan.goal,action:row?'counter':'offer',id:row?.id,rev:row?.rev})}),
    plLater:respond('later'),plAccept:respond('accept'),plWithdraw:respond('withdraw')
   });
   setInterval(()=>{if(!document.hidden&&ME&&ME.id===owner&&$('#sheet.on #plBoard')&&!$('#plBoard [disabled]'))fetchList('offers',undefined,true).catch(()=>{})},12000);
 }
 return {install,activity,parse,watchForm,review,resume:()=>preview?.owner===ME.id?aiCheck(preview.input):aiForm()};
})();

