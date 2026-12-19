// Scenic themes use the same artwork and animation layers in the gallery and home.
const ThemeGallery=(()=>{
  const fresh=['shrine','reef','autumn','hawaii','rooftop','meadow','library','train'];
  const seasons={Spring:['sakura','shrine','meadow'],Summer:['hawaii','reef','coast'],Autumn:['autumn','library','rooftop','tokyo'],Winter:['train','cabin','aurora','starfall']};
  const keys=()=>[...fresh,...Object.keys(DWLook.themes).filter(k=>!fresh.includes(k))];
  const modern=k=>fresh.includes(k);
  function layers(k,flakes,lights){
    switch(k){
      case 'shrine':return '<i class="ga-lantern"></i>'+lights(14,72,24,true);
      case 'reef':return '<i class="ga-rays"></i>'+flakes('bubble',18);
      case 'autumn':return flakes('leaf',15)+lights(12,76,20,true);
      case 'hawaii':return '<i class="ga-surf"></i>'+lights(22,62,22,true);
      case 'rooftop':return '<i class="ga-neon"></i>'+lights(22,37,30);
      case 'meadow':return flakes('seed',14)+lights(10,63,30);
      case 'library':return '<i class="ga-magic"></i>'+lights(33,8,82);
      case 'train':return '<i class="ga-steam"></i>'+lights(26,1,24);
      default:return '';
    }
  }
  let dialog,filter='All',selected='',scroll=0,pending=false;
  const fav=k=>ME.prefs.favoriteThemes?.includes(k);
  const list=()=>filter==='Favorites'?keys().filter(fav):filter==='New'?fresh:seasons[filter]||keys();
  const path=k=>'/dayweave/scenes/'+k+'.webp';
  const packName=f=>'dw-art-pack-v1-'+f;
  const dot=k=>'<span class="ga-dots">'+DWLook.art(k).slice(1,3).map(c=>'<i style="background:'+c+'"></i>').join('')+'</span>';
  function heart(k){
    return `<button type="button" data-act="gaHeart" data-arg="${k}" class="ga-heart" aria-label="Favorite ${DWLook.art(k)[0]}" aria-pressed="${!!fav(k)}">${fav(k)?'♥':'♡'}</button>`;
  }
  const scene=k=>paintedScene(k,2,0,(n,f)=>Array.from({length:n},(_,i)=>f(i)).join(''),false);
  function close(){
    const d=dialog;dialog=null;
    if(d){d.close();d.remove()}
  }
  function open(){
    close();filter='All';selected='';scroll=0;
    dialog=document.createElement('dialog');dialog.id='themeStudio';dialog.setAttribute('aria-labelledby','gaTitle');
    document.body.append(dialog);
    dialog.addEventListener('cancel',e=>{e.preventDefault();back()});
    dialog.showModal();browse();
  }
  function back(){if(selected){selected='';browse()}else close()}
  const backBtn=label=>`<button class="ga-back" data-act="gaBack">‹ ${label}</button>`;
  function browse(){
    const ids=list(),pack=seasons[filter],featured=ids[0];
    dialog.innerHTML=`<div class="ga-main">${backBtn('Appearance')}
      <h2 id="gaTitle">Theme gallery</h2>
      <div class="ga-tabs">${['All','New','Favorites',...Object.keys(seasons)].map(f=>`<button class="chip ${f===filter?'on':''}" aria-pressed="${f===filter}" data-act="gaFilter" data-arg="${f}">${f}</button>`).join('')}</div>
      ${pack?`<div class="ga-pack glass"><div><b>${filter} collection</b><small>${pack.length} themes · Keep on this device</small></div><button class="chip" data-act="gaPack" disabled>Checking…</button></div>`:''}
      <div class="ga-grid">${ids.map((k,i)=>`<article class="${i===0?'ga-feature':''}">
        <button class="ga-tile" data-act="gaShow" data-arg="${k}">
          <span class="ga-picture">${i===0?scene(k):`<img alt="" loading="lazy" src="${path(k)}">`}</span>
          <span class="ga-label">${i===0?`<small>${filter==='All'||filter==='New'?'NEW ARRIVAL':filter.toUpperCase()}</small>`:''}
          <strong>${DWLook.art(k)[0]}</strong>${dot(k)}</span>
          ${k===ME.prefs.theme?'<em>Current</em>':''}
        </button>${heart(k)}</article>`).join('')}</div>
      ${featured?'':'<p class="dim">Tap the heart on a theme to save it here.</p>'}
      <p class="dim small">Tap a scene to preview it. Choose a season to download its collection for offline use.</p>
      <p class="ga-msg" role="status"></p></div>`;
    dialog.scrollTop=scroll;
    dialog.querySelector('[aria-pressed=true].chip')?.scrollIntoView({block:'nearest',inline:'nearest'});
    dialog.scrollTop=scroll;
    if(pack)checkPack();
  }
  async function checkPack(){
    const f=filter,btn=dialog.querySelector('[data-act=gaPack]');
    try{
      const cache=packName(f), files=await Promise.all(seasons[f].map(k=>caches.match(path(k),{cacheName:cache})));
      const ready=files.every(Boolean);
      btn.textContent=ready?'Remove pack':'Download';btn.dataset.remove=ready?'yes':'no';btn.disabled=false;
    }catch{btn.textContent='Storage unavailable'}
  }
  async function pack(btn){
    const f=filter,key=packName(f),remove=btn.dataset.remove==='yes';
    btn.disabled=true;btn.textContent=remove?'Removing…':'Saving…';
    try{
      if(remove){
        await caches.delete(key);
        // Drop the shell's incidental copies as well, keeping active artwork.
        for(const name of await caches.keys())if(/^dayweave-v[0-9]+$/.test(name)){
          const c=await caches.open(name);
          await Promise.all(seasons[f].filter(k=>k!==ME?.prefs.theme).map(k=>c.delete(path(k))));
        }
      }
      else{
        const cache=await caches.open(key);
        const files=await Promise.all(seasons[f].map(async k=>{
          const r=await fetch(path(k));
          if(!r.ok||!r.headers.get('content-type')?.startsWith('image/'))throw Error();
          return [path(k),r];
        }));
        await Promise.all(files.map(([path,response])=>cache.put(path,response)));
      }
      if(btn.isConnected){await checkPack();message(remove?'Offline pack removed.':'Saved for offline use.')}
    }catch{btn.textContent='Retry';btn.disabled=false;if(btn.isConnected)message('Check your connection and available storage.')}
  }
  function message(s){const el=dialog?.querySelector('.ga-msg');if(el)el.textContent=s}
  function show(k){
    if(!selected)scroll=dialog.scrollTop;
    selected=k;
    const [name,a,b]=DWLook.art(k);
    dialog.innerHTML=`<section class="ga-full" style="--ga-a:${a};--ga-b:${b}">
      <div class="ga-backdrop">${scene(k)}</div>
      <header>${backBtn('Gallery')}${heart(k)}</header>
      <footer><small>${Object.keys(seasons).find(f=>seasons[f].includes(k)).toUpperCase()} COLLECTION</small>
      <div class="ga-title"><h2 id="gaTitle">${name}</h2>${dot(k)}</div>
      <div class="ga-actions"><button data-act="gaCycle" data-arg="-1" aria-label="Previous theme">‹</button>
      <button data-act="gaTry">Preview home</button>
      <button data-act="gaCycle" data-arg="1" aria-label="Next theme">›</button></div>
      <button class="ga-use" data-act="gaUse">Use this theme</button><p class="ga-msg" role="status"></p></footer></section>`;
    dialog.scrollTop=0;
    dialog.querySelector('.ga-back').focus({preventScroll:true});
  }
  async function favorite(el){
    if(pending)return;
    const k=el.dataset.arg,owner=ME, set=new Set(owner.prefs.favoriteThemes||[]);
    if(set.has(k))set.delete(k);else set.add(k);
    pending=true;el.disabled=true;
    try{
      const r=await api('profile',{favoriteThemes:[...set]});
      if(ME!==owner)return;
      ME.prefs.favoriteThemes=r.prefs.favoriteThemes;saveSnap();
      if(!dialog)return;
      if(filter==='Favorites'&&!selected){scroll=dialog.scrollTop;browse()}
      else dialog.querySelectorAll('[data-act=gaHeart][data-arg="'+k+'"]').forEach(x=>x.outerHTML=heart(k));
    }catch(e){message(e.message)}
    finally{pending=false;el.disabled=false}
  }
  function choose(save){
    if(pending)return message('Finishing your favorite change…');
    if(!DWLook.draft||!selected)return;
    const id=selected;close();
    ACT.apTheme({dataset:{arg:id}});
    if(save)ACT.lookSave();else ACT.lookPreview();
  }
  function install(){
    Object.assign(ACT,{themeGallery:open,gaBack:back,gaShow:el=>show(el.dataset.arg),
      gaFilter:el=>{filter=el.dataset.arg;scroll=0;browse()},gaHeart:favorite,gaPack:pack,
      gaCycle:el=>{const ids=list().includes(selected)?list():keys();show(ids[(ids.indexOf(selected)+Number(el.dataset.arg)+ids.length)%ids.length])},
      gaTry:()=>choose(false),gaUse:()=>choose(true)});
    document.addEventListener('keydown',e=>{
      if(!dialog)return;
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();back()}
      else if(selected&&['ArrowLeft','ArrowRight'].includes(e.key))ACT.gaCycle({dataset:{arg:e.key==='ArrowRight'?1:-1}});
    },true);
  }
  return {install,close,modern,layers};
})();
