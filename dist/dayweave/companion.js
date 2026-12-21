'use strict';
const Companion=(()=>{
 const chip=Refine.chip;
 function briefing(){
   const d=todayIso(),due=openTasks(t=>t.due&&t.due<=d&&(!['person','rotate'].includes(t.assign)||t.who===ME.id));
   const dinner=mealsOn(d).filter(m=>m.slot==='dinner').map(m=>m.name+(m.time?' · '+tfmt(tmin(m.time)):''));
   const events=eventsOn(d).map(e=>(e.start?tfmt(tmin(e.start))+' · ':'')+(e.busy||e.visibility==='private'&&e.owner!==ME.id?'Busy':e.title));
   const plans=plansOn(d).map(x=>x.title);
   const [free,why]=ourTimeText(ourTime(d));
   const row=(title,lines,act,arg='')=>`<button class="briefLine" data-act="${act}" data-arg="${esc(arg)}"><span class="grow"><b>${esc(title)}</b>${lines.map(x=>'<span>'+esc(x)+'</span>').join('')}</span>${ico('chev')}</button>`;
   return `<h2>Daily briefing</h2><p class="dim small">${esc(longDate(d))}</p>${syncLine()}
    <section class="glass card">
    ${row('Work',people().map(p=>{
      const times=shiftsOn(d,p.id).map(shiftText);
      if(Daily.blocks(d).some(x=>x.carry&&x.act==='shiftOpen'&&x.who.includes(p.id)))times.unshift('Overnight shift continues');
      return p.name+' · '+(times.join(', ')||'Unconfirmed');
    }),'dayOpen',d)}
    ${row('Time together',[free,why],'openRadar')}
    ${row('Today’s plans',events.length+plans.length?[...events,...plans]:['No plans yet'],'tlDate',d)}
    ${row('Dinner',dinner.length?dinner:['Choose dinner'],'mealSlot',d+'|dinner')}
    ${row('Due by today',due.length?due.slice(0,4).map(t=>(t.due<d?'Overdue · ':'')+t.title).concat(due.length>4?['+'+(due.length-4)+' more']:[]):['All caught up'],'openChores')}
    </section><div class="chips">${chip('openAssist','Ask DayWeaver')}${chip('wvSmart','Help me prioritize','Suggest a low-stress order for our shared tasks, meals and pet care today.')}${chip('openNotifySettings','Briefing time')}</div>`;
 }
 ACT.dailyBrief=()=>{Organize.put('briefSeen',todayIso());live(()=>openSheet(briefing()))};
 const syncLine=()=>OFFLINE||OUT.length||ISSUES.length?`<button class="chip" data-act="openSync">${OFFLINE?'Offline · ':''}${OUT.length} waiting · ${ISSUES.length} issues</button>`:'';
 function home(){
   const morning=dayParts().hour<12&&Organize.get('briefSeen')!==todayIso();
   const d=todayIso(),n=eventsOn(d).length+plansOn(d).length;
   const dinner=mealsOn(d).find(m=>m.slot==='dinner');
   return `<div class="briefBar" id="brief97"><button class="briefPeek" data-act="dailyBrief">${ico('sparkles')}<b>${morning?'Morning':'Daily'} briefing</b><span>${n} ${n===1?'plan':'plans'} · ${dinner?'Dinner planned':'Pick dinner'}</span>${ico('chev')}</button>${syncLine()}</div>`;
 }
 function natural(q){
   return /^(what|when|where|how|can|do|did|who|show me|find time|are|is|am|have|will|which)\b/i.test(q.trim())&&DayGuide.intent(q.toLowerCase());
 }
 function search(q){
   if(!q)return `<div class="chips">${['When are we both off next?','What did we eat last Friday?'].map(x=>chip('srRecent',x,x)).join('')}</div>`;
   if(!natural(q)||natural(q)==='write')return '';
   const result=DayGuide.query(q);if(result.ctx?.topic==='itinerary')return chip('continueAsk','Review timing options',q);
   return `<section class="glass card">${syncLine()}${result.html}${chip('continueAsk','Ask a follow-up',q)}</section>`;
 }
 ACT.continueAsk=el=>{DayGuide.open();DayGuide.ask(el.dataset.arg)};
 function localSearch(q){
   const results=[];
   for(const kind of ['event','meal','task','recipe','note','gitem','pet','memory','plan','shift']){
     if(!OPEN_BY[kind])continue;
     for(const x of D[kind]||[]){
       if(x.busy||x.visibility==='private'&&x.owner!==ME.id)continue;
       const title=x.title||x.name||(kind==='shift'?nameOf(x.owner)+' · '+shiftText(x):'');
       if(title&&[title,x.date,x.body].join(' ').toLowerCase().includes(q.toLowerCase()))
         results.push({kind,title,id:x.id,date:x.date});
     }
   }
   return results.slice(0,60);
 }
 // Only offer a review. The existing editors own validation and persistence.
 function draft(q,prior,ds){
   const s=q.trim().replace(/[?.!]$/,'').replace(/^(?:can you |please )+/i,'');
   const change=s.match(/^(?:move|reschedule|change|cancel|delete|remove)\s+(?:my |our |the )?(.+?)(?:\s+to\s+(.+))?$/i);
   if(change){
     const term=change[1].replace(/^(?:the )?(?:event|task|meal) /i,'').toLowerCase(),items=[];
     for(const kind of ['event','meal','task'])for(const x of D[kind]){
       if(x.busy||x.owner!==ME.id||x.done||![x.title,x.name,x.slot].some(v=>v&&v.toLowerCase().includes(term)))continue;
       items.push({kind,x});
     }
     const day=change[2]&&DayGuide.period(change[2].toLowerCase(),'agenda')?.[0];
     const time=change[2]?.match(/\b(?:at )?(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b/i);
     const start=time&&+time[1]>=1&&+time[1]<=12?DWRest.hh((+time[1]%12+(/pm/i.test(time[3])?12:0))*60+Number(time[2]||0)):'';
     return {html:items.length?'<p class="small">Choose an entry to review in its editor. Check the date and time before saving or deleting.</p>'+items.slice(0,8).map(({kind,x})=>chip('editProposed',(x.title||x.name)+' · '+(x.date||x.due||'No date'),JSON.stringify([kind,x.id,day,start]))).join(''):'<p>No matching personal entry. Try the title alone.</p>'+chip('openSearch','Search')};
   }
   let input=s.replace(/^(please |can you )/i,'').replace(/^(add|schedule|create|set|plan)\s+(?:an? )?(?:event )?/i,'').replace(/^(?:a )?reminder to /i,'Remind me to ');
   if(prior?.topic==='draft'&&/^(?:make (?:that|it)|instead|at |tomorrow|today)/i.test(s)){
     input=prior.input;
     if(ds?.length===1){
       const day=/\b(today|tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d{4}-\d\d-\d\d)\b/i;
       input=day.test(input)?input.replace(day,ds[0]):input+' '+ds[0];
     }
     const t=s.match(/\b\d{1,2}(?::\d\d)?\s*(?:am|pm)\b/i);
     if(t&&!/\bfrom\b/i.test(input))input=input.replace(/\s+at \d{1,2}(?::\d\d)?(?:\s*(?:am|pm))?\b/i,'')+' at '+t[0];
   }else if(!ds&&prior?.ds?.length===1)input+=' '+prior.ds[0];
   const {rows,missed}=Assist.parse(input);
   const lines=rows.map(({kind,item:x})=>{
     const d=x.date||x.due,start=x.start||x.time;
     return [kind,x.title||x.name||nameOf(x.scheduleFor),x.slot||x.status,whenLabel(d),start?tfmt(tmin(start))+(x.end?' – '+tfmt(tmin(x.end)):''):''].filter(Boolean).join(' · ');
   });
   return {ctx:{topic:'draft',input,ds},html:`<p>${lines.length?'Proposed changes':'Add a day and time, or edit the wording.'}</p>${lines.map(l=>'<p class="small">'+esc(l)+'</p>').join('')}${missed.length?'<p class="dim small">Some wording needs review.</p>':''}${chip('reviewDraft',lines.length?'Review before saving':'Edit request',input)}`};
 }
 ACT.editProposed=el=>{
   const [kind,id,d,time]=JSON.parse(el.dataset.arg),x=D[kind]?.find(y=>y.id===id);
   if(!x||x.owner!==ME.id)return toast('This entry changed. Search again.');
   ACT[kind+'Open']({dataset:{arg:id}});
   const form=$('#sheet form[data-act="'+kind+'Save"]');
   if(!form||form.dataset.arg!==id)return;
   const date=form.querySelector('input[type=date]'),times=form.querySelectorAll('input[type=time]');
   if(date&&d)date.value=d;
   if(time&&times[0]&&!x.allDay){
     if(kind==='event'&&x.start&&x.end&&times[1])times[1].value=DWRest.hh((tmin(time)+tmin(x.end)-tmin(x.start)+1440)%1440);
     times[0].value=time;
   }
 };
 ACT.reviewDraft=el=>{ACT.dwText();$('#asText').value=el.dataset.arg;if(Assist.parse(el.dataset.arg).rows.length)$('#asText').form.requestSubmit()};
 return {home,search,natural,localSearch,draft};
})();

// Vector strokes use the same coordinates on every screen.
(()=>{
 const styles={love:['♥','Thinking of you'],kiss:['♡','Sending a kiss'],shine:['✦','Proud of you'],moon:['☾','Sweet dreams']};
 const art=k=>`<div aria-hidden="true" class="pulseArt ${k}"><span>${styles[k][0]}</span>${[0,1,2,3,4,5].map(i=>`<i style="--angle:${i*60}deg">${styles[k][0]}</i>`).join('')}</div>`;
 const pad='<canvas class="pulseInk" width="640" height="240" aria-label="Handwriting pad"></canvas>';
 function paint(c,lines){
   const ctx=c.getContext('2d');
   ctx.clearRect(0,0,640,240);ctx.strokeStyle=getComputedStyle(c).color;
   ctx.lineWidth=4;ctx.lineCap=ctx.lineJoin='round';
   for(const line of lines){
     ctx.beginPath();ctx.moveTo(line[0][0],line[0][1]);ctx.lineTo(line[0][0]+.1,line[0][1]);
     for(const [x,y] of line)ctx.lineTo(x,y);
     ctx.stroke();
   }
 }
 function compose(initial='love'){
   if(!PARTNER)return toast('Invite your partner first');
   SHEET_LIVE=null;
   const owner=ME,partner=PARTNER.id;
   openSheet(`<h2>Thinking of you</h2><p class="dim small">For ${esc(PARTNER.name)}</p>
     <div id="pulseDemo">${art(initial)}</div><div class="pulseChoices">${Object.entries(styles).map(([k,[icon,title]])=>`<button class="chip" data-style="${k}" aria-pressed="${initial===k}">${icon} ${title}</button>`).join('')}</div>
     <label class="field">Add a note<input id="pulseWords" maxlength="140" placeholder="Something just for you"></label>
     <details class="dw-fold"><summary>Write by hand</summary>${pad}<div class="chips"><button class="chip" id="undoInk">Undo stroke</button><button class="chip" id="clearInk">Clear</button></div></details>
     <button class="btn" id="sendInk">Send pulse</button>`);
   let key=initial,pointer=null;
   const c=$('.pulseInk'),lines=[],buttons=[...document.querySelectorAll('.pulseChoices button')];
   buttons.forEach(b=>b.onclick=()=>{
     key=b.dataset.style;buttons.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('#pulseDemo').innerHTML=art(key);
   });
   function point(e){
     if(e.pointerId!==pointer)return;
     const r=c.getBoundingClientRect(),x=Math.round((e.clientX-r.left)*640/r.width),y=Math.round((e.clientY-r.top)*240/r.height);
     const line=lines.at(-1),last=line?.at(-1);
     if(!line||x<0||x>640||y<0||y>240||last&&Math.hypot(x-last[0],y-last[1])<4)return;
     if(lines.reduce((a,l)=>a+l.length,0)>=640){pointer=null;return toast('Pad full. Undo a stroke or send this note.')}
     line.push([x,y]);paint(c,lines);
   }
   c.onpointerdown=e=>{
     if(pointer!==null||e.button!==0)return;
     if(lines.length>=64)return toast('Pad full. Undo a stroke or send this note.');
     c.setPointerCapture(e.pointerId);pointer=e.pointerId;lines.push([]);point(e);if(!lines.at(-1).length){lines.pop();pointer=null}
   };
   c.onpointermove=point;c.onlostpointercapture=e=>{if(pointer===e.pointerId)pointer=null};
   $('#undoInk').onclick=()=>{pointer=null;lines.pop();paint(c,lines)};
   $('#clearInk').onclick=()=>{pointer=null;lines.length=0;paint(c,lines)};
   $('#sendInk').onclick=async e=>{
     const b=e.currentTarget;if(b.disabled||owner!==ME||partner!==PARTNER?.id)return;
     b.disabled=true;
     try{
       await api('pulse',{style:key,note:$('#pulseWords').value.trim(),ink:lines});
       if(b.isConnected){closeSheet();buzz();toast('Pulse sent '+styles[key][0])}
     }catch(x){toast(x.message)}finally{b.disabled=false}
   };
 }
 ACT.pulse=()=>compose();
 ACT.pulseReply=el=>compose(el.dataset.arg);
 ACT.pulseRead=el=>{
   const {style,ink,note}=JSON.parse(el.dataset.arg);
   if(!Object.hasOwn(styles,style))return;
   SHEET_LIVE=null;
   openSheet(`<h2>${styles[style][1]}</h2>${art(style)}<p class="pulseNote">${esc(note)}</p>
    ${ink.length?pad:''}<p class="dim small">From ${esc(PARTNER?.name||'your partner')}</p>
    <h3>React with a pulse</h3><div class="chips">${Object.entries(styles).map(([k,[icon,title]])=>Refine.chip('pulseReply',icon+' '+title,k)).join('')}</div>`);
   if(ink.length)paint($('.pulseInk'),ink);
 };
})();

// Sample the scene once on load. Reuse the app's time-of-day color for subsequent changes.
document.addEventListener('load',e=>{
 const img=e.target;
 if(!img.matches?.('#root .panorama .dw-art > img')||!img.isConnected)return;
 const root=document.documentElement;
 if(ME?.prefs.appearance?.dynamic===false||ME?.prefs.appearance?.saver)return;
 try{
   const ctx=document.createElement('canvas').getContext('2d');
   ctx.drawImage(img,0,0,12,8);
   const data=ctx.getImageData(0,0,12,8).data;
   for(const [name,start] of [['sky',0],['ground',48]]){
     let weights=0,rgb=[0,0,0];
     for(let i=start;i<start+48;i++){
       const pixel=data.subarray(i*4,i*4+3),w=1+Math.max(...pixel)-Math.min(...pixel);
       pixel.forEach((n,j)=>rgb[j]+=n*w);weights+=w;
     }
     root.style.setProperty('--scene-'+name,'rgb('+rgb.map(n=>Math.round(n/weights)).join(' ')+')');
   }
   root.dataset.litScene=root.dataset.theme;
 }catch{}
},true);
