// DayWeaver quick entry, conflict review and household suggestions.
const Assist=(()=>{
 const {chip,strip}=Refine,card=s=>`<section class="glass card">${s}</section>`;
 const note=s=>`<p class="dim small">${esc(s)}</p>`;
 const open=html=>{SHEET_LIVE=null;openSheet(html)};
 const safe=f=>async(el={},e)=>{e?.preventDefault();if(el.disabled)return;el.disabled=true;try{await f(el)}catch(x){toast(x.message||'Please try again.')}finally{el.disabled=false}};
 const weekdays=['sun','mon','tue','wed','thu','fri','sat'];
 const dayRe=/\b(today|tonight|tomorrow|sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|\d{4}-\d\d-\d\d)\b/ig;
 const clockRe='(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)?)';
 function dateFor(word,base){
   const w=word.toLowerCase();
   if(w==='tomorrow')return isoAdd(base,1);
   if(['today','tonight'].includes(w))return base;
   if(/^\d/.test(w)){if(!Number.isFinite(Date.parse(w))||isoAdd(w,0)!==w)throw Error('Invalid date');return w}
   return isoAdd(base,(weekdays.indexOf(w.slice(0,3))-new Date(base+'T12:00Z').getUTCDay()+7)%7);
 }
 function timeFor(raw,after,evening=false){
   const m=raw?.trim().match(/^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/i);if(!m)throw Error('Check the time');
   let h=+m[1],mm=+(m[2]||0);
   if(h>23||m[3]&&(h<1||h>12))throw Error('Check the time');
   if(m[3])h=h%12+(/pm/i.test(m[3])?12:0);
   else if(h<12&&h>0&&m[1][0]!=='0'&&(evening||after!==undefined&&h*60+mm<=after&&after<720))h+=12;
   return DWRest.hh(h*60+mm);
 }
 function parse(text){
   const rows=[],missed=[],base=todayIso();
   const clean=text.replace(/[’]/g,"'").replace(/\b([ap])\.m\./gi,'$1m').replace(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi,w=>String('zero one two three four five six seven eight nine ten eleven twelve'.split(' ').indexOf(w.toLowerCase())));
   let sharedDay="";
   for(const raw of clean.split(/[\n;]+|[.!?]+(?:\s+|$)|,?\s+and\s+(?=(?:we|i|he|she|dinner|lunch|breakfast|remind|add|schedule|[a-z]+ works?)\b)|,\s*(?=[a-z])/i)){
     let s=raw.trim().replace(/^and\s+/i,"");if(!s)continue;
     try{
       if(sharedDay&&!s.match(dayRe)&&/\b(breakfast|lunch|dinner|having|eating)\b/i.test(s))s+=' '+sharedDay;
       sharedDay='';
       const matches=[...s.matchAll(dayRe)];if(!matches.length||matches.length>2||/\b(every|repeat|next|except|cancel|remove|delete|not|don't)\b/i.test(s))throw Error();
       const dates=[dateFor(matches[0][0],base)];
       if(matches.length===2){
         if(!/^\s*(through|to|until|[-–])\s*$/i.test(s.slice(matches[0].index+matches[0][0].length,matches[1].index)))throw Error();
         const last=dateFor(matches[1][0],dates[0]);
         while(dates.at(-1)!==last&&dates.length<7)dates.push(isoAdd(dates.at(-1),1));
         if(dates.at(-1)!==last)throw Error();
       }
       let rest=s.replace(dayRe,' ').replace(/\s+/g,' ').trim();
       const range=rest.match(new RegExp('(?:from\\s+)?'+clockRe+'\\s*(?:to|through|until|[-–])\\s*'+clockRe+'\\b','i'));
       const at=rest.match(new RegExp('\\bat\\s+'+clockRe+'\\b','i'));
       rest=rest.replace(range?.[0]||at?.[0]||'','').trim().replace(/\s+on$/i,'');
       let kind,item;
       const task=/^(remind me to|task|chore)\b/i.test(rest);
       const work=!task&&rest.match(/^(.*?)\b(?:works?|working|shift|off)\b/i);
       if(work){
         const who=work[1].trim().toLowerCase().replace(/'s$/,'');
         const person=!who||/^(i|my|i'm|i am)$/.test(who)?ME:people().find(p=>p.name.toLowerCase()===who||p.name.toLowerCase().split(' ')[0]===who);
         if(!person||person.id!==ME.id&&!ME.scheduleAdmin)throw Error();
         kind='shift';item={scheduleFor:person.id,status:'off'};
         if(range){
           const start=timeFor(range[1]),end=timeFor(range[2],tmin(start));
           if(start===end)throw Error();
           Object.assign(item,{start,end,status:'scheduled',overnight:end<start});
         }else if(!/\boff\b/i.test(rest))throw Error();
       }else if(!task&&/\b(breakfast|lunch|dinner|having|eating)\b/i.test(rest)){
         const slot=rest.match(/\b(breakfast|lunch|dinner)\b/i)?.[0].toLowerCase()||'dinner';
         const name=rest.replace(/^(?:we're|we are|we|i'm|i am)?\s*(?:having|eating)?\s*/i,'').replace(/(?:\bfor\s+)?\b(breakfast|lunch|dinner)\b\s*(?:is|:)?/i,'').trim();
         if(!name||range||name.length>60)throw Error();
         kind='meal';item={name,slot,time:at?timeFor(at[1],undefined,slot==='dinner'):'',who:people().map(p=>p.id)};
       }else if(task){
         kind='task';item={title:rest.replace(/^(remind me to|task|chore)\s*:?\s*/i,''),assign:'me',time:at?timeFor(at[1]):''};
       }else if(range||at){
         const start=timeFor(range?.[1]||at[1],undefined,/tonight|date night/i.test(s));
         kind='event';item={title:rest.replace(/^(add|schedule)\s+/i,''),start,end:range?timeFor(range[2],tmin(start)):DWRest.hh(tmin(start)+60),category:'shared',visibility:'shared'};
       }else throw Error();
       if(item.title!==undefined&&(!item.title||item.title.length>80))throw Error();
       if(dates.length===1)sharedDay=dates[0];
       for(const date of dates)rows.push({kind,item:{...item,id:newId(),[kind==='task'?'due':'date']:date}});
     }catch{missed.push(s)}
   }
   return {rows,missed};
 }
 let draft=[],input='',draftOwner='';
 function entry(){
   open(`<h2>Quick entry</h2>${note('Type or use your keyboard microphone. Give each item a day. Use AM or PM for unusual hours.')}
   <form data-act="asParse"><label class="field">What’s happening?<textarea id="asText" rows="5" required maxlength="1400" placeholder="I work Monday through Wednesday from 8 to 4, and we’re having spaghetti Tuesday at 6">${esc(input)}</textarea></label>
   ${note('Try “Remind me to take out the trash tomorrow at 7 PM” or “Movie night Friday from 7 PM to 9 PM”. Weekdays mean the next occurrence including today.')}
   <button class="btn">Review entries</button></form>`);
 }
 function review(){
   input=$('#asText').value;const r=parse(input);draft=r.rows;draftOwner=ME.id;
   open(`<h2>Review entries</h2>${note('Check inferred dates, people and times. Calendar events are shared. No entries repeat.')}
     ${r.missed.map(x=>card('<b>Couldn’t read this part</b>'+note(x))).join('')}
     ${strip(chip('asBack','Edit sentence'))}
     ${draft.map(({kind,item:x},i)=>{
       const date=x.date||x.due,dup=kind==='shift'?shiftsOn(date,x.scheduleFor).length:D[kind].some(y=>(y.date||y.due)===date&&(kind==='meal'?y.slot===x.slot:y.title===x.title));
       return card(`<label class="row"><input type="checkbox" data-pick="${i}" ${dup?'':'checked'} style="width:21px;height:21px"><b>${esc(kind==='shift'?nameOf(x.scheduleFor)+' · '+x.status:kind==='meal'?x.slot+' · both':kind==='task'?'My task':'Shared event')}</b></label>
       ${dup?note('Already on the calendar. Check only to add another entry.'):''}
       ${kind==='shift'?'':`<input aria-label="Name" id="asName${i}" value="${esc(x.name||x.title)}" maxlength="${kind==='meal'?60:80}">`}
       <label class="field">Date<input type="date" id="asDay${i}" value="${date}"></label>
       ${x.status==='off'?'':`<div class="row"><input type="time" aria-label="Start" id="asStart${i}" value="${x.start||x.time||''}" style="min-width:0">${x.end?`<input type="time" aria-label="End" id="asEnd${i}" value="${x.end}" style="min-width:0">`:''}</div>`}`);
     }).join('')}
     ${draft.length?'<button data-act="asSave" class="btn">Save checked entries</button>':''}`);
 }
 async function commit(el){
   if(draftOwner!==ME.id)return;
   const selected=[...document.querySelectorAll('[data-pick]:checked:not(:disabled)')];
   if(!selected.length)return toast('Check at least one entry');
   const seen=new Set();
   const edits=selected.map(c=>{
     const i=c.dataset.pick,{kind,item}=draft[i],x={...item};
     x[kind==='task'?'due':'date']=$('#asDay'+i).value;
     if(kind!=='shift')x[kind==='meal'?'name':'title']=$('#asName'+i).value.trim();
     if(x.status!=='off')x[x.end?'start':'time']=$('#asStart'+i).value;
     if(x.end)x.end=$('#asEnd'+i).value;
     if(kind==='shift'&&x.end)x.overnight=x.end<x.start;
     if(!(x.date||x.due)||x.name===''||x.title===''||x.end!==undefined&&(!x.start||!x.end||x.start===x.end))throw Error('Check names, dates and times.');
     const signature=JSON.stringify({...x,id:null});if(seen.has(signature))throw Error('Uncheck duplicate entries.');seen.add(signature);
     return {kind,x,c};
   });
   let pending=0;
   for(const {kind,x,c} of edits){
     if(!el.isConnected||draftOwner!==ME?.id)return;
     const result=await save(kind,x);if(!result)return;
     if(result.pending)pending++;
     c.checked=false;c.disabled=true;
   }
   input='';draft=[];closeSheet();refresh();toast(edits.length+' saved'+(pending?' · '+pending+' waiting to sync':''));
 }


 const overlap=(x,y)=>x.a<y.b&&x.b>y.a&&x.who.some(id=>y.who.includes(id));
 const parts={morning:[360,720],afternoon:[720,1020],evening:[1020,1260],tonight:[1140,1410]};
 const types={mealOpen:'meal',eventOpen:'event',taskOpen:'task',planOpen:'plan',surpriseOpen:'surprise'};
 function calendar(){
   const days=new Map(),all=people().map(p=>p.id);
   for(let i=0;i<35;i++){
     const day=isoAdd(todayIso(),i),rows=Refine.buffered(day).filter(x=>x.busy);
     for(const id of all)for(const w of restOn(day,id))rows.push({a:w.from,b:w.to,who:[id],title:nameOf(id)+' · Sleep'});
     for(const p of D.plan)if(p.date===day&&p.status==='open'&&parts[p.part]){
       const [a,b]=parts[p.part];rows.push({arg:p.id,a,b,until:b,who:all,title:p.title,act:'planOpen',move:true,loose:true});
     }
     for(const p of D.surprise)if(p.owner===ME.id&&p.date===day&&p.time){
       const a=tmin(p.time);rows.push({arg:p.id,a,b:a+180,until:a+180,who:all,title:p.title,act:'surpriseOpen',move:true});
     }
     days.set(day,rows);
   }
   return days;
 }
 const prepFor=r=>r.act==='mealOpen'?Math.max(0,...r.who.map(id=>(id===ME.id?ME.prefs:PARTNER)?.buffers?.meal||0)):0;
 function options(days,date,r){
   const out=[],now=dayParts().hour*60+new Date().getMinutes(),prep=prepFor(r);
   for(let i=0;i<=14&&out.length<4;i++){
     const day=isoAdd(date,i),busy=days.get(day);
     if(!busy)continue;
     const times=r.loose?Object.entries(parts).map(([part,[a,b]])=>({a,b,part})):Array.from({length:65},(_,j)=>({a:360+j*15,b:360+j*15+r.until-r.a}));
     times.sort((a,b)=>Math.abs(a.a-r.a)-Math.abs(b.a-r.a));
     let count=0;
     for(const t of times){
       if(t.b>1440||day===todayIso()&&t.a-prep<=now||!i&&t.a===r.a||out.some(o=>o.day===day&&Math.abs(o.a-t.a)<60))continue;
       const block={a:t.a-prep,b:t.b,who:r.who};
       if(busy.some(x=>x.arg!==r.arg&&x.source!==r.arg&&overlap(x,block)))continue;
       const provisional=r.who.some(id=>!confirmed(day,id));
       out.push({...t,day,block,label:fmtDate(day,{weekday:'short',month:'short',day:'numeric'})+' · '+(t.part||tfmt(t.a)+'–'+tfmt(t.b))+(provisional?' *':'')});
       if(++count>=2||out.length>=4)break;
     }
   }
   return out;
 }
 let proposals=[],reviewer;
 function conflicts(){
   const days=calendar(),out=[];
   for(const [day,rows] of [...days].slice(0,21)){
     for(const row of rows){
       const kind=types[row.act];
       if(!row.move||row.carry||row.allDay||!kind)continue;
       const item=D[kind].find(x=>x.id===row.arg);
       if(!item||item.done||item.pending||!Number.isFinite(row.until))continue;
       const block={...row,a:row.a-prepFor(row)};
       const busy=rows.filter(x=>x.arg!==row.arg&&x.source!==row.arg&&overlap(block,x)&&(!row.loose||x.act==='shiftOpen'));
       if(!busy.length)continue;
       out.push({day,row,kind,version:item.version,why:[...new Set(busy.map(x=>x.title))].join(', '),times:options(days,day,row)});
     }
   }
   return out;
 }
 function resolve(){
   proposals=conflicts();reviewer=ME.id;
   open(`<h2>Resolve conflicts</h2>${note('Next 21 days · choose which plans to move. Work hours and sleep stay fixed. * means at least one work schedule is unconfirmed.')}
   ${proposals.map(({day,row,why,times},i)=>card(`<b>${esc(row.title)}</b>${note(day+' · '+tfmt(row.a)+'–'+tfmt(row.b%1440))}${note('Overlaps '+why)}
     ${times.length?`<label class="field">Move to<select id="move${i}"><option value="">Keep current time</option>${times.map((t,j)=>`<option value="${j}">${esc(t.label)}</option>`).join('')}</select></label>`:note('No suitable opening found in the next 14 days.')}
     ${chip(row.act,'Edit manually',row.arg)}`)).join('')||card('No movable conflicts found in timed plans.')}
   ${proposals.length?'<button class="btn" data-act="asMove">Apply selected moves</button>':''}
   ${strip(chip('openClashes','Work clashes'),chip('dwReview','Review day'))}`);
 }
 async function move(el){
   if(OUT.length||SYNCING||ISSUES.length)return toast('Finish syncing before moving plans');
   const chosen=[];
   proposals.forEach((p,i)=>{
     const t=p.times[$('#move'+i)?.value];if(!t)return;
     if(chosen.some(c=>c.t.day===t.day&&overlap(c.t.block,t.block)))throw Error('Two selected moves overlap. Choose different times.');
     chosen.push({p,t});
   });
   if(!chosen.length)return toast('Select a new time first');
   if(!confirm(chosen.map(({p,t})=>p.row.title+' → '+t.label).join('\n')))return;
   await loadData();
   if(!el.isConnected||reviewer!==ME?.id||OFFLINE)return toast('Reconnect to check availability');
   const current=conflicts();
   for(const {p,t} of chosen){
     const fresh=current.find(x=>x.row.arg===p.row.arg&&x.version===p.version);
     if(!fresh?.times.some(o=>o.day===t.day&&o.a===t.a&&o.b===t.b)){resolve();return toast('Availability changed. Review the new options.')}
   }
   let n=0;
   for(const {p,t} of chosen){
     if(reviewer!==ME?.id)break;
     const item={...D[p.kind].find(x=>x.id===p.row.arg),version:p.version};
     if(p.kind==='task')item.due=t.day;else item.date=t.day;
     if(p.kind==='event'){item.start=DWRest.hh(t.a);item.end=DWRest.hh(t.b)}
     else if(p.kind==='plan')item.part=t.part;
     else item.time=DWRest.hh(t.a);
     if(p.kind==='surprise'){
       const delta=atOf(item.date,item.time)-item.startAt;
       item.startAt+=delta;item.revealAt+=delta;item.hints=(item.hints||[]).map(h=>({...h,at:h.at+delta}));
     }
     try{const r=await api('save',{kind:p.kind,item});if(r.queued)break;upsert(p.kind,r.item);n++}
     catch(e){toast(e.message);break}
   }
   CLASH.at=0;saveSnap();refresh();resolve();toast(n+' of '+chosen.length+' moves saved'+(OUT.length?' · pending sync':''));
 }
 let ideas=[],loading=false;
 const stages=['Proposed','Planned','In development','Released'];
 async function box(body){
   if(loading)return;
   loading=true;const owner=ME;
   try{
     const result=await api('suggestions',body);
     if(owner!==ME)return;
     ideas=result.ideas;
     open(`<h2>Suggestion box</h2>${note('Only the two of you can see these ideas. Each person has one vote per idea. Both can update progress.')}
       ${strip(chip('asNew','Suggest a feature'),chip('dwIdeas','Refresh'))}
       <div id="dwIdeaList">${ideas.map((x,i)=>card(`<span class="dim tiny">${esc(nameOf(x.author))} · ${x.count} of 2 votes</span><h3>${esc(x.title)}</h3>
       <p class="small" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(x.detail)}</p>
       <label class="field">Status<select id="stage${i}">${stages.map(s=>`<option ${s===x.stage?'selected':''}>${s}</option>`).join('')}</select></label>
       ${strip(chip('asVote',x.voted?'Undo vote':'Vote',String(i)),chip('asStage','Save status',String(i)),x.author===ME.id?chip('asRemove','Remove',String(i)):'')}`)).join('')||card('What would make DayWeaver easier for you both?')}</div>`);
   }finally{loading=false}
 }
 function ideaAction(action){
   return safe(el=>{
     const i=el.dataset.arg,x=ideas[i];if(!x)return;
     if(action==='remove'&&!confirm('Remove this suggestion and its votes?'))return;
     return box({id:x.id,version:x.version,action,stage:$('#stage'+i).value});
   });
 }
 function install(){
   Object.assign(ACT,{
     dwText:()=>{input='';entry()},asParse:safe(review),asBack:entry,asSave:safe(commit),dwResolve:resolve,asMove:safe(move),
     dwIdeas:safe(()=>box()),asVote:ideaAction('vote'),asStage:ideaAction('stage'),asRemove:ideaAction('remove'),
     asNew:()=>open(`<h2>Suggest a feature</h2><form data-act="asSubmit"><label class="field">Feature<input required id="ideaTitle" maxlength="90"></label><label class="field">What would it help with?<textarea id="ideaDetail" maxlength="800" rows="5"></textarea></label><button class="btn">Submit idea</button></form>`),
     asSubmit:safe(()=>box({action:'new',title:$('#ideaTitle').value,detail:$('#ideaDetail').value}))
   });
 }
 return {parse,install,conflicts};
})();

