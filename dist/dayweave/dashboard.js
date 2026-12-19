// DayWeaver home. The existing profile API owns layout storage. No household data goes into preferences.
const dashboardLabels = {
  surprises:'Surprises', dining:'Dining votes', leftovers:'Leftovers', year:'Year in Weave',
  notes:'Notes for later', now:'Right now', question:'Daily question', radar:'Best time together',
  dayOff:'Days off', work:'Work schedules', time:'Our time', sleep:'Sleep planner', plans:'Loose plans', reminders:'Reminders',
  meals:'Meal plan', events:'On the calendar', together:'Coming up together', memories:'Memories',
  chores:'Responsibilities', pets:'Pet care', alerts:'Heads up', anniversary:'Anniversary', shortcuts:'Groceries, recipes, notes & dates'
};
const dashboardOrders = {
  Default: Object.keys(dashboardLabels),
  Essentials: ['work','time','sleep','meals','events','plans','reminders'],
  Relationship: ['now','time','together','notes','memories','question','radar','dayOff','anniversary','year','surprises','events'],
  Household: ['shortcuts','chores','meals','leftovers','pets','alerts','work','events','dining'],
  Custom: ['work','time','sleep','meals','events','now','radar']
};
function dashboardPreset(name) {
  const ids = dashboardOrders[name];
  return { name, items: [...new Set([...ids,...dashboardOrders.Default])].map(id => ({
    id, hide: name !== 'Custom' && !ids.includes(id), pin: name === 'Custom' && id === 'work', small: false
  })) };
}
function dashboardLayout() {
  const saved = ME.prefs.dashboard;
  if (!saved || !Array.isArray(saved.items)) return dashboardPreset('Default');
  const known = new Set(dashboardOrders.Default);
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
function renderDashboard(cards, picker) {
  const layout = dashboardPreview ? dashboardDraft : dashboardLayout();
  let result = layout.name === 'Default' ? '' : picker;
  for (const x of layout.items) {
    if (layout.name === 'Default' && x.id === 'work') result += picker;
    if (x.hide || !cards[x.id]) continue;
    result += `<div class="dw-card${x.small?' compact':''}${x.pin?' pinned':''}">${cards[x.id]}</div>`;
  }
  return result + '<button class="btn ghost" data-act="editDashboard">Edit dashboard</button>';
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
  ACT.editDashboard=()=>{ SHEET_LIVE=null; dashboardDraft=dashboardLayout(); dashboardEditor(); };
  ACT.layoutPreset=el=>{
    const name=el.dataset.arg;
    dashboardDraft=name==='Custom' && ME.prefs.dashboard?.name==='Custom' ? dashboardLayout() : dashboardPreset(name);
    dashboardEditor();
  };
  ACT.layoutAdjust=el=>{
    const [index,key]=el.dataset.arg.split(':'), i=Number(index), item=dashboardDraft.items[i];
    if (key==='up') return dashboardMove(i,Math.max(0,i-1));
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
  const c=wx?.code, weather=c>=95?5:c>=85 || (c>=71 && c<=77)?3:c>=51?2:c>=45?4:c>=2?1:0;
  const now=hour*60+new Date().getMinutes(), rise=day?.sunrise?tmin(day.sunrise):390, set=day?.sunset?tmin(day.sunset):1080;
  const k=now<rise-40||now>=set+45?3:now<rise+50?0:now>=set-55?2:1;
  const condition=['Clear','Cloudy','Rain','Snow','Fog','Thunderstorms'][weather];
  const phase=['Sunrise','Daytime','Sunset','Night'][k];
  const caption=wx?.temp!=null ? Math.round(wx.temp)+'°F · '+condition : HH?.name || 'Your days, connected.';
  const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const theme=DWLook.draft?.theme || ME.prefs.theme;
  const tint=DWLook.art(theme)?.[1]||{coast:'#176499',sakura:'#fa90b3',aurora:'#118976',cabin:'#a65a46',tokyo:'#b82bb8',starfall:'#6732b9'}[theme];
  const colors=[['#6966b7','#ffb89b','#ffda98'],['#377bc1','#92d3fc','#ffefce'],['#41468d','#ed89a0','#ffbd7e'],['#0a1539','#353875','#937eba']][k]
  return `<section class="scene dw-sky" data-key="${Moments.occasion()}-${theme}-${iso}-${hour}-${k}-${weather}-${wx?.temp??'na'}">
${tint ? paintedScene(theme,k,weather,rep,c!=null) : `<svg aria-hidden="true" viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="air" x2="0" y2="1"><stop stop-color="${colors[0]}"/><stop offset=".61" stop-color="${colors[1]}"/><stop offset=".82" stop-color="${colors[2]}"/></linearGradient><radialGradient id="halo"><stop stop-color="#fff2bd" stop-opacity=".82"/><stop offset="1" stop-color="#ffdbb0" stop-opacity="0"/></radialGradient></defs>
<rect width="400" height="180" fill="url(#air)"/>
${tint?`<rect width="400" height="180" fill="${tint}" opacity=".36"/>`:''}
${k===3||k===2?rep(45,i=>`<circle class="star" cx="${i*137%400}" cy="${i*i*7%83}" r="${i%3*.35+.35}" fill="white" style="animation-delay:-${i%4}s"/>`):''}
<g transform="translate(309 ${[92,52,86,51][k]})"><circle r="70" fill="url(#halo)"/><circle r="23" fill="${k===3?'#edf3ff':'#fff2c3'}"/></g>
<g class="cloud" opacity="${weather?'.55':'.22'}" fill="${weather?'#455473':'#fff5f5'}"><path d="M175 54q23-7 35-6q17-17 38 0l37 6zM297 32l24-5q15-15 35-3l44 8zM235 77l41-6 40 6z"/></g>
<path fill="#766598" d="M0 126L165 76 227 105 258 85 303 113 369 74 400 88V180H0Z"/>
<path fill="#504e85" d="M0 117L151 85 237 124 277 103 314 122 400 85V180H0Z"/>
<path fill="#323b67" d="M0 142L153 108 267 138 343 111 400 119V180H0Z"/>
<path fill="#a389aa" d="M150 136H400V180H150Z"/><path stroke="#ffd9ae" opacity=".7" d="M291 138h32m-26 4h31m-46 5h37m-21 5h39m-41 6h19"/>
<path fill="#192849" d="M0 105Q125 108 224 146L319 180H0ZM400 119L310 157 254 180H400Z"/>
${rep(49,i=>{let x=i*9,h=12+i*i%23,y=x<270?113+x*.18:179-(x-270)*.4;return `<path fill="#15233f" d="M${x} ${y-h}l-5 13h3l-6 10h4l-5 11h18l-5-11h4l-6-10h3z"/>`})}
${weather===5?'<path d="M340 18l-28 41h17l-25 42 48-53h-20z" fill="#fff" class="star"/>':''}
${[2,3,5].includes(weather)?rep(34,i=>`<path class="drip" stroke="white" opacity=".65" stroke-linecap="round" stroke-width="${weather===3?3:1}" style="animation-duration:${weather===3?5:1.2}s;animation-delay:-${i*.73}s" d="M${i*131%420} -12l-1 ${weather===3?1:9}"/>`):''}</svg>`}
  ${weather===4?'<i class="mist"></i>':''}<i class="veil"></i>${Living.sky(k,weather,theme)}${Moments.decor()}<button class="enter-cinema" data-act="cinema" aria-label="Open cinematic mode"></button>
  <small>${esc(longDate(iso).toUpperCase())}</small>
  <h1>${esc(Living.hello())},<br>${esc(ME.name)}.</h1>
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
function paintedScene(theme,phase,weather,rep,localWeather){
  const wide=ThemeGallery.modern(theme)?2.03:['aurora','starfall'].includes(theme)?3.07:4.125;
  const flakes=(type,count)=>rep(count,i=>{
    const snow=type==='snow', rain=type==='rain';
    const duration=(rain?0.75:snow?6:8)+(i%7)*(rain?.075:1.15);
    return `<i class="particle ${type}" style="left:${(i*67+9)%110}%;--size:${rain?1:snow?1.4+i%4*.55:4+i%5}px;--drift:${(i%2?1:-1)*(12+i%7*5)}px;animation-duration:${duration}s;animation-delay:-${duration*((i*47+25)%101)/100}s"></i>`;
  });
  const lights=(count,top,spread,water=false)=>rep(count,i=>`<i class="${water?'reflection':'firefly'}" style="left:${(i*79+24)%100}%;top:${top+((i*37)%101)*spread/100}%;animation-delay:-${(i*0.619)%4}s;animation-duration:${1.7+i%5*.6}s"></i>`);
  let effects=ThemeGallery.layers(theme,flakes,lights);
  if(theme==='shrine'&&!localWeather)effects+=flakes('rain',38);
  if(theme==='coast')effects='<i class="beam"></i><i class="beacon"></i>'+lights(27,66,30,true);
  if(theme==='sakura')effects=flakes('petal',22)+lights(15,76,18,true);
  if(theme==='aurora')effects='<i class="ribbons"></i>'+lights(19,1,32);
  if(theme==='cabin')effects='<i class="hearth"></i>';
  if(theme==='tokyo')effects=lights(26,66,18)+lights(23,85,14,true);
  if(theme==='starfall')effects=lights(40,1,45)+'<i class="meteor"></i><i class="meteor second"></i>';
  const precipitation=weather===3?'snow':weather===2||weather===5?'rain':localWeather?'':theme==='cabin'?'snow':theme==='tokyo'?'rain':'';
  return `<div aria-hidden="true" class="dw-art phase-${phase} art-${theme}" style="aspect-ratio:${wide}">
    <img src="/dayweave/scenes/${theme}.webp" alt="" fetchpriority="high">
    ${effects}${precipitation?flakes(precipitation,precipitation==='rain'?57:42):''}
    ${weather===5?'<i class="stormlight"></i>':''}
  </div>`;
}
