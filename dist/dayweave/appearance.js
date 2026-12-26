// DayWeaver atmosphere. Only visual preferences are cached for the first paint.
const DWLook = (() => {
  const themes = {
    ...{"kyoto": ["Kyoto After Rain", "#ffae73", "#ffdbac", "#8a3518", "#8a3518", "\u706f"], "bungalow": ["Overwater Bungalow", "#6ce5db", "#ffe2ae", "#00615d", "#00615d", "\u2600"], "observatory": ["Celestial Observatory", "#bfafff", "#80dfff", "#523693", "#523693", "\u2727"], "cafe": ["Rainy Coffee Shop", "#f5be84", "#ffd7ac", "#723920", "#723920", "\u2615"], "lanterns": ["Floating Lantern Festival", "#ffb36c", "#ffa6cc", "#8e3443", "#8e3443", "\u2726"], "springs": ["Mountain Hot Springs", "#8ce2c7", "#f8d5ad", "#116256", "#116256", "\u2668"], "orbit": ["Space Station", "#81cbff", "#c1b9ff", "#144f99", "#144f99", "\u25c9"], "tide": ["Bioluminescent Beach", "#57f6ed", "#7cbfff", "#005c77", "#005c77", "\u224b"]},
    ...{"shrine": ["Rainy Japanese Shrine", "#ff9980", "#fffdce", "#963222", "#963222", "\u2727"], "reef": ["Underwater Sanctuary", "#65f4e2", "#8edcff", "#005e70", "#005e70", "\u2727"], "autumn": ["Autumn Forest", "#ffad5d", "#ffe597", "#903910", "#903910", "\u2727"], "hawaii": ["Hawaiian Paradise", "#ffae98", "#83ebe1", "#994334", "#994334", "\u2727"], "rooftop": ["Cyberpunk Rooftop", "#cf95ff", "#74f7ff", "#5d2899", "#5d2899", "\u2727"], "meadow": ["Cozy Countryside", "#d3eb96", "#ffe299", "#365b10", "#365b10", "\u2727"], "library": ["Enchanted Library", "#f4ce85", "#85f7e4", "#754020", "#754020", "\u2727"], "train": ["Midnight Train Ride", "#aacaff", "#ffc57e", "#204b91", "#204b91", "\u2727"]},
    coast:['Midnight Coast','#7adbec','#c6e2ff','#12648a','#17416b','≋'],
    sakura:['Sakura','#ffb9d3','#ffdfa3','#9a365b','#c05a74','✿'],
    aurora:['Northern Lights','#7eebc0','#82dafa','#056c59','#006074','✧'],
    cabin:['Cozy Cabin','#ffc184','#ffe8a6','#914215','#b35b32','✦'],
    tokyo:['Tokyo Nights','#ff8ad0','#69e7ff','#8d236c','#3466ad','✶'],
    starfall:['Starfall','#ceaeff','#a4c8ff','#613a9f','#474da9','✧']
  };
  const defaults={dynamic:true,animation:true,particles:true,wallpaper:48,transparency:20,glow:44,saver:false};
  const root=document.documentElement;
  let draft=null, preview=null, busy=false, current, lastKey='', sectionY=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const paused=()=>reduced.matches||current?.reduceMotion||current?.appearance.saver;
  const cacheKey='dw-visual-preferences-v1';
  const settings=p=>({theme:p.theme||'slate',mode:p.mode||'dark',reduceMotion:!!p.reduceMotion,appearance:{...defaults,...p.appearance}});
  const art=id=>Object.hasOwn(themes,id)?themes[id]:null;
  function remember(p){try{localStorage.setItem(cacheKey,JSON.stringify(settings(p)));}catch{}}
  function lightPhase(){
    try{
      const {iso,hour}=dayParts(), day=WXD?.days?.[iso];
      const minute=hour*60+new Date().getMinutes();
      const dawn=day?.sunrise?tmin(day.sunrise):390, dusk=day?.sunset?tmin(day.sunset):1080;
      const stops=[[0,3],[dawn-60,3],[dawn+20,0],[dawn+145,1],[dusk-125,1],[dusk-5,2],[dusk+85,3],[1440,3]];
      for(let i=1;i<stops.length;i++){
        const [to,b]=stops[i],[from,a]=stops[i-1];
        if(minute<to)return [a,b,Math.round(100*(minute-from)/(to-from))];
      }
    }catch{}
    return [1,1,0];
  }
  function tint(){
    if(!current)return;
    const colors=art(current.theme),light=root.dataset.mode==='light';
    const [a,b,pct]=lightPhase();
    const shades=colors?[colors[1],colors[2],colors[4],colors[3]]:['#ffb697','#8aceff','#da7f91','#393067'];
    const color=i=>i===3?(light?'#777392':'#111433'):i===2?(light?shades[2]:'#fc8771'):shades[i];
    root.style.setProperty('--dw-hour',`color-mix(in srgb,${color(a)},${color(b)} ${pct}%)`);
    root.style.setProperty('--dw-hour-strength',current.appearance.dynamic?(light?'10%':'14%'):'0%');
    const meta=document.querySelector('meta[name=theme-color]');
    if(meta)meta.content=getComputedStyle(root).getPropertyValue('--bg').trim();
  }
  function landscape(id){
    if(!art(id))return `<div class="dw-world world-${id}" aria-hidden="true"><div class="dw-wall quiet-wall"><svg viewBox="0 0 400 180" preserveAspectRatio="xMidYMax slice">${quietHorizon(id,(n,f)=>Array.from({length:n},(_,i)=>f(i)).join(''))}</svg><dw-canopy data-scene="${id}"></dw-canopy></div></div>`;

    return `<div class="dw-world world-${id}" aria-hidden="true">
      <div class="dw-wall"><img src="/dayweave/scenes/${id}.webp" alt="" decoding="async"><dw-landscape data-scene="${id}"></dw-landscape></div>
      <div class="dw-haze"></div></div>`;
  }
  function apply(p){
    current=settings(p);
    const {theme,appearance:o}=current, colors=art(theme);
    const light=root.dataset.mode==='light',quiet=paused();
    root.classList.toggle('dw-still',!!quiet);
    root.classList.toggle('dw-economy',o.saver);
    root.classList.toggle('dw-no-drift',!o.animation);
    root.classList.toggle('dw-no-specks',!o.particles||!!quiet);
    root.classList.toggle('dw-scenic',!!colors);
    root.style.setProperty('--dw-primary',colors?colors[light?3:1]:'var(--accent)');
    root.style.setProperty('--dw-secondary',colors?colors[light?4:2]:'var(--accent)');
    root.style.setProperty('--dw-flare',colors?colors[2]:'var(--accent)');
    root.style.setProperty('--dw-coverage',(o.saver?98:100-o.transparency)+'%');
    root.style.setProperty('--dw-power',(o.saver?0:o.glow*.48)+'%');
    tint();
    Living.theme(theme);
    root.style.setProperty('--wall-opacity',String(o.wallpaper*.006));
    const key=o.wallpaper>0&&(colors||['woven','slate','evening'].includes(theme))?theme:'plain';
    if(key!==lastKey){
      document.querySelectorAll('.dw-world.leaving').forEach(x=>x.remove());
      const old=document.querySelector('.dw-world');
      if(old){old.classList.add('leaving');if(quiet)old.remove();else setTimeout(()=>old.remove(),620);}
      if(key!=='plain')document.body.insertAdjacentHTML('afterbegin',landscape(theme));
      lastKey=key;
    }
  }
  function loading(){
    return `<div class="dw-loading" role="status"><div class="v5shell" aria-hidden="true"><i></i><i></i><i></i></div>${LOGO}<strong>DayWeaver</strong><span class="sr">Loading your planner</span></div>`;
  }
  function appear(){
    draft=settings(ME.prefs);
    return editor();
  }
  function editor(){
    const o=draft.appearance;
    const toggle=(key,name,value)=>`<label class="dw-opt"><span>${name}</span><input type="checkbox" data-option="${key}" ${value?'checked':''}></label>`;
    const slider=(key,name,max)=>`<label class="dw-slider">${name}<output>${o[key]}%</output><input type="range" data-option="${key}" min="0" max="${max}" value="${o[key]}"></label>`;
    return `<div id="dwAppearance"><h2>Appearance</h2>
      <p class="dim small">These settings apply only to your account. Work and sleep colors stay the same.</p>
      <button class="gallery-open" data-act="themeGallery"><span>${ico('images')} Theme gallery</span><small>Collections, favorites & offline packs  ›</small></button>
      ${themePicker(draft.theme,draft.mode,'apTheme','apMode')}
      <div class="dw-settings glass">
        ${Living.soundControls()}
        ${toggle('dynamic','Time-of-day colors',o.dynamic)}
        ${toggle('animation','Animated backgrounds',o.animation)}
        ${toggle('particles','Environmental particles',o.particles)}
        ${slider('wallpaper','Wallpaper visibility',100)}
        ${slider('transparency','Card transparency',40)}
        ${slider('glow','Accent glow',100)}
        ${toggle('saver','Battery saver',o.saver)}
        ${toggle('reduceMotion','Reduce motion',draft.reduceMotion)}
        <p class="dim tiny">Battery saver pauses motion and turns off blur and glow. Reduce motion also follows your device settings.</p>
      </div>
      <div class="btns dw-apply"><button class="btn ghost" data-act="lookPreview">Preview home</button><button class="btn" data-act="lookSave">Save</button></div>
      </div>`;
  }
  function repaint(){
    const previous=VIEW==='home'&&current?.theme!==draft.theme&&$('#root .dw-sky .dw-art');
    applyLook(draft);
    if(VIEW==='home')updateSky();
    const next=previous&&$('#root .dw-sky .dw-art');
    if(next&&next!==previous&&!paused()){
      previous.classList.add('dw-away');next.after(previous);
      setTimeout(()=>previous.remove(),450);
    }
    for(const el of document.querySelectorAll('#dwAppearance [data-act="apTheme"],#dwAppearance [data-act="apMode"]')){
      const checked=el.dataset.arg===(el.dataset.act==='apTheme'?draft.theme:draft.mode);
      el.classList.toggle('on',checked);
      el.setAttribute('aria-checked',String(checked));
    }
    const panel=$('#dwAppearance');
    if(panel){
      for(const k of ['animation','particles','glow','transparency']){
        panel.querySelector('[data-option="'+k+'"]').disabled=draft.appearance.saver||(['animation','particles'].includes(k)&&(draft.reduceMotion||reduced.matches));
      }
    }
  }
  function restore(){
    if(!preview)return;
    $('#lookBar')?.remove();$('#root').inert=false;$('#dock').inert=false;
    const {view,y}=preview; preview=null;
    if(ME&&!document.body.classList.contains('gated')){show(view);window.scrollTo(0,y);}
  }
  function cancel(){
    if(!draft)return;
    draft=null;restore();applyLook();if(ME&&VIEW==='home')updateSky();
  }
  function saved(){
    if(draft&&!preview&&!$('#dwAppearance'))cancel();
    if(draft&&$('#dwAppearance'))repaint();
  }
  function install(){
    ACT.apTheme=el=>{draft.theme=el.dataset.arg;repaint();};
    ACT.apMode=el=>{draft.mode=el.dataset.arg;repaint();};
    document.addEventListener('input',e=>{
      const k=e.target.dataset.option;
      if(!k||!draft||!e.target.closest('#dwAppearance'))return;
      if(k==='reduceMotion')draft.reduceMotion=e.target.checked;
      else if(e.target.type==='range'){
        draft.appearance[k]=+e.target.value;
        e.target.previousElementSibling.textContent=e.target.value+'%';
      }else draft.appearance[k]=e.target.checked;
      repaint();
    });
    ACT.lookPreview=()=>{
      if(busy)return;
      sectionY=$('#sheet').scrollTop;
      preview={view:VIEW,y:lockY||0};
      closeSheet();
      show('home');window.scrollTo(0,0);
      $('#root').inert=true;$('#dock').inert=true;
      document.body.insertAdjacentHTML('beforeend',`<div id="lookBar" class="glass">
        <button class="chip" data-act="lookBack">‹ Back</button>
        <button class="chip" data-act="lookNext" aria-label="Preview next theme">${art(draft.theme)?.[0]||'Next theme'} ›</button>
        <button class="chip on" data-act="lookSave">Save</button></div>`);
      $('#lookBar button').focus({preventScroll:true});
    };
    ACT.lookNext=el=>{
      const keys=Object.keys(themes);
      draft.theme=keys[(keys.indexOf(draft.theme)+1)%keys.length];
      el.textContent=themes[draft.theme][0]+' ›'; repaint();
    };
    ACT.lookBack=()=>{restore();openSheet(editor());$('#sheet').scrollTop=sectionY;};
    ACT.lookSave=async()=>{
      if(!draft||busy)return;
      const owner=ME;
      busy=true;
      const buttons=[...document.querySelectorAll('#dwAppearance button,#dwAppearance input,#lookBar button')];
      buttons.forEach(el=>el.disabled=true);
      try{
        const r=await api('profile',draft);
        if(owner!==ME)return;
        ME.prefs=r.prefs;draft=null;restore();closeSheet();applyLook();remember(ME.prefs);
        saveSnap();show(VIEW);toast('Appearance saved');
      }catch(x){toast(x.message);}finally{busy=false;buttons.forEach(el=>el.disabled=false);}
    };
    document.addEventListener('keydown',e=>{if(preview&&e.key==='Escape'){e.stopImmediatePropagation();ACT.lookBack();}},true);
    reduced.addEventListener?.('change',()=>{if(current)apply(current);});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)tint();});
    setInterval(()=>{if(!document.hidden&&current?.appearance.dynamic)tint();},60000);
    try{
      const cache=JSON.parse(localStorage.getItem(cacheKey));
      if(cache&&art(cache.theme)&&['light','dark','auto'].includes(cache.mode))applyLook(cache);
    }catch{}
    $('#root').innerHTML=loading();
  }
  function finish(){
    if(paused()||!current?.appearance.particles||document.hidden)return;
    const c=art(current.theme);
    document.querySelector('.dw-burst')?.remove();
    const box=document.createElement('div');box.className='dw-burst';box.setAttribute('aria-hidden','true');
    for(let i=0;i<12;i++){
      const piece=document.createElement('i'),angle=i*Math.PI/6;
      piece.textContent=c?.[5]||'✦';
      piece.style.cssText=`--bx:${Math.round(Math.cos(angle)*(70+i%3*21))}px;--by:${Math.round(Math.sin(angle)*76-24)}px;animation-delay:${i%3*.045}s`;
      box.append(piece);
    }
    document.body.append(box);setTimeout(()=>box.remove(),1150);
  }
  return {themes,art,install,apply,remember,loading,appear,finish,saved,cancel,
    get editing(){return !!draft;},get previewing(){return !!preview;},get draft(){return draft;}};
})();
