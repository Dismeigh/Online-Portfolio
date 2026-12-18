// DayWeaver home. The existing profile API owns layout storage. No household data goes into preferences.
const dashboardLabels = {
  surprises:'Surprises', dining:'Dining votes', leftovers:'Leftovers', year:'Year in Weave',
  notes:'Notes for later', now:'Right now', question:'Daily question', radar:'Best time together',
  dayOff:'Days off', work:'Work schedules', time:'Our time', plans:'Loose plans', reminders:'Reminders',
  meals:'Meal plan', events:'On the calendar', together:'Coming up together', memories:'Memories',
  chores:'Responsibilities', pets:'Pet care', alerts:'Heads up', anniversary:'Anniversary', shortcuts:'Groceries, recipes, notes & dates'
};
const dashboardOrders = {
  Default: Object.keys(dashboardLabels),
  Essentials: ['work','time','meals','events','plans','reminders'],
  Relationship: ['now','time','together','notes','memories','question','radar','dayOff','anniversary','year','surprises','events'],
  Household: ['shortcuts','chores','meals','leftovers','pets','alerts','work','events','dining'],
  Custom: ['work','time','meals','events','now','radar']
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
  for (const id of known) items.push({id,hide:false,small:false,pin:false});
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
      const {me}=await api('me');
      if(ME!==owner || me.id!==owner.id || dashboardSaving || before!==owner.prefs.dashboard)return;
      if(JSON.stringify(before)!==JSON.stringify(me.prefs.dashboard)){
        owner.prefs.dashboard=me.prefs.dashboard;
        saveSnap();
        if(VIEW==='home')show('home');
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
  const theme=ME.prefs.theme;
  const tint={coast:'#176499',sakura:'#fa90b3',aurora:'#118976',cabin:'#a65a46',tokyo:'#b82bb8',starfall:'#6732b9'}[theme];
  const colors=[['#6966b7','#ffb89b','#ffda98'],['#377bc1','#92d3fc','#ffefce'],['#41468d','#ed89a0','#ffbd7e'],['#0a1539','#353875','#937eba']][k]
  return `<section class="scene dw-sky" data-key="${theme}-${iso}-${hour}-${k}-${weather}-${wx?.temp??'na'}">
<svg aria-hidden="true" viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="air" x2="0" y2="1"><stop stop-color="${colors[0]}"/><stop offset=".61" stop-color="${colors[1]}"/><stop offset=".82" stop-color="${colors[2]}"/></linearGradient><radialGradient id="halo"><stop stop-color="#fff2bd" stop-opacity=".82"/><stop offset="1" stop-color="#ffdbb0" stop-opacity="0"/></radialGradient></defs>
<rect width="400" height="180" fill="url(#air)"/>
${tint?`<rect width="400" height="180" fill="${tint}" opacity=".36"/>`:''}
${k===3||k===2?rep(45,i=>`<circle class="star" cx="${i*137%400}" cy="${i*i*7%83}" r="${i%3*.35+.35}" fill="white" style="animation-delay:-${i%4}s"/>`):''}
<g transform="translate(309 ${[92,52,86,51][k]})"><circle r="70" fill="url(#halo)"/><circle r="23" fill="${k===3?'#edf3ff':'#fff2c3'}"/></g>
<g class="cloud" opacity="${weather?'.55':'.22'}" fill="${weather?'#455473':'#fff5f5'}"><path d="M175 54q23-7 35-6q17-17 38 0l37 6zM297 32l24-5q15-15 35-3l44 8zM235 77l41-6 40 6z"/></g>
${personalLandscape(theme, rep, k) || `<path fill="#766598" d="M0 126L165 76 227 105 258 85 303 113 369 74 400 88V180H0Z"/>
<path fill="#504e85" d="M0 117L151 85 237 124 277 103 314 122 400 85V180H0Z"/>
<path fill="#323b67" d="M0 142L153 108 267 138 343 111 400 119V180H0Z"/>
<path fill="#a389aa" d="M150 136H400V180H150Z"/><path stroke="#ffd9ae" opacity=".7" d="M291 138h32m-26 4h31m-46 5h37m-21 5h39m-41 6h19"/>
<path fill="#192849" d="M0 105Q125 108 224 146L319 180H0ZM400 119L310 157 254 180H400Z"/>
${rep(49,i=>{let x=i*9,h=12+i*i%23,y=x<270?113+x*.18:179-(x-270)*.4;return `<path fill="#15233f" d="M${x} ${y-h}l-5 13h3l-6 10h4l-5 11h18l-5-11h4l-6-10h3z"/>`})}
`}
${weather===5?'<path d="M340 18l-28 41h17l-25 42 48-53h-20z" fill="#fff" class="star"/>':''}
${[2,3,5].includes(weather)?rep(34,i=>`<path class="drip" stroke="white" opacity=".65" stroke-linecap="round" stroke-width="${weather===3?3:1}" style="animation-duration:${weather===3?5:1.2}s;animation-delay:-${i*.73}s" d="M${i*131%420} -12l-1 ${weather===3?1:9}"/>`):''}</svg>
  ${weather===4?'<i class="mist"></i>':''}<i class="veil"></i>
  <small>${esc(longDate(iso).toUpperCase())}</small>
  <h1>${esc(greeting())},<br>${esc(ME.name)}.</h1>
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
  return `<span class="dw-mark">${workers.map(p=>`<i style="background:${esc(p.color)}"></i>`).join('')}</span>
    <span class="dw-marks">${flags.map((f,i)=>f?`<i style="background:${calendarSignals[i][1]}"></i>`:'').join('')}</span>`;
}
function calendarKey(){
  return '<div class="dw-legend">'+calendarSignals.map(([label,color])=>`<span><b style="color:${color}">●</b> ${label}</span>`).join('')+'</div>';
}

// Drawn behind the live forecast so weather and the day/night cycle stay visible.
function personalLandscape(theme, rep) {
  const ridge='<path fill="#403469" d="M0 96L96 68 191 117 244 80 300 119 368 69 400 89V180H0Z"/>';
  const ice='<path fill="#e8e2ff" d="M216 100l28-20 26 18-20-6-9 5-5-5zM337 92l31-23 25 16-20-4-9 7-6-5z"/>';
  const woods=rep(34,i=>`<path fill="#101931" transform="translate(${i*13} ${112+i*i%28}) scale(${.72+i%4*.12})" d="M0 0l-10 24h5l-11 21h11l-13 24h36L5 45h11L5 24h5Z"/>`);
  const ground='<path fill="#101931" d="M0 132Q180 90 290 151T400 123V180H0Z"/>';
  const petals=snow=>rep(22,i=>`<ellipse class="dw-petal" cx="${i*113%445}" cy="-10" rx="${snow?1.65:4}" ry="1.9" fill="${snow?'#fff':'#ffd7ed'}" style="animation-duration:${7+i%5}s;animation-delay:-${i*.684}s"/>`);
  switch(theme){
    case 'coast':
      return `<path fill="#164671" d="M0 111H400V180H0Z"/>
      ${rep(9,i=>`<path class="dw-wave" d="M0 ${113+i*8} q20 -4 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0" fill="none" stroke="#74d6ef" opacity=".52" style="animation-delay:-${i*.65}s"/><path stroke="#ffedc4" opacity=".8" d="M${297-i*2+i%2*10} ${114+i*6}h${17+i*3}"/>`)}
      <path fill="#0b213b" d="M0 87L121 112 198 160 265 180H0ZM322 142L360 118 400 108V180H355Z"/>
      <path fill="#e9e5da" d="M350 126l4-44h8l4 39z"/><path fill="#b95165" d="M352 109l1-10h11v10zM348 81l10-10 10 10z"/><path stroke="#fff3a9" stroke-width="6" d="M352 85h12"/>`;
    case 'sakura':
      return ridge+ground+`<path stroke="#452139" stroke-width="6" fill="none" d="M407 60Q355 20 217 17M370 41L305 8M379 40L342 68"/>`+
        rep(74,i=>`<circle cx="${215+i*61%197}" cy="${i*i%30+(i%4)*4}" r="${4+i%9}" fill="${['#e986ac','#ffd3df','#faadc7'][i%3]}"/>`)+
        '<path fill="#bd4060" d="M246 117h95v6h-95zm10-18h7v64h-7zm67 0h7v64h-7z"/><path d="M236 93Q290 103 347 93L341 104H242Z" fill="#392442"/>'+petals(false);
    case 'aurora':
      return `<defs><linearGradient id="ribbon" x2="0" y2="1"><stop stop-color="#65ecef" stop-opacity="0"/><stop offset=".87" stop-color="#7dffbd"/><stop offset="1" stop-color="#58e9cf" stop-opacity="0"/></linearGradient></defs>
      ${rep(3,i=>`<path class="dw-curtain" style="animation-delay:-${i*2}s" d="M0 -35H450V${42+i*14}C300 130 294 -20 170 72S45 55 0 94Z" fill="url(#ribbon)" opacity=".75"/>`)}`+ridge+ice+woods+ground;
    case 'cabin':
      return ridge+ice+woods+ground+`<path fill="#e4e0ea" d="M115 180Q300 116 420 153V180Z"/><path fill="#773b2e" d="M249 150V99L288 65 324 103H357V149Z"/><path fill="#45253a" d="M238 107l49-48h43l38 48h-48l-33-34-37 34z"/><path stroke="white" stroke-width="6" fill="none" d="M238 107l49-48h44l37 48"/><path class="dw-spark" fill="#ffcb69" d="M257 115h16v18h-16zm72 0h17v18h-17zm-46-20h10v10h-10z"/><path fill="#402134" d="M286 150v-34h17v34z"/>`+petals(true);
    case 'tokyo':
      return rep(18,i=>{const y=48+i*71%68;return `<g transform="translate(${i*24},${y})"><rect width="25" height="145" fill="${i%2?'#231942':'#111837'}"/>${rep(10,j=>`<path d="M4 ${6+8*j}h5m4 0h6" stroke="${['#ff74d5','#6beffa','#7761c2'][(i+j)%3]}" stroke-width="3"/>`)}</g>`})+
      '<path fill="#271a48" stroke="#ff67c3" stroke-width="3" d="M276 152L302 34 329 152 302 115Z"/><path stroke="#ffcefc" stroke-width="4" d="M302 12V46M289 85H316M283 106H322"/><path fill="#101332" d="M0 145H400V180H0Z"/>'+
      rep(36,i=>`<path class="dw-spark" d="M${i*83%400} ${148+i%8*4}h${4+i%13}" stroke="${i%2?'#ec71cb':'#71bfea'}" style="animation-delay:-${i%5}s"/>`);
    case 'starfall':
      return '<rect width="400" height="180" fill="#210847" opacity=".48"/>'+rep(95,i=>`<circle class="dw-spark" cx="${i*131%400}" cy="${i*i%145}" r="${i%5*.25+.45}" fill="white" style="animation-delay:-${i*.2}s"/>`)+
      rep(4,i=>`<path class="dw-shoot" d="M${202+i*56} ${15+i*23}l65-30" stroke="#fff4fc" stroke-width="1.8" style="animation-delay:-${2*i}s"/>`)+ridge+ground;
    default:return '';
  }
}
