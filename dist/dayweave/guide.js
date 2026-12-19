// Local DayWeaver assistant. No network, storage, calendar writes or model keys.
const DayGuide=(()=>{
 const examples=[
  'When’s the next Saturday we’re both completely off?',
  'What nights can we have dinner together next week?',
  'Who has the most time to feed the pets tomorrow?',
  'Find a night for a movie without sacrificing my sleep goal.',
  'What ingredients do we need for this week’s dinners?',
  'How much sleep am I planning tonight?',
  'What’s happening tomorrow?',
  'What’s for dinner tonight?',
  'When are we both free this weekend?',
  'What chores are left?',
  'What can we make with what we have?',
  'What groceries do we need?',
  'Suggest a date night','What pet care is due?','Any car maintenance coming up?','Help us get ready for our trip'
 ];
 const short=d=>fmtDate(d,{weekday:'short',month:'short',day:'numeric'});
 const span=(a,b)=>restRange(a,b);
 const dates=(d,n)=>Array.from({length:n},(_,i)=>isoAdd(d,i));
 const dow=d=>new Date(d+'T12:00Z').getUTCDay();
 const p=s=>`<p class="small" style="margin:6px 0;overflow-wrap:anywhere">${esc(s)}</p>`;
 const hint=s=>`<p class="dim tiny" style="margin:7px 0">${esc(s)}</p>`;
 const label=s=>`<h3 style="margin:0 0 6px;font-size:17px">${esc(s)}</h3>`;
 const link=(act,title,d='')=>Refine.chip(act,title,d);
 const line=(d,title,sub='')=>`<button type="button" class="li" style="display:flex;width:100%;text-align:left;border-top:1px solid var(--line);padding:11px 0;align-items:center" data-act="dayOpen" data-arg="${esc(d)}"><span class="grow" style="overflow-wrap:anywhere"><span class="tiny dim">${esc(short(d))}</span><br><b>${esc(title)}</b>${sub?`<br><span class="small dim">${esc(sub)}</span>`:''}</span>${ico('chev')}</button>`;
 const weekPattern=/\b(sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?)s?\b/;
 const names=['sun','mon','tue','wed','thu','fri','sat'];
 function period(s,topic){
   const t=todayIso(),weekday=s.match(weekPattern),week=/next week\b/.test(s)?1:/last week\b/.test(s)?-1:0;
   const target=weekday?names.indexOf(weekday[1].slice(0,3)):-1;
   let ds;
   if(/\b\d{4}-\d\d-\d\d\b/.test(s)){
     const d=s.match(/\d{4}-\d\d-\d\d/)[0];if(!Number.isFinite(Date.parse(d))||isoAdd(d,0)!==d)return [];
     ds=[d];
   }else if(/day after tomorrow/.test(s))ds=[isoAdd(t,2)];
   else if(/\btomorrow\b/.test(s))ds=[isoAdd(t,1)];
   else if(/\byesterday\b/.test(s))ds=[isoAdd(t,-1)];
   else if(/\b(today|tonight|right now)\b/.test(s))ds=[t];
   else if(/\bweekend\b/.test(s))ds=dates(isoAdd(weekStart(/next weekend/.test(s)?1:0),5),2);
   else if(/\bweek\b/.test(s))ds=dates(weekStart(week),7);
   else if(target!==-1){
     const first=isoAdd(t,(target-dow(t)+7)%7||(/\bnext\b/.test(s)?7:0));
     ds=Array.from({length:topic==='off'&&/next|when/.test(s)?8:1},(_,i)=>isoAdd(first,7*i));
   }else if(/\bnext (\d+) days?\b/.test(s))ds=dates(t,Math.min(42,Number(s.match(/\bnext (\d+)/)[1])));
   else return null;
   return target===-1?ds:ds.filter(d=>dow(d)===target);
 }
 function subject(s){
   const has=id=>id&&s.split(/[^\p{L}\p{N}-]+/u).includes(id.toLowerCase().split(' ')[0]);
   if(/\b(we|us|both|our|together|everyone)\b/.test(s)||has(ME.name)&&has(PARTNER?.name))return 'both';
   if(has(PARTNER?.name)||/\b(she|her|my partner|girlfriend)\b/.test(s))return PARTNER?.id||'none';
   if(/\b(i|me|my|mine)\b/.test(s)||has(ME.name))return ME.id;
   return null;
 }
 function intent(s){
   if(/\b(add|change|move|reschedule|cancel|delete|set|create|mark|remind|send|save)\b/.test(s)&&!/how much time|move night/.test(s))return 'write';
   if(/ingredients?|shopping list for|groceries for|need for .*dinners?/.test(s))return 'ingredients';
   if(/\b(feed|feeding|fed|feedings)\b/.test(s))return 'feed';
   if(/\b(movie|film|cinema)\b/.test(s))return 'movie';
   if(/\b(off|days? off)\b/.test(s)&&!/\b(get|gets|getting) off\b/.test(s))return 'off';
   if(/dinner|supper/.test(s)&&/together|free|fit|when can|what nights|available/.test(s))return 'dinner';
   if(/\b(free|openings?|available|hang out|time together|time for|date night)\b/.test(s)&&!/suggest a date/.test(s))return 'free';
   if(/\b(sleep|bedtime|wake up|rest|bed)\b/.test(s))return 'sleep';
   if(/\b(shifts?|working|works?|schedule|clock out|get off)\b/.test(s))return 'work';
   if(/\b(dinner|lunch|breakfast|meals?|eating|supper)\b/.test(s))return 'meals';
   if(/\b(chores?|tasks?|responsibilities|to do)\b/.test(s))return 'chores';
   if(/pantry|what can .*make|what can .*cook/.test(s))return 'pantry';
   if(/shopping|grocer|pet care|maintenance|vehicle|garage|trip|packing|suggest a date|litter|vet|inspection|registration|vacation|travel|activities|something to do|what can we do/.test(s))return 'legacy';
   if(/happening|going on|plans?|agenda|calendar|appointments?|events?|what.*doing/.test(s))return 'agenda';
 }
 const scope=(ds)=>ds.length===1?short(ds[0]):short(ds[0])+' – '+short(ds.at(-1));
 const confirmedDay=(d,id)=>shiftsOn(d,id).some(x=>!x.pending&&['off','pto','vacation','scheduled','completed','sick'].includes(x.status));
 const working=(d,id)=>Daily.blocks(d).some(x=>x.act==='shiftOpen'&&x.who.includes(id));
 const unavailable=(d,id)=>!confirmedDay(d,id)||shiftsOn(d,id).some(x=>x.status==='sick'||x.pending);
 const loose={morning:[360,720],afternoon:[720,1020],evening:[1020,1260],tonight:[1140,1410]};
 function blocks(d,who){
   const ids=who.map(x=>x.id),rows=Refine.buffered(d).filter(x=>x.busy&&x.who.some(id=>ids.includes(id))).map(x=>[x.a,x.b,x.act==='shiftOpen'?'work':x.buffer?'prep or travel':x.act==='mealOpen'?'a meal':x.act==='taskOpen'?'a task':'a calendar block']);
   for(const x of D.plan)if(x.date===d&&x.status==='open'&&loose[x.part])rows.push([...loose[x.part],'a saved plan']);
   for(const x of D.surprise)if(x.date===d&&x.time)rows.push([tmin(x.time),tmin(x.time)+180,'reserved time']);
   for(const {id} of who){
     const plan=sleepPlan(id);if(!plan)continue;
     for(const w of restOn(d,id))rows.push([w.from,w.to,'sleep']);
     const base=DWRest.base(d);
     // Reserve the goal before the next shift or planned wake-up, even for a short manual night.
     for(const date of [d,isoAdd(d,1)]){
       const at=DWRest.base(date)-base;
       for(const s of shiftsOn(date,id).filter(x=>x.start&&x.status==='scheduled')){
         const wake=at+tmin(s.start)-plan.prep-plan.commute;
         rows.push([wake-plan.goal,wake,'sleep goal']);
       }
       const night=DWRest.night(plan,D.shift,id,date);
       if(night)rows.push([night.b-base-plan.goal,night.b-base,'sleep goal']);
     }
   }
   return rows.filter(([a,b])=>b>0&&a<1440).sort((a,b)=>a[0]-b[0]);
 }
 function gaps(rows,lo,hi){
   const out=[];let at=lo;
   for(const [a,b] of rows){if(at>=hi)break;if(a>at)out.push([at,Math.min(a,hi)]);at=Math.max(at,b)}
   if(hi>at)out.push([at,hi]);return out;
 }
 const nowMinute=()=>dayParts().hour*60+new Date().getMinutes();
 function openings(ctx,who){
   const {topic,ds,minutes}=ctx,film=topic==='movie',dinner=topic==='dinner';
   const missing=[],results=[],maybe=[],planned=[],blocked=new Set();
   for(const d of ds){
     if(d<todayIso())continue;
     const lo=Math.max(ctx.after??(dinner||film?1020:420),d===todayIso()?nowMinute():0),hi=ctx.before??(dinner?1260:1380);
     const unknown=who.filter(p=>unavailable(d,p.id));
     if(hi<=lo)continue;
     if(unknown.length)missing.push(short(d)+' · '+unknown.map(p=>p.name).join(' & '));
     const reserved=mealsOn(d).filter(m=>m.slot==='dinner');
     if(dinner&&reserved.length)planned.push(line(d,reserved.map(x=>x.name+(x.time?' · '+tfmt(tmin(x.time)):' · time open')).join(', '),'Dinner already planned'));
     const busy=blocks(d,who);
     for(const [a,b,why] of busy)if(a<hi&&lo<b)blocked.add(why);
     const windows=gaps(busy,lo,hi).filter(([a,b])=>b-a>=minutes).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));
     if(!windows.length)continue;
     const [a,b]=windows[0];
     const caveat=[];
     if(unknown.length)caveat.push('Check work for '+unknown.map(p=>p.name).join(' & '));
     if(who.some(p=>!sleepPlan(p.id)))caveat.push('Sleep settings incomplete');
     if(who.some(p=>!confirmedDay(isoAdd(d,1),p.id)&&!DWRest.night(sleepPlan(p.id),D.shift,p.id,d)))caveat.push('Next morning unconfirmed');
     if(D.plan.some(x=>x.date===d&&x.status==='open'&&x.part==='anytime'))caveat.push('Flexible plan that day');
     const title=film?span(a,a+minutes):span(a,b);
     const details=[film?'Movie · '+restDuration(minutes):restDuration(b-a)+' available',...caveat].join(' · ');
     if(unknown.length||film&&caveat.length)maybe.push(line(d,title,details));else results.push(line(d,title,details));
   }
   const noun=film?'Movie windows':dinner?'Dinner windows':'Free time';
   return label(noun+' · '+restDuration(minutes)+' minimum')+hint(scope(ds)+' · '+who.map(p=>p.name).join(' & '))+
    (planned.length?planned.join(''):'')+(results.join('')||p('No confirmed opening found in this range.'))+
    (maybe.length?'<details open><summary>Possible · needs checking</summary>'+maybe.slice(0,7).join('')+'</details>':'')+
    (missing.length&&!maybe.length?hint('Missing or unavailable work days · '+missing.slice(0,4).join(', ')):'')+
    (blocked.size?hint('Time reserved for '+[...blocked].join(', ')+'.'):'')+
    hint('Longest opening per day. Tap a date to double-check your calendar.');
 }
 function daysOff(ctx,who){
   const found=[],missing=[];
   for(const d of ctx.ds){
     if(who.some(p=>working(d,p.id)))continue;
     if(who.some(p=>!shiftsOn(d,p.id).some(s=>!s.pending&&['off','pto','vacation'].includes(s.status))||unavailable(d,p.id))){missing.push(d);continue}
     const plans=blocks(d,who).filter(x=>!['sleep','sleep goal','prep or travel'].includes(x[2]));
     if(ctx.clear&&(plans.length||plansOn(d).length))continue;
     found.push(line(d,who.length>1?'Both off work':'Off work',plans.length?'Other plans on the calendar':'No timed commitments recorded'));
     if(ctx.first)break;
   }
   return label(found.length?'Confirmed days off':'No confirmed match')+hint(scope(ctx.ds)+' · '+who.map(p=>p.name).join(' & '))+
     found.join('')+(missing.length?p('Unconfirmed or unavailable · '+missing.slice(0,5).map(short).join(', ')):'')+hint('Only explicit days off, PTO and vacation count. Overnight work counts on both dates.');
 }
 function feed(ctx,who){
   const out=[];
   for(const d of ctx.ds){
     const times=[...new Set(D.pet.flatMap(x=>x.feedTimes||[]))].sort();
     for(const time of times){
       const slot=d+'@'+time,pets=D.pet.filter(x=>x.feedTimes?.includes(time)),left=pets.filter(x=>!x.fed?.some(f=>f.slot===slot));
       const done=pets.filter(x=>!left.includes(x)),at=tmin(time);
       const logged=done.map(x=>{const f=x.fed.filter(y=>y.slot===slot).at(-1);return x.name+' · '+(f.sitter||nameOf(f.by)||'logged')+(f.pending?' (pending)':'')});
       const title=tfmt(at)+' · ';
       if(!left.length){out.push(line(d,title+'All logged',logged.join(', ')));continue}
       const choices=who.map(person=>{
         const range=gaps(blocks(d,[person]),Math.max(0,at-30),Math.min(1440,at+30)).find(([a,b])=>a<=at&&at<b);
         return {person,free:range?range[1]-range[0]:0,known:!unavailable(d,person.id)};
       });
       const best=Math.max(...choices.filter(c=>c.known).map(c=>c.free),0);
       const pick=choices.filter(c=>c.known&&c.free===best&&best>0).map(c=>c.person.name);
       const result=d<todayIso()||d===todayIso()&&at<nowMinute()?'No log for '+left.map(x=>x.name).join(', '):pick.length>1?'Both available':pick.length?pick[0]+' available':'No confirmed coverage';
       out.push(line(d,title+result,[choices.map(c=>c.person.name+' · '+(!c.known?'work unconfirmed':c.free?c.free+' min':'busy')).join(' / '),'Unlogged · '+left.map(x=>x.name).join(', '),...logged].join(' · ')));
     }
   }
   return label('Pet feeding')+hint('Compares uninterrupted time around each feeding, up to 30 min either side. No assignments are made.')+(out.join('')||p('No feeding times saved.'))+link('openPets','Open pet care');
 }


 function ingredients(ctx){
   const items=new Map(),unknown=[],used=[];
   const norm=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ');
   const amount=v=>String(+v.toFixed(3));
   for(const d of ctx.ds)for(const m of mealsOn(d)){
     if(ctx.slot&&m.slot!==ctx.slot)continue;
     const r=D.recipe.find(x=>x.id===m.recipeId);
     if(!r?.ingredients?.length){unknown.push(m.name);continue}
     used.push(m.name);
     const scale=m.servings>0&&r.servings>0?m.servings/r.servings:1;
     for(const g of r.ingredients){
       const k=JSON.stringify([norm(g.name),norm(g.unit)]);
       const item=items.get(k)||{name:g.name,unit:g.unit||'',qty:0};
       if(Number(g.qty)>0)item.qty+=Number(g.qty)*scale;else item.check=true;
       item.date=d;items.set(k,item);
     }
   }
   let html=label('Ingredients · '+(ctx.slot||'all meals'))+hint(scope(ctx.ds));
   if(used.length)html+=p(used.join(' · '));
   const covered=[];
   for(const g of items.values()){
     const match=x=>norm(x.name)===norm(g.name);
     const stock=D.inv.filter(x=>match(x)&&x.qty>0&&(!x.area||x.area==='pantry'));
     const valid=stock.filter(x=>norm(x.unit)===norm(g.unit)&&(!x.expires||x.expires>=g.date&&x.expires>=todayIso()));
     const have=valid.reduce((n,x)=>n+Number(x.qty),0);
     const desc=g.name+' · '+amount(g.qty)+' '+g.unit;
     if(!g.check&&have>=g.qty-1e-8){covered.push(desc);continue}
     html+=p([g.name,g.check?'Check recipe quantity':'Need '+amount(g.qty-have)+' '+g.unit,have?'Have '+amount(have)+' '+g.unit:'',stock.length!==valid.length?'Check units or expiry':'',D.gitem.some(x=>match(x)&&!x.done)?'On your list':''].filter(Boolean).join(' · '));
   }
   if(covered.length)html+=p('In stock · '+covered.join(', '));
   if(unknown.length)html+=p('Missing recipe details · '+unknown.join(', '));
   if(!used.length&&!unknown.length)html+=p('No matching meals planned.');
   return html+hint('Uses linked recipes and planned servings. Only matching pantry names and units that keep through the last meal count. Check quantities before shopping.')+link('openGroceries','Groceries');
 }
 function overview(ctx,who){
   const {topic,ds}=ctx;
   let html=label(({sleep:'Planned sleep',work:'Work schedule',agenda:'On the calendar',meals:'Meal plan',chores:'Open chores'})[topic])+hint(scope(ds));
   for(const d of ds){
     const bits=[];
     if(topic==='work'||topic==='agenda')for(const {id,name} of who){
       const shifts=shiftsOn(d,id).map(shiftText);
       if(working(d,id)&&Daily.blocks(d).some(x=>x.carry&&x.act==='shiftOpen'&&x.who.includes(id)))shifts.unshift('Overnight shift continues');
       bits.push(name+' · '+(shifts.join(', ')||'Work unconfirmed'));
     }
     if(topic==='sleep')for(const {id,name} of who){
       const plan=sleepPlan(id),w=DWRest.night(plan,D.shift,id,d);
       bits.push(name+' · '+(w?span(w.a,w.b)+' · '+restDuration(w.b-w.a)+' of '+restDuration(plan.goal)+' goal':'No sleep window saved'));
     }
     if(topic==='agenda')for(const x of plansOn(d))bits.push(x.title);
     if(topic==='agenda')for(const e of eventsOn(d))bits.push(e.busy||e.visibility==='private'&&e.owner!==ME.id?'Busy':e.title||'Event');
     if(topic==='agenda'||topic==='meals')for(const m of mealsOn(d))if(!ctx.slot||m.slot===ctx.slot)bits.push(m.slot+' · '+m.name+(m.time?' · '+tfmt(tmin(m.time)):''));
     if(topic==='agenda'||topic==='chores')for(const x of openTasks(x=>x.due===d&&!x.petId))bits.push(x.title||x.name||'Task');
     if(bits.length)html+=line(d,bits[0],bits.slice(1).join(' · '));
   }
   return html.includes('dayOpen')?html:html+p('Nothing scheduled in this range.');
 }
 function query(q,prior){
   const s=q.trim().toLowerCase().replace(/’/g,"'");
   const kind=intent(s);
   if(/\b(tell me when|let me know when|alert me when|notify me when)\b/.test(s)){
     const type=/saturday/.test(s)?'sat':/consecutive|three days|3 days/.test(s)?'run':/movie|film/.test(s)?'movie':/evening|night/.test(s)?'evening':'';
     return {html:type?label(DWMatch.labels[type])+hint('Review this condition before saving.')+link('plWatchFrom','Set up alert',type):p('I can watch for shared Saturdays, three days off, movie nights and evening openings.')+link('dwWatches','Tell me when'),ctx:{topic:'watch',week:/this week/.test(s)}};
   }
   if(typeof Planning!=='undefined'&&kind!=='write'&&(/dinner|supper|plan a|plan us|plan for|find time for/.test(s)&&Planning.activity(s)||prior?.topic==='itinerary'&&(Planning.activity(s)||!kind||/^(what about|how about|make it|instead|skip dinner)/.test(s))))
      return Planning.parse(s,period(s,'movie')||(prior?.topic==='itinerary'?prior.ds:null)||dates(todayIso(),7),prior?.topic==='itinerary'?prior:null);

   if(kind==='write')return {html:p('I can answer questions here. Use Quick entry to review and save changes.')+link('dwText','Quick entry')};
   const duration=s.match(/\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/);
   const bound=word=>{const m=s.match(new RegExp(word+' (\\d{1,2})(?::(\\d\\d))?\\s*(am|pm)?\\b'));if(!m)return;
     if(+m[1]>(m[3]?12:23)||m[3]&&+m[1]===0||+m[2]>=60)return NaN;
     return (m[3]?+m[1]%12+(m[3]==='pm'?12:0):+m[1])*60+Number(m[2]||0)};
   const after=bound('after'),before=bound('before');
   const topic=kind||prior?.topic;
   const range=period(s,topic),person=subject(s);
   const follow=prior&&(!kind||/^((and|how about|what about|instead)\b)/.test(s));
   const help={html:p('Try one of the questions below. I understand weekdays, today, tomorrow, this week, next week and dates like 2026-12-24.')};
   if(!topic||!kind&&!range&&!duration&&after==null&&before==null&&!/what about|how about/.test(s))return help;
   if(topic==='legacy'||topic==='pantry'||topic==='chores'&&!range&&!follow){
     if(/activities|something to do|what can we do/.test(s))return {html:label('Activities')+p(activities().slice(0,4).map(x=>x.title).join(' · ')||'No saved activities yet.')};
     if(/suggest a date/.test(s)){
       const ideas=D.dateidea.filter(i=>!i.visited);
       return {html:label('Date night')+p(ideas.length?ideas[Math.floor(Math.random()*ideas.length)].title||'Browse your saved dates':'No untried ideas saved yet.')+link('openDates','Date ideas')};
     }
     return {html:answer(topic==='pantry'?'what can we make':s)||help.html};
   }
   const inherited=follow?prior:{};
   const ds=range||inherited.ds||(topic==='ingredients'?dates(weekStart(),7):dates(todayIso(),topic==='off'?14:['movie','dinner','free'].includes(topic)?7:1));
   if(!ds.length||RANGE&&(ds[0]<RANGE.from||ds.at(-1)>RANGE.to))return {html:p('Check that date or ask about a day inside the loaded calendar.')};
   const ctx={topic,ds,person:topic==='movie'&&/my sleep/.test(s)?'both':person||inherited.person||(topic==='sleep'?ME.id:'both'),
     minutes:duration?Math.round(+duration[1]*(duration[2][0]==='h'?60:1)):inherited.minutes||({movie:120,dinner:60}[topic]||30),
     after:after??inherited.after,before:before??inherited.before,
     first:kind?/\bnext\b/.test(s):inherited.first,clear:kind?/completely|entirely/.test(s):inherited.clear,
     slot:s.match(/\b(dinner|breakfast|lunch|supper)/)?.[1]?.replace('supper','dinner')||inherited.slot};
   if(!ctx.minutes||Number.isNaN(ctx.after)||Number.isNaN(ctx.before)||(ctx.after??0)>=(ctx.before??1440))return {html:p('Check the duration or try a time like “after 6 PM”.')};
   const who=people().filter(x=>ctx.person==='both'||x.id===ctx.person);
   if(!who.length||!PARTNER&&ctx.person==='both'&&(/both|together/.test(s)||['movie','dinner','off'].includes(topic)))return {html:p('I need both schedules to compare them.')};
   const fn=({ingredients,feed,off:daysOff,movie:openings,dinner:openings,free:openings})[topic]||overview;
   return {ctx,html:fn(ctx,who)};
 }
 let current;
 function render(){
   const sample=q=>`<button type="button" class="btn ghost" data-act="askChip" data-arg="${esc(q)}" style="text-align:left;white-space:normal;justify-content:flex-start;margin:5px 0;padding:12px 14px;font-size:15px">${esc(q)}</button>`;
   const c=current?.ctx;
   const type=c?.topic==='off'?'sat':c?.topic==='movie'?'movie':['dinner','free'].includes(c?.topic)?'evening':'';
   const buttons=[link('dwWatches','Tell me when'),link('dwOffers','Plan together')];
   openSheet(`<h2>${ico('sparkles')} Ask DayWeaver</h2>${hint('Questions stay on this device. Only saved alerts and proposals sync.')}
   ${OFFLINE||OUT.length?hint('Using this device’s copy. Some changes may still be syncing.'):''}
   <form data-act="askGo" class="row" style="gap:8px"><input class="grow" style="min-width:0;width:0" id="askQ" aria-label="Ask DayWeaver" autocomplete="off" maxlength="240" placeholder="${c?'Ask a follow-up…':'Ask about your week…'}" required><button class="btn" style="width:auto;padding:12px 16px">Ask</button></form>
   ${Refine.strip(...buttons)}
   ${current?`<section aria-live="polite" class="glass card" style="padding:14px;margin:12px 0;overflow-wrap:anywhere">${p(current.q)}${current.html}${type?link("plWatchFrom","Set up "+DWMatch.labels[type].toLowerCase()+" alert",type):""}</section>
   ${Refine.strip(...(c&&c.topic!=='watch'?['Tomorrow','This weekend','Next week',...(['free','movie','dinner','itinerary'].includes(c.topic)?['After 6 PM','90 minutes']:[])].map(x=>link('askChip',x,x)):[]),link('openAssist','Start over'))}`:''}
   <h3 style="margin:16px 0 6px">Try asking</h3>${hint('Type or use keyboard dictation. Try dinner with a movie, bowling, a walk or mini golf.')}${examples.slice(0,5).map(sample).join('')}${sample('Plan dinner and a two-hour movie Friday after 5 PM')}
   <details style="padding:10px 0"><summary>More questions</summary>${examples.slice(5).map(sample).join('')}</details>`);
 }
 function open(){
   ACT.plReview=el=>{if(current?.owner===ME.id)Planning.review(current.ctx.options[+el.dataset.arg])};
   ACT.plWatchFrom=el=>Planning.watchForm(el.dataset.arg,current?.ctx);
   current=null;SHEET_LIVE=null;render()}
 function ask(q){q=q.trim();if(!q)return;current={q,owner:ME.id,...query(q,current?.owner===ME.id?current.ctx:null)};render()}
 return {open,ask,query,examples};
})();

