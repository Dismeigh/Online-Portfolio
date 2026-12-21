// Per-person sleep planning. All displayed times use the household calendar.
const sleepPlan = uid => uid===ME.id ? ME.prefs.sleep : PARTNER?.sleep;
const ownPlan = () => JSON.parse(JSON.stringify(ME.prefs.sleep || DWRest.defaults));
const nightOf = (iso,p=ME.prefs.sleep) => DWRest.night(p,D.shift,ME.id,iso);
const restOn = (iso,uid) => DWRest.windows(sleepPlan(uid),D.shift,uid,iso);
const restLabel = x => x.nap?'Nap':x.live?'Sleeping':'Sleep';
const restClock = n => tfmt((n+1440)%1440);
const restRange = (a,b) => restClock(a)+' – '+restClock(b);
const restDuration = m => [Math.floor(m/60)?Math.floor(m/60)+'h':'',m%60?m%60+'m':''].filter(Boolean).join(' ');
function restNow(){
  const {iso,hour}=dayParts();
  return DWRest.base(iso)+hour*60+new Date().getMinutes();
}
function restConflict(iso,a,b,both) {
  return people().filter(p=>(p.me||both)&&restOn(iso,p.id).some(x=>x.from<b&&x.to>a)).map(p=>p.me?'your':p.name+'’s');
}
function restEventConfirm(e){
  if(!e.date || (!e.allDay&&(!e.start||!e.end)))return true;
  const clash=restConflict(e.date,e.allDay?0:tmin(e.start),e.allDay?1440:tmin(e.end),['date','shared'].includes(e.category));
  return !clash.length || confirm('This overlaps '+clash.join(' and ')+' sleep. Save anyway?');
}
function sleepWarnings(w,p=ownPlan()){
  const hits=new Set();
  for(let d=DWRest.base(DWRest.date(w.a));d<w.b;d+=1440){
    const iso=DWRest.date(d);
    if(workBusy(iso,ME.id).some(([a,b])=>d+a<w.b&&d+b>w.a))hits.add('Overlaps work or a calendar event');
  }
  if(w.shift && w.b+p.prep+p.commute>w.shift)hits.add('Not enough time to get ready and leave');
  return [...hits].join(' · ');
}
function restOverlap(iso){
  if(!PARTNER)return '';
  const overlaps=[];
  for(const x of restOn(iso,ME.id))for(const y of restOn(iso,PARTNER.id)){
    const a=Math.max(x.from,y.from),b=Math.min(x.to,y.to);
    if(a<b)overlaps.push(restRange(a,b));
  }
  return overlaps.length?`<p class="sleep-sub">☾ Both asleep · ${overlaps.join(', ')}</p>`:'';
}
function restRows(iso,filtered=false){
  return people().filter(p=>!filtered||CALF[p.me?'me':'partner']).map(p=>restOn(iso,p.id).map(x=>
    `<div class="spread small sleep-row"><span><i class="sleep-dot" style="background:${sleepPlan(p.id).color}"></i>${esc(p.name)} · ${restLabel(x)}</span><span>${restRange(x.from,x.to)}</span></div>`
  ).join('')).join('');
}
function goalMessage(duration,goal){
  const gap=duration-goal;
  return gap===0?'Minimum met':restDuration(Math.abs(gap))+(gap<0?' below minimum':' above minimum');
}
function sleepCard(iso){
  const p=ME.prefs.sleep, w=nightOf(iso), live=p?.live, now=restNow(), active=live && live.a<=now && now<live.b;
  const warnings=w?sleepWarnings(w):'';
  const naps=restOn(iso,ME.id).filter(x=>x.nap);
  const prior=restOn(iso,ME.id).find(x=>x.iso<iso&&!x.nap);
  const heading=w?restClock(w.a):'Plan sleep';
  return `<section class="glass card sleep-card">
    <div class="spread"><h3>☾ Sleep planner</h3><button class="tag" data-act="sleepEdit" data-arg="${iso}">${w?'Edit':'Plan sleep'}</button></div>
    ${w?`<div class="spread"><div><div class="sleep-eyebrow">${w.auto?'Automatic bedtime':'Planned bedtime'}</div><strong class="sleep-big">${heading}</strong><p class="sleep-sub">${restDuration(w.b-w.a)} · Minimum ${restDuration(p.goal)}</p><p class="sleep-sub" style="color:var(--${w.b-w.a<p.goal?'warn':'ok'})">${goalMessage(w.b-w.a,p.goal)}</p></div>
        <div class="moon-ring" style="--progress:${Math.min(100,(w.b-w.a)/p.goal*100)}%;--moon:${p.color}"><span>☾</span></div></div>
      <div class="sleep-stats"><div>Wake ${DWRest.date(w.b)!==iso?'next day':''}<b>${restClock(w.b)}</b></div>${w.shift?`<div>Leave by<b>${restClock(w.shift-p.commute)}</b></div><div>Next shift<b>${restClock(w.shift)}</b></div>`:''}</div>`:
      `<p class="sleep-sub">${p?'No bedtime starts on this date. Set one even on a day off.':'Set your bedtime, wake-up time and personal sleep goal.'}</p>`}
    ${prior?`<p class="sleep-sub">From last night · Wake at ${restClock(prior.b)}</p>`:''}
    ${warnings?`<p class="small" style="color:var(--warn)">⚠ ${warnings}</p>`:''}
    ${naps.map(x=>`<p class="sleep-sub">Nap · ${restRange(x.a,x.b)}${sleepWarnings(x)?' · ⚠ Conflict':''}</p>`).join('')}
    ${restOverlap(iso)}
    ${active && iso===todayIso()?`<p class="sleep-sub">Sleeping since ${restClock(live.a)} · Until ${restClock(live.b)}</p>`:''}
    <div class="sleep-actions">
    ${iso===todayIso()?`<button class="chip" data-act="sleepNow">${active?'I’m awake':'Going to bed now'}</button>`:''}
    <button class="chip" data-act="sleepNap" data-arg="${iso}">+ Nap</button>
    ${w?`<button class="chip" data-act="sleepLater" data-arg="${iso}">Stay up late</button><button class="chip" data-act="sleepIn" data-arg="${iso}">Sleep in</button>`:''}
    </div></section>`;
}
function restInput(label,id,type,value,attrs=''){
  return `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(value)}" ${attrs}></div>`;
}
function restFormPlan(){
  const p=ownPlan();
  return Object.assign(p,{mode:$('#slMode').value,goal:Number($('#slGoal').value),prep:Number($('#slPrep').value),commute:Number($('#slTrip').value),color:$('#slColor').value,quiet:$('#slQuiet').checked});
}
function editSleep(iso,adjust=''){
  SHEET_LIVE=null;
  const p=ownPlan();
  openSheet(`<h2>Sleep planner</h2><form data-act="sleepSave">
    ${restInput('Date you go to bed','slDate','date',iso,'required')}
    <div id="slHours" class="sleep-grid">${restInput('Bedtime','slBed','time','')}${restInput('Wake up','slWake','time','')}</div>
    <p class="sleep-sub" id="slHint" aria-live="polite"></p>
    <div class="sleep-grid"><div class="field"><label for="slGoal">Minimum sleep</label><select id="slGoal">${Array.from({length:61},(_,i)=>60+i*15).map(m=>`<option value="${m}" ${p.goal===m?'selected':''}>${restDuration(m)}</option>`).join('')}</select></div>${restInput('Sleep color','slColor','color',p.color)}</div>
    <button class="btn" type="submit">Save sleep plan</button>
    <div class="sleep-actions" id="slExtras"></div>
    <div id="slAdvice"></div>
    <p class="dim small">Your times take priority in every mode. Your partner sees your schedule. Naps don’t count toward this minimum.</p>
    <div id="slNaps"></div>
    <div class="field"><label for="slMode">Scheduling mode</label><select id="slMode">
    <option value="manual">Manual · set my own times</option><option value="hybrid">Hybrid · review shift suggestions</option><option value="auto">Automatic · fill unplanned nights</option></select></div>
    <div class="sleep-grid">${restInput('Get ready · min','slPrep','number',p.prep,'min="0" max="300" required')}${restInput('Commute · min','slTrip','number',p.commute,'min="0" max="300" required')}</div>
    <label class="row small"><input type="checkbox" id="slQuiet" style="width:22px;height:22px" ${p.quiet?'checked':''}>Quiet hours during sleep and naps</label>
    <p class="dim tiny">Silences DayWeaver pushes except running-late alerts. Your existing quiet hours still apply.</p>
    <button class="btn ghost" type="submit">Save settings and plan</button></form>`);
  $('#slMode').value=p.mode;
  let skip=false,asked=false;
  const bed=$('#slBed'),wake=$('#slWake');
  function hint(){
    const plan=restFormPlan(), date=$('#slDate').value;
    if(!date)return;

    delete plan.days[date];
    const w=nightOf(date,{...plan,mode:'auto'});
    const duration=bed.value&&wake.value?(tmin(wake.value)-tmin(bed.value)+1440)%1440:0;
    const text=duration?restDuration(duration)+' · '+goalMessage(duration,plan.goal)+(wake.value<bed.value?' · Wake next day':' · Same day'):
      bed.value||wake.value?'Enter both times to see your planned sleep.':skip?'No main sleep starts on this date.':plan.mode==='auto'&&w?'Automatic · '+restRange(w.a,w.b):'Set your own hours, even on a day off.';
    $('#slHint').textContent=text;
    const hasTimes=!!(bed.value||wake.value);
    $('#slExtras').innerHTML=(hasTimes?'<button type="button" class="chip" id="slClear">Clear times</button>':'')+
      (plan.mode==='manual'&&!asked?'<button type="button" class="chip" id="slAsk">Show shift suggestion</button>':'')+
      (plan.mode==='auto'?`<button type="button" class="chip" id="slSkip">${skip?'Use automatic time':'Skip this night'}</button>`:'');
    if($('#slClear'))$('#slClear').onclick=()=>{bed.value=wake.value='';skip=plan.mode==='auto';hint();};
    if($('#slAsk'))$('#slAsk').onclick=()=>{asked=true;hint();};
    if($('#slSkip'))$('#slSkip').onclick=()=>{skip=!skip;bed.value=wake.value='';hint();};
    const review=asked || plan.mode==='hybrid';
    $('#slAdvice').innerHTML=review && w?`<p class="dim small">Before your ${restClock(w.shift)} shift · ${restRange(w.a,w.b)}</p><button type="button" class="chip" id="slUse">Use these times</button>`:review?'<p class="dim small">No matching shift for this bedtime.</p>':'';
    if($('#slUse'))$('#slUse').onclick=()=>{bed.value=DWRest.hh(w.a);wake.value=DWRest.hh(w.b);skip=false;hint();};
    $('#slNightState').value=skip?'skip':'normal';
  }
  function pickDate(){
    const date=$('#slDate').value,night=p.days[date];
    bed.value=night?.bed||'';wake.value=night?.wake||'';
    skip=!!night?.skip;asked=false;
    $('#slNaps').innerHTML=p.naps.map((n,i)=>n.date===date?`<div class="spread"><span>Nap · ${restRange(tmin(n.start),tmin(n.start)+n.length)}</span><button type="button" class="chip" data-act="napDelete" data-arg="${i}">Remove</button></div>`:'').join('');
    hint();
  }
  $('#slHours').insertAdjacentHTML('afterend','<input type="hidden" id="slNightState">');
  $('#slDate').onchange=pickDate;
  for(const id of ['slGoal','slPrep','slTrip','slMode'])$('#'+id).onchange=hint;
  $('#slHours').oninput=()=>{skip=false;hint();};
  pickDate();
  if(adjust){
    const original=nightOf(iso,p); if(original){bed.value=DWRest.hh(original.a);wake.value=DWRest.hh(original.b);}
    const input=$(adjust==='wake'?'#slWake':'#slBed');
    if(tmin(input.value)<=1409)input.value=DWRest.hh(tmin(input.value)+30);
    hint();input.focus();
  }
}
let sleepSaving=false;
async function saveRest(p,msg='Sleep plan saved'){
  if(sleepSaving)return;
  if(p.live?.b<=restNow())delete p.live;
  const cutoff=isoAdd(todayIso(),-45);
  p.naps=p.naps.filter(n=>n.date>=cutoff);
  for(const d in p.days)if(d<cutoff)delete p.days[d];
  if(!DWRest.clean(p))return toast('Check sleep times and settings');
  sleepSaving=true;
  const owner=ME;
  try{
    const r=await api('profile',{sleep:p});
    if(owner!==ME)return;
    ME.prefs=r.prefs;saveSnap();SHEET_LIVE=null;closeSheet();show(VIEW);toast(msg);
  }catch(e){toast(e.message);}finally{sleepSaving=false;}
}
function installSleep(){
  ACT.sleepEdit=el=>editSleep(el.dataset.arg||todayIso());
  ACT.sleepLater=el=>editSleep(el.dataset.arg,'bed');
  ACT.sleepIn=el=>editSleep(el.dataset.arg,'wake');
  ACT.sleepSave=(el,e)=>{
    e.preventDefault();
    const p=restFormPlan(),iso=$('#slDate').value,bed=$('#slBed').value,wake=$('#slWake').value;
    if(bed||wake){
      if(!bed||!wake||bed===wake)return toast('Choose a bedtime and a different wake-up time');
      p.days[iso]={bed,wake};
    }else if($('#slNightState').value==='skip')p.days[iso]={skip:true};
    else delete p.days[iso];
    const w=nightOf(iso,p),warning=w&&sleepWarnings(w,p);
    if(w && [iso,isoAdd(iso,1)].some(d=>DWRest.windows(p,D.shift,ME.id,d).some(x=>x.nap && x.a<w.b&&x.b>w.a)))return toast('This overlaps a nap. Remove the nap first.');
    if(warning&&!confirm(warning+'. Save anyway?'))return;
    return saveRest(p);
  };
  ACT.sleepNap=el=>{
    SHEET_LIVE=null;
    openSheet(`<h2>Schedule a nap</h2><form data-act="napSave">
      ${restInput('Date','napDay','date',el.dataset.arg||todayIso(),'required')}
      <div class="sleep-grid">${restInput('Starts','napStart','time','13:00','required')}${restInput('Minutes','napLength','number',30,'min="1" max="720" required')}</div>
      <button class="btn">Save nap</button></form>`);
  };
  ACT.napSave=(el,e)=>{
    e.preventDefault();
    const p=ownPlan(),date=$('#napDay').value,start=$('#napStart').value,length=Number($('#napLength').value);
    const a=DWRest.base(date)+tmin(start),b=a+length;
    if([date,isoAdd(date,1)].some(d=>DWRest.windows(p,D.shift,ME.id,d).some(x=>x.a<b&&x.b>a)))return toast('Already scheduled to sleep then');
    const warning=sleepWarnings({a,b});
    if(warning&&!confirm(warning+'. Save anyway?'))return;
    p.naps.push({date,start,length});saveRest(p,'Nap scheduled');
  };
  ACT.napDelete=el=>{
    const p=ownPlan();
    p.naps.splice(Number(el.dataset.arg),1);
    saveRest(p,'Nap removed');
  };
  ACT.sleepNow=()=>{
    const p=ownPlan(),a=restNow(),iso=DWRest.date(a);
    if(p.live&&p.live.a<=a&&a<p.live.b){
      delete p.live;return saveRest(p,'You’re awake');
    }
    const rows=restOn(iso,ME.id);
    const matched=rows.find(x=>x.a<=a&&a<x.b)||rows.find(x=>!x.nap&&x.a>a&&x.a-a<180);
    const upcoming=rows.find(x=>!x.nap && x.a>a && x.a<a+p.goal);
    const b=matched?.b||upcoming?.a||a+p.goal;
    if(matched?.nap)p.naps=p.naps.filter(n=>DWRest.base(n.date)+tmin(n.start)!==matched.a);
    else if(matched)p.days[matched.iso]={skip:true};
    p.live={a,b};
    return saveRest(p,'Sleeping until '+restClock(b));
  };
}

function restTimeline(iso) {
  const shared=ourTime(iso), everyone=people(), isToday=iso===todayIso();
  const ranges=shared.kind==='allday'?[[420,1380]]:(shared.windows||[]);
  const span=(a,b,color,cls='')=>`<i class="${cls}" style="left:${a/14.4}%;width:${(b-a)/14.4}%;background-color:${color}"></i>`;
  const peopleRows=everyone.map(p=>{
    const plan=sleepPlan(p.id), sleeps=restOn(iso,p.id);
    const work=shiftsOn(iso,p.id).filter(s=>['scheduled','completed'].includes(s.status));
    const label=work.length?work.map(shiftText).join(', '):confirmed(iso,p.id)?'Off':'Unconfirmed';
    return `<div class="spread small"><b>${esc(p.name)}</b><span>${esc(label)}</span></div>
      <div class="rest-track">${workBusy(iso,p.id).map(([a,b])=>span(a,b,p.color)).join('')}${sleeps.map(x=>span(x.from,x.to,plan.color,'striped')).join('')}</div>`;
  }).join('');
  return `<div class="rest-timeline"><div class="spread tiny dim"><span>12 AM</span><span>6 AM</span><span>Noon</span><span>6 PM</span><span>12 AM</span></div>
    <div class="rest-bars">${peopleRows}<b class="small">Free together</b>
    <div class="rest-track">${ranges.map(([a,b])=>span(a,b,'var(--ok)')).join('')}</div>
    ${isToday?`<i class="rest-pointer" style="left:${restNow()%1440/14.4}%"></i>`:''}</div>
    <div class="spread dim tiny"><span>Solid · Busy &nbsp; / &nbsp; Stripes · Sleep</span>${isToday?`<span class="rest-now">Now · ${restClock(restNow())}</span>`:''}</div>
    ${restRows(iso)}${restOverlap(iso)}
    ${ranges.length?'<p class="dim tiny">Shared windows of at least an hour, 7 AM – 11 PM</p>':''}
    ${ranges.map(([a,b])=>[isToday?Math.max(a,restNow()%1440):a,b]).filter(([a,b])=>iso>=todayIso() && b-a>=15).map(([a,b])=>`<button class="btn ghost" style="margin-top:7px" data-act="restActivity" data-arg="${iso}|${a}|${b}">＋ Plan together · ${restRange(a,b)}</button>`).join('')}</div>`;
}
function ourPanel(iso,day=false){
  const [title,desc]=ourTimeText(ourTime(iso)),timeline=ME.prefs.timeView==='timeline';
  return `<div class="glass card"><div class="spread" style="gap:6px"><h3 ${day?'':'id="hOur"'}>${ico('heart')}Our time</h3>
    <div class="seg rest-tabs">${['summary','timeline'].map(v=>`<button class="${timeline===(v==='timeline')?'on':''}" aria-pressed="${timeline===(v==='timeline')}" data-act="restTab" data-arg="${v}|${day?iso:''}">${v==='summary'?'Summary':'Timeline'}</button>`).join('')}</div></div>
    <p class="head" style="font-size:21px;margin:9px 0 4px">${esc(title)}</p>
    ${timeline?restTimeline(iso):`<p class="dim small" style="margin:0">${esc(desc)}</p>`}</div>`;
}
function bindTimeline(){
  ACT.restActivity=el=>{
    const [date,a,b]=el.dataset.arg.split('|');
    SHEET_LIVE=null;openSheet(eventForm(null,date));
    $('#evA').value=DWRest.hh(+a);$('#evB').value=DWRest.hh(+b);$('#evC').value='shared';
  };
  ACT.restTab=async el=>{
    const [view,iso]=el.dataset.arg.split('|'), user=ME;
    ME.prefs.timeView=view;
    // Switch in place: keep the "Our time" card where it was on screen instead of jumping back to the top.
    const sheet=el.closest('#sheetBody,#sheet'),card=el.closest('.dw-card,[id^="card-"],section'),id=card?.id,
      top=card?.getBoundingClientRect().top,sheetY=sheet?.scrollTop;
    if(iso)ACT.dayOpen({dataset:{arg:iso}});else show('home');
    const keep=()=>{
      if(iso){const box=$('#sheetBody')||$('#sheet');if(box&&sheetY!=null)box.scrollTop=sheetY;return}
      const again=id&&document.getElementById(id);
      if(again&&top!=null)window.scrollBy({top:again.getBoundingClientRect().top-top,behavior:'instant'});
    };
    keep();requestAnimationFrame(keep);
    saveSnap();
    try{await api('profile',{timeView:view});}catch{if(ME===user)toast('View changed on this device only');}
  };
  setInterval(()=>{
    if(document.hidden||!ME||document.body.classList.contains('gated'))return;
    for(const el of document.querySelectorAll('.rest-pointer'))el.style.left=restNow()%1440/14.4+'%';
    for(const el of document.querySelectorAll('.rest-now'))el.textContent='Now · '+restClock(restNow());
  },30000);
}
