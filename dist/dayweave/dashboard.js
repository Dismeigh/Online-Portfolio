// DayWeaver home. The existing profile API owns layout storage. No household data goes into preferences.
const dashboardLabels = {
  surprises:'Surprises', dining:'Dining votes', leftovers:'Leftovers', year:'Year in Weave',
  notes:'Notes for later', now:'Daily Check-in', question:'Daily question', radar:'Best time together',
  dayOff:'Days off', work:'Work schedules', time:'Our time', sleep:'Sleep planner', plans:'Loose plans', reminders:'Reminders',
  meals:'Meal plan', events:'On the calendar', together:'Coming up together', memories:'Memories',
  chores:'Responsibilities', pets:'Pet care', alerts:'Heads up', anniversary:'Anniversary', shortcuts:'Groceries, recipes, notes & dates'
};
const dashboardOrders = {
  Default: ['work','time','meals','events','now','anniversary','pets','reminders','alerts'],
  Essentials: ['work','time','sleep','meals','events','plans','reminders'],
  Relationship: ['now','time','together','notes','memories','question','radar','dayOff','anniversary','year','surprises','events'],
  Household: ['shortcuts','chores','meals','leftovers','pets','alerts','work','events','dining'],
  Custom: ['work','time','sleep','meals','events','now','radar']
};
function dashboardPreset(name) {
  const ids = dashboardOrders[name];
  return { name, items: [...new Set([...ids,...Object.keys(dashboardLabels)])].map(id => ({
    id, hide: name !== 'Custom' && !ids.includes(id), pin: name === 'Custom' && id === 'work', small: name==='Default' && ['time','meals','anniversary','pets'].includes(id)
  })) };
}
function dashboardLayout() {
  const saved = ME.prefs.dashboard;
  if (!saved || saved.name==='Default' || !Array.isArray(saved.items)) return dashboardPreset('Default');
  const known = new Set(Object.keys(dashboardLabels));
  const items = saved.items.filter(x => known.delete(x.id)).map(x => ({...x}));
  for (const id of known) {
    const item={id,hide:false,small:false,pin:false};
    const after=items.findIndex(x=>x.id==='time'&&!x.pin);
    if(id==='sleep' && after>=0)items.splice(after+1,0,item);
    else items.push(item);
  }
  return {name:saved.name,items};
}
let dashboardDraft, dashboardPreview = false, dashboardSaving = false;
function homeSummary(id,sel){
 const a=annivInfo();
 switch(id){
   case 'work':return people().map(p=>p.name+' · '+(shiftsOn(sel,p.id).map(shiftText).join(', ')||'No shift')).join(' / ');
   case 'time':return ourTimeText(ourTime(sel))[0];
   case 'meals':return mealsOn(sel).map(m=>m.slot+' · '+m.name+(m.time?' · '+tfmt(tmin(m.time)):'')).join(' / ')||'Choose meals';
   case 'anniversary':return a?(a.days?a.days+' days to go':'Today!'):'Set a date';
   case 'pets':return D.pet.map(p=>p.name).join(', ')||'Set up pet care';
   case 'events':return eventsOn(sel).length+' scheduled';
   case 'now':return 'Mood & energy today';
   case 'chores':return openTasks().length+' open';
   default:return 'Show details';
 }
}
function renderDashboard(cards,picker){
 const layout=dashboardPreview?dashboardDraft:dashboardLayout(),sel=isoAdd(todayIso(),DAY);
 const items=layout.items.filter(x=>!x.hide&&cards[x.id]);
 const smart=layout.name==='Default'&&!dashboardPreview&&Organize.get('smart')==='on'&&!DAY;
 if(smart){
   const hour=dayParts().hour;
   const priority=hour>=16?['meals','time']:hour<10?['work','events']:['events','meals'];
   const weight=x=>x.pin?-1:priority.includes(x.id)?priority.indexOf(x.id):2;
   items.sort((a,b)=>weight(a)-weight(b));
 }
 let result=picker;
 for(const x of items){
   const id=x.id, label=dashboardLabels[id];
   const size=(!dashboardPreview&&Organize.get('size-'+id))||(x.small?'compact':'expanded');
   const control=`<button type="button" class="dw-size" data-act="cardSize" data-arg="${id}" aria-label="Display options for ${esc(label)}">•••</button>`;
   const body=size==='collapsed'?`<button class="dw-closed" data-act="cardSet" data-arg="${id}|expanded"><b>${esc(label)}</b><small>${esc(homeSummary(id,sel))}</small></button>`:cards[id];
   result+=`<div id="card-${id}" class="dw-card dw-block ${size}${x.pin?' pinned':''}">${control}${body}</div>`;
 }
 return result;
}
const dashboardFooter = preview => `<div class="btns editfoot">
  <button class="btn ghost" data-act="${preview?'layoutBack':'layoutPreview'}">${preview?'Back to edit':'Preview'}</button>
  <button class="btn" data-act="layoutSave">Save layout</button></div>`;
function dashboardEditor(keep=false) {
  const scroll = keep ? $('#sheet').scrollTop : 0;
  const {name, items} = dashboardDraft;
  openSheet(`<div id="dwEditor"><h2>Edit dashboard</h2>
  <p class="dim small">Only your dashboard changes. Your layout follows you across devices.</p>
  <div class="row" style="flex-wrap:wrap;gap:6px;margin:14px 0">
    ${Object.keys(dashboardOrders).map(n=>`<button class="chip ${name===n?'on':''}" data-act="layoutPreset" aria-pressed="${name===n}" data-arg="${n}">${n}</button>`).join('')}
  </div><div class="spread"><b>Dashboard cards</b><button data-act="layoutPreset" data-arg="Default">Reset</button></div>
  <button class="chip" data-act="smartOrder" aria-pressed="${Organize.get('smart')==='on'}">Default layout · Smart order ${Organize.get('smart')==='on'?'on':'off'}</button>
  <p class="dim small">Smart order brings up work in the morning, events at midday and meals in the evening. Card display overrides and smart order apply on this device.</p>
  <p class="dim small">Drag to reorder or tap a handle to move up. Pinned cards stay first. Some cards only appear when relevant.</p>
  ${items.map(({id,hide,pin,small},i)=>`<div class="dw-line" data-index="${i}">
    <button class="grip" aria-label="Move ${dashboardLabels[id]} up" data-act="layoutAdjust" data-arg="${i}:up">⠿</button>
    <b class="${hide?'dim':''}">${dashboardLabels[id]}</b>
    ${[['pin',pin?'Pinned':'Pin',pin],['small',small?'Compact':'Full',small],['hide',hide?'Show':'Hide',false]].map(([key,label,on])=>
      `<button class="${on?'chosen':''}" aria-label="${dashboardLabels[id]} · ${label}" data-act="layoutAdjust" data-arg="${i}:${key}">${label}</button>`).join('')}
  </div>`).join('')}${dashboardFooter(false)}</div>`);
  $('#sheet').scrollTop=scroll;
}
function dashboardMove(i,j) {
  const items = dashboardDraft.items;
  if (i!==j) items.splice(j,0,items.splice(i,1)[0]);
  items.sort((a,b)=>Number(b.pin)-Number(a.pin));
  dashboardDraft.name='Custom';
  dashboardEditor(true);
}
function installDashboard() {
ACT.cardSize=el=>{
 const id=el.dataset.arg;
 SHEET_LIVE=null;
 openSheet('<h2>'+esc(dashboardLabels[id])+'</h2>'+Organize.links(['Collapsed','Compact','Expanded'].map(s=>['cardSet',s,id+'|'+s.toLowerCase()]))+'<button class="btn ghost" data-act="editDashboard">Edit dashboard</button>');
};
ACT.cardSet=el=>{
 const [id,size]=el.dataset.arg.split('|');
 Organize.put('size-'+id,size);
 if(el.closest('#sheet'))closeSheet();
 patchPartnerView();
};
ACT.smartOrder=()=>{
 Organize.put('smart',Organize.get('smart')==='on'?'off':'on');
 dashboardEditor(true);patchPartnerView();
};

  const resets=new Set();
  ACT.editDashboard=()=>{ resets.clear(); SHEET_LIVE=null; dashboardDraft=dashboardLayout(); dashboardEditor(); };
  ACT.layoutPreset=el=>{
    const name=el.dataset.arg;
    Object.keys(dashboardLabels).forEach(id=>resets.add(id));
    dashboardDraft=name==='Custom' && ME.prefs.dashboard?.name==='Custom' ? dashboardLayout() : dashboardPreset(name);
    dashboardEditor();
  };
  ACT.layoutAdjust=el=>{
    const [index,key]=el.dataset.arg.split(':'), i=Number(index), item=dashboardDraft.items[i];
    if (key==='up') return dashboardMove(i,Math.max(0,i-1));
    if(key==='small')resets.add(item.id);
    item[key]=!item[key];
    if (key==='pin' && item.pin) item.hide=false;
    if (key==='hide' && item.hide) item.pin=false;
    dashboardMove(i,i);
  };
  ACT.layoutPreview=()=>{
    dashboardPreview=true;
    try {
      const preview=document.createElement('div');
      preview.innerHTML=viewHome();
      preview.querySelectorAll('[id]').forEach(el=>{if(!el.closest('svg'))el.removeAttribute('id');});
      openSheet(`<h2>Layout preview</h2><div inert class="dw-preview">${preview.innerHTML}</div>${dashboardFooter(true)}`);
    } finally { dashboardPreview=false; }
  };
  ACT.layoutBack=()=>dashboardEditor();
  ACT.layoutSave=async el=>{
    if (dashboardSaving) return;
    const user=ME, panel=el.closest('#sheetBody');
    dashboardSaving=true;
    panel.querySelectorAll('button').forEach(b=>b.disabled=true);
    try {
      const r=await api('profile',{dashboard:dashboardDraft});
      if (ME!==user) return;
      ME.prefs=r.prefs;
      resets.forEach(id=>Organize.put('size-'+id,''));
      saveSnap();
      if (el.isConnected) closeSheet();
      show(VIEW);
      toast('Dashboard saved');
    } catch(x) { toast(x.message); }
    finally {
      dashboardSaving=false;
      if(el.isConnected)panel.querySelectorAll('button').forEach(b=>b.disabled=false);
    }
  };
  let drag;
  document.addEventListener('pointerdown',e=>{
    const grip=e.target.closest('#dwEditor .grip');
    if(!grip || !e.isPrimary || grip.disabled)return;
    drag={i:Number(grip.parentElement.dataset.index),pointer:e.pointerId};
    grip.setPointerCapture(e.pointerId);
  });
  const target=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest('.dw-line');
  document.addEventListener('pointermove',e=>{
    if(drag?.pointer!==e.pointerId)return;
    $('.dw-line.over')?.classList.remove('over');
    target(e)?.classList.add('over');
    if(e.clientY<95)$('#sheet').scrollTop-=14;
    if(e.clientY>innerHeight-100)$('#sheet').scrollTop+=14;
  });
  document.addEventListener('pointerup',e=>{
    if(drag?.pointer!==e.pointerId)return;
    const i=drag.i,j=target(e)?.dataset.index;
    drag=null;
    $('.dw-line.over')?.classList.remove('over');
    if(j!=null && i!==Number(j))dashboardMove(i,Number(j));
  });
  document.addEventListener('pointercancel',()=>{drag=null;$('.dw-line.over')?.classList.remove('over');});
  document.addEventListener('visibilitychange',async ()=>{
    if(document.hidden || !ME || document.body.classList.contains('gated'))return;
    if($('#root .dw-sky'))syncSky();
    // Reload just the layout on return from another device, leaving open edits alone.
    const owner=ME, before=owner.prefs.dashboard;
    if(dashboardSaving || navigator.onLine===false)return;
    try {
      const {me,partner}=await api('me');
      if(ME!==owner || me.id!==owner.id || dashboardSaving || before!==owner.prefs.dashboard)return;
      if(JSON.stringify([before,owner.prefs.sleep,PARTNER?.sleep])!==JSON.stringify([me.prefs.dashboard,me.prefs.sleep,partner?.sleep])){
        if(!sleepSaving){owner.prefs.sleep=me.prefs.sleep;PARTNER=partner;}
        owner.prefs.dashboard=me.prefs.dashboard;
        saveSnap();
        if(['home','calendar'].includes(VIEW))show(VIEW);
      }
    } catch {} // Keep the last synced layout offline.
  });
}

// Forecast stays inside the existing home-area weather cache.
let skyArea, skyTimer, stripObserver;
function stopDashboard(){
  clearInterval(skyTimer);
  stripObserver?.disconnect();
  dashboardDraft=null;
  skyArea=null;
  WXD=null; WXAT=0;
}
function dashboardMounted(view){
  clearInterval(skyTimer);
  stripObserver?.disconnect();
  if(view!=='home')return;
  if(D.pet.length&&(!petArt||artOwner!==ME.id)&&!loadingArt){
    const owner=ME;
    loadPortraits().then(()=>{
      const row=$('#card-pets .pets98');
      if(row&&ME===owner&&petArt)row.outerHTML=Atlas.pets(isoAdd(todayIso(),DAY));
    });
  }
  syncSky();
  skyTimer=setInterval(()=>{if(!document.hidden)syncSky();},60000);
  const rail=$('#root #quickStrip .row');
  if(!rail)return;
  rail.id='rail';
  const pager=document.createElement('div');
  pager.id='pager'; pager.setAttribute('aria-hidden','true');rail.after(pager);
  function measure(){
    if(!rail.clientWidth)return;
    const max=rail.scrollWidth-rail.clientWidth,x=rail.scrollLeft;
    const n=Math.ceil(max/(rail.clientWidth*.7))+1;
    rail.style.maskImage=rail.style.webkitMaskImage=`linear-gradient(90deg,${x>3?'transparent':'black'},black 9%,black 89%,${x<max-3?'transparent':'black'})`;
    pager.hidden=max<2;
    pager.innerHTML=max<2?'':Array.from({length:n},(_,i)=>`<i class="${i===Math.round(x/max*(n-1))?'lit':''}"></i>`).join('');
  }
  rail.onscroll=measure;
  if(window.ResizeObserver){stripObserver=new ResizeObserver(measure);stripObserver.observe(rail);}
  measure();
}
function syncSky(){
  if(skyArea!==HH?.near){skyArea=HH?.near;WXD=null;WXAT=0;}
  updateSky();
  if(homeNear() && navigator.onLine!==false && Date.now()-WXAT>=1200000)loadWx();
}
function updateSky(){
  const current=$('#root .dw-sky');
  if(!current || !ME)return;
  Living.update();
  const template=document.createElement('template');
  template.innerHTML=dashboardSky();
  const next=template.content.firstElementChild;
  if(current.dataset.key!==next.dataset.key || current.textContent!==next.textContent)current.replaceWith(next);
}
function dashboardSky(){
  const {iso,hour}=dayParts(), day=HH?.near===skyArea && WXD?.days?.[iso], wx=day?.hours?.[hour];
  const c=wx?.code, forecast=c>=95?5:c>=85 || (c>=71 && c<=77)?3:c>=51?2:c>=45?4:c>=2?1:0;
  const now=hour*60+new Date().getMinutes(), rise=day?.sunrise?tmin(day.sunrise):390, set=day?.sunset?tmin(day.sunset):1080;
  const k=now<rise-40||now>=set+45?3:now<rise+50?0:now>=set-55?2:1;
  const condition=['Clear','Cloudy','Rain','Snow','Fog','Thunderstorms'][forecast];
  const phase=['Sunrise','Daytime','Sunset','Night'][k];
  const caption=wx?.temp!=null ? Math.round(wx.temp)+'°F · '+condition : HH?.name || 'Your days, connected.';
  const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const theme=DWLook.draft?.theme || document.documentElement.dataset.theme || ME.prefs.theme;
  const weather=ThemeGallery.sceneWeather(theme,forecast);
  const sheltered=['reef','library','orbit','cafe'].includes(theme);
  const tint=DWLook.art(theme)?.[1]||{coast:'#176499',sakura:'#fa90b3',aurora:'#118976',cabin:'#a65a46',tokyo:'#b82bb8',starfall:'#6732b9'}[theme];
  const colors=(theme==='evening' ? [
    ['#71476f','#f29f9f','#ffdb9b'],['#825c9f','#ffa997','#ffe5b6'],
    ['#503262','#ed7294','#ffbe79'],['#1c153e','#643b75','#bd7296']
  ] : theme==='woven' ? [
    ['#5b778e','#f5cda1','#fce2ad'],['#368c9a','#98dace','#ffefb4'],
    ['#3f687a','#eea674','#fbda97'],['#0c233b','#295463','#599485']
  ] : [
    ['#6966b7','#ffb89b','#ffda98'],['#377bc1','#92d3fc','#ffefce'],
    ['#41468d','#ed89a0','#ffbd7e'],['#0a1539','#353875','#937eba']
  ])[k];
  return `<section class="scene dw-sky" data-snow="${ThemeGallery.snowy(theme)}" style="--sky-top:${colors[0]};--sky-mid:${colors[1]};--sky-light:${colors[2]};${tint?`--ratio:${sceneRatio(theme)}`:''}" data-key="${Moments.occasion()}-${theme}-${iso}-${hour}-${k}-${weather}-${c??'none'}-${wx?.temp??'na'}">
${tint?`<dw-sky-paint aria-hidden="true" data-scene="${esc(theme)}"></dw-sky-paint>`:''}
${tint ? paintedScene(theme,k,weather,rep,c!=null,c) : `<svg aria-hidden="true" viewBox="0 0 400 180" preserveAspectRatio="xMidYMax meet">
<defs><linearGradient id="air" x2="0" y2="1"><stop stop-color="${colors[0]}"/><stop offset=".61" stop-color="${colors[1]}"/><stop offset=".82" stop-color="${colors[2]}"/></linearGradient><radialGradient id="halo"><stop stop-color="#fff2bd" stop-opacity=".82"/><stop offset="1" stop-color="#ffdbb0" stop-opacity="0"/></radialGradient></defs>
<rect width="400" height="180" fill="url(#air)"/>
${tint?`<rect width="400" height="180" fill="${tint}" opacity=".36"/>`:''}
${k===3||k===2?rep(45,i=>`<circle class="star" cx="${i*137%400}" cy="${i*i*7%83}" r="${i%3*.35+.35}" fill="white" style="animation-delay:-${i%4}s"/>`):''}
<g transform="translate(309 ${[92,52,86,51][k]})"><circle r="70" fill="url(#halo)"/><circle r="23" fill="${k===3?'#edf3ff':'#fff2c3'}"/></g>
<g class="cloud" opacity="${weather?'.55':'.22'}" fill="${weather?'#455473':'#fff5f5'}"><path d="M175 54q23-7 35-6q17-17 38 0l37 6zM297 32l24-5q15-15 35-3l44 8zM235 77l41-6 40 6z"/></g>
${quietHorizon(theme,rep)}
${weather===5?'<path d="M340 18l-28 41h17l-25 42 48-53h-20z" fill="#fff" class="star"/>':''}
${[2,3,5].includes(weather)?rep(34,i=>`<path class="drip" stroke="white" opacity=".65" stroke-linecap="round" stroke-width="${weather===3?3:1}" style="animation-duration:${weather===3?5:1.2}s;animation-delay:-${i*.73}s" d="M${i*131%420} -12l-1 ${weather===3?1:9}"/>`):''}</svg>`}
  ${!tint?Edition.land(theme):''}${!sheltered&&weather===4?'<i class="mist"></i>':''}<dw-canopy aria-hidden="true" data-scene="${esc(theme)}" data-local="${c!=null}" data-code="${Number(c)}" data-weather="${sheltered?0:weather}"></dw-canopy><i class="veil"></i>${Living.sky(k,sheltered?1:weather,theme)}${Moments.decor()}<button class="enter-cinema" data-act="cinema" aria-label="Open cinematic mode"></button>
  ${Atlas.depth(theme,k)}<small>${esc(longDate(iso).toUpperCase())}</small>
  <h1>${esc(Living.hello())}, ${esc(ME.name)}.</h1>
  <b>${esc(caption)}</b><span class="skychange">${phase}</span></section>`;
}

const calendarSignals=[['Event','#ffd18a'],['Meal','#75dfc1'],['Day off','#cfb3ff'],['Trip','#ff9fbd'],['Plan','#99bcff']];
function calendarMarks(iso){
  const workers=[],off=[];
  for(const p of people()){
    if(!CALF[p.me?'me':'partner'])continue;
    const shifts=shiftsOn(iso,p.id);
    if(shifts.some(s=>s.status==='scheduled'||s.status==='completed'))workers.push(p);
    if(shifts.some(s=>!WORKS.includes(s.status)))off.push(p.name);
  }
  const flags=[CALF.events&&eventsOn(iso).length,CALF.meals&&mealsOn(iso).length,off.length,CALF.events&&tripsOn(iso).length,CALF.events&&plansOn(iso).length];
  const sleepers=people().filter(p=>CALF[p.me?'me':'partner'] && restOn(iso,p.id).length);
  return `<span class="dw-mark">${workers.map(p=>`<i style="background:${esc(p.color)}"></i>`).join('')}</span>
    <span class="sleep-strips">${sleepers.map(p=>`<i style="background:${sleepPlan(p.id).color}"></i>`).join('')}</span>
    <span class="dw-marks">${flags.map((f,i)=>f?`<i style="background:${calendarSignals[i][1]}"></i>`:'').join('')}</span>`;
}
function calendarKey(){
  return '<div class="dw-legend">'+people().filter(p=>sleepPlan(p.id)).map(p=>`<span style="color:var(--text)"><b style="color:${sleepPlan(p.id).color}">☾</b> ${esc(p.name)}</span>`).join('')+calendarSignals.map(([label,color])=>`<span><b style="color:${color}">●</b> ${label}</span>`).join('')+'</div>';
}

// Scenic art stays still. Independent layers provide depth, weather and light.
function sceneRatio(theme){
  return ThemeGallery.modern(theme)?873/430:['aurora','starfall'].includes(theme)?1240/404:1254/304;
}
function paintedScene(theme,phase,weather,rep,localWeather,code){
  weather=ThemeGallery.sceneWeather(theme,weather);
  const outside=weather;
  if(['reef','library','orbit','cafe'].includes(theme))weather=0;
  const wide=sceneRatio(theme);
  const flakes=(type,count)=>rep(count,i=>{
    const snow=type==='snow', rain=type==='rain';
    const duration=(rain?0.75:snow?6:8)+(i%7)*(rain?.075:1.15);
    return `<i class="particle ${type}" style="left:${(i*67+9)%110}%;--size:${rain?1:snow?1.4+i%4*.55:4+i%5}px;--drift:${(i%2?1:-1)*(12+i%7*5)}px;animation-duration:${duration}s;animation-delay:-${duration*((i*47+25)%101)/100}s"></i>`;
  });
  const effects=`<dw-landscape data-code="${Number(code)}" data-local="${localWeather}" data-outside="${outside}" data-scene="${theme}"></dw-landscape>`+(theme==='shrine'&&!localWeather?flakes('rain',36):'');
  const precipitation=weather===3?'snow':weather===2||weather===5?'rain':localWeather?'':theme==='cabin'?'snow':theme==='tokyo'?'rain':'';
  return `<div aria-hidden="true" data-snow="${ThemeGallery.snowy(theme)}" class="dw-art phase-${phase} art-${theme}" style="aspect-ratio:${wide}">
    <img src="/dayweave/scenes/${theme}.webp" alt="" fetchpriority="high">
    ${effects}${Edition.land(theme)}${DWPlus.seasonal(theme)}${precipitation?flakes(precipitation,precipitation==='rain'?57:42):''}
    ${weather>0?`<dw-weather data-condition="${weather}"></dw-weather>`:''}
  </div>`;
}
// The quieter themes keep the live sky and weather, with their own horizon.
function quietHorizon(theme,rep){
  // Contours share the same viewBox as the animated canopy. Each stand
  // is one path, including the gaps between the treetops.
  const forest=(start,end,count,height,color,ground)=>{
    const path=rep(count,i=>{
      const u=i/count,x=Math.round(start+u*(end-start)),y=Math.round(ground(x));
      const h=height*(.46+.54*Math.abs(Math.sin(i*35.26))),w=h*.20;
      const point=(a,b)=>Math.round(x+w*a)+' '+Math.round(y-h*b);
      return 'M'+point(0,1)+[[-.55,.54],[-.26,.61],[-.86,.26],[-.49,.36],[-1,0],[1,0],[.49,.36],[.86,.26],[.26,.61],[.55,.54]].map(v=>'L'+point(...v)).join('')+'Z';
    });
    return '<path fill="'+color+'" d="'+path+'"/>';
  };
  if(theme==='woven')return `
    <path fill="#679597" d="M0 96Q33 79 81 96T164 95Q208 73 247 97T342 90L400 70V180H0Z"/>
    <path fill="#487e7c" d="M0 103Q31 81 125 118T313 115L400 89V180H0Z"/>
    ${forest(350,412,21,33,'#336666',x=>112-(x-350)*.39)}
    <path fill="#30595c" d="M0 133Q119 91 187 122T310 128L400 90V180H0Z"/>
    <path fill="#447569" d="M0 153Q189 166 264 136T410 127V180H0Z"/>
    ${forest(246,306,13,26,'#254f51',x=>140-(x-246)*.29)}
    <g transform="translate(307 97)">
      <path fill="#29404b" d="M26 16V1H31V15M0 16L19 0L38 16V33H0Z"/>
      <path fill="#172e40" d="M-5 16L19 -4L43 16H36L19 3L2 16ZM16 33V21H22V33Z"/>
      <path stroke="#ffda93" stroke-width="1" d="M-5 16L19 -4L43 16" fill="none"/>
      <path fill="#ffd98d" d="M6 18h6v8H6zM25 18h6v8h-6z"/>
      <path stroke="#673e33" stroke-width=".85" d="M9 18v8m19-8v8M6 22h6m13 0h6"/>
    </g>
    <path fill="#d4b97d" d="M323 130Q290 138 315 144T252 176H295Q354 149 321 143T328 130Z"/>
    <path fill="#244b50" d="M0 129Q86 121 206 155T420 127V180H0Z"/>
    ${forest(0,102,23,47,'#173345',x=>140+x*.18)}
    ${forest(359,420,11,52,'#173345',x=>160-(x-359)*.51)}
    <path fill="#173345" d="M0 130Q80 142 168 180H0ZM400 131Q383 156 308 180H400Z"/>`;
  if(theme==='evening')return `
    <path fill="#ac6685" d="M0 112L56 84L72 87L108 71L152 90L186 96L219 111L237 105L282 124L400 76V180H0Z"/>
    <path fill="#834665" d="M0 115Q70 79 157 112L235 129L400 109V180H0Z"/>
    <path fill="#bf788c" d="M0 125H400V180H0Z"/>
    <path fill="#f7b08d" d="M196 125H372L343 129L200 127Z"/>
    ${rep(42,i=>`<path stroke="${i%3?'#703b67':'#ffcab0'}" opacity=".37" stroke-width=".62" d="M${126+i*77%254} ${128+i*11%51}h${4+i*9%25}"/>`)}
    <path fill="#5d355b" d="M0 95Q128 97 225 147L152 141L209 156H0ZM400 106L360 123L322 126L400 128Z"/>
    <path fill="#302342" d="M0 123Q120 137 248 180H0ZM400 135L369 148L343 154L382 153L308 180H400Z"/>
    ${forest(0,127,24,28,'#302342',x=>126+x*.22)}
    ${forest(375,415,11,37,'#302342',x=>150-(x-375)*.42)}
    <g class="still-sail"><path fill="#683d60" d="M247 137H266L262 140H250ZM257 119V136H248Z"/>
    <path fill="#ffe2ba" d="M258 122L265 136H258Z"/></g>`;
  return `
    <path fill="#7295b6" d="M0 106L54 70L99 99L155 48L169 63L177 62L212 94L235 79L257 82L283 59L352 108L400 80V180H0Z"/>
    <path fill="#395779" d="M155 48L169 63L177 62L215 96L202 113L156 71L133 94ZM283 59L352 108L315 117L279 80L254 99Z"/>
    <path fill="#d4ebf1" d="M114 86L155 48L169 63L177 62L201 84L176 69L170 73L156 58L151 75L146 67ZM252 88L283 59L313 80L290 72L284 79L279 70L271 82L269 77Z"/>
    <path fill="#44678a" d="M0 82L137 118L188 101L256 121L382 88L400 96V180H0Z"/>
    <path fill="#294967" d="M0 108L82 125L131 119L209 140L269 137L345 108L400 118V180H0Z"/>
    <path fill="#708ea8" d="M102 138H313L227 156Z"/>
    <path fill="#1c3550" d="M0 119L253 159L400 111V180H0Z"/>
    ${forest(0,159,36,36,'#162d46',x=>134+x*.26)}
    ${forest(227,413,43,49,'#162d46',x=>170-(x-227)*.29)}
    <path fill="#162d46" d="M0 132L179 179L242 164L400 119V180H0Z"/>`;
}
