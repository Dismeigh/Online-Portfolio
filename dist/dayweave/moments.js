const Moments=(()=>{
  const levels=['','Exhausted','Low energy','Normal','Energetic','Ready for anything'];
  const level=id=>D.energy.filter(e=>e.owner===id&&e.date===todayIso()).sort((a,b)=>b.updated-a.updated)[0];
  function energy(){
    const mine=level(ME.id),both=people().map(p=>level(p.id)?.level).filter(Boolean);
    const n=Math.min(...both);
    const ideas=['','Keep it easy with leftovers and a favorite show.','Try soup and sandwiches, then a short walk.','Make quesadillas and play a game together.','Try a new recipe and an evening outing.','Pack a picnic and explore somewhere new.'];
    const idea=both.length?ideas[n]:'';
    return `<div class="energy"><div class="spread"><b>Daily energy</b>${mine?'<button class="tag" data-act="enClear">Clear</button>':''}</div>
      ${people().map(p=>`<div class="spread small"><span>${esc(p.name)}</span><span>${levels[level(p.id)?.level]||'Not set'}</span></div>`).join('')}
      <div class="energy-pick">${levels.slice(1).map((name,i)=>`<button class="chip ${mine?.level===i+1?'on':''}" data-act="enSet" aria-pressed="${mine?.level===i+1}" data-arg="${i+1}">${name}</button>`).join('')}</div>
      ${idea?`<p class="small"><b>${both.length===2?'For both of you':'Today’s idea'}</b> · ${idea}</p>`:''}
      <small class="dim">Shared for today. Suggestions leave your plans alone.</small></div>`;
  }
  function energyOpen(){live(()=>openSheet('<h2>How’s your energy?</h2>'+energy()))}
  const states={pending:'Waiting for a reply',accepted:'Accepted',declined:'Can’t today',later:'Snoozed',done:'Done',withdrawn:'Withdrawn'};
  const active=f=>['pending','accepted','later'].includes(f.state);
  function incoming(){
    const n=D.favor.filter(f=>f.to===ME.id&&(f.state==='pending'||f.state==='later'&&f.later<=Date.now())).length;
    return n?`<button class="glass little-row" data-act="favors">${ico('check')}<span>${n} household request${n===1?'':'s'} waiting for you</span>›</button>`:'';
  }
  function requests(focus){
    const list=D.favor.slice().sort((a,b)=>Number(b.id===focus)-Number(a.id===focus)||Number(active(b))-Number(active(a))||b.updated-a.updated);
    return `<h2>Household requests</h2>${PARTNER?`<button class="btn" data-act="favorNew">Ask ${esc(PARTNER.name)} for help</button>`:'<p>Your partner needs to join first.</p>'}
    <p class="small dim">Accepted requests appear on the calendar timeline. Reminders use your chore notification settings.</p>
    ${list.map(f=>{
      const mine=f.owner===ME.id;
      const action=(k,label)=>`<button class="chip" data-act="favorReply" data-arg="${esc(f.id)}|${k}">${label}</button>`;
      return `<section class="glass card request"><div class="spread small"><span>${mine?'To '+esc(nameOf(f.to)):'From '+esc(nameOf(f.owner))}</span><b>${states[f.state]}</b></div>
        <h3>${esc(f.title)}</h3><p class="small dim">${esc(longDate(f.date))}${f.time?' · '+tfmt(tmin(f.time))+' · '+f.duration+' min':' · Flexible'}${f.state==='later'&&!mine?' · Reminder '+esc(unlockText(f.later)):''}</p>
        <div class="energy-pick">${!active(f)?'':mine?action('withdrawn','Withdraw'):(f.state==='accepted'?'':action('accepted','Accept'))+action('declined','Can’t today')+action('done',f.state==='accepted'?'Mark done':'Already done')+(f.state==='accepted'?'':action('later','Remind me in 1 hour'))}</div></section>`;
    }).join('')||'<p>No requests yet.</p>'}`;
  }
  function favors(el){const id=el?.dataset?.arg;live(()=>openSheet(requests(id)))}
  function favorNew(){
    SHEET_LIVE=null;
    openSheet(`<h2>Ask ${esc(PARTNER.name)}</h2><form data-act="favorSend"><div class="field"><label for="favorText">What would help?</label><input id="favorText" required maxlength="160" placeholder="Pick up milk on your way home"></div>
      <div class="field"><label for="favorDate">Day</label><input type="date" id="favorDate" min="${todayIso()}" value="${todayIso()}" required></div>
      ${grid2('<div class="field"><label for="favorTime">Time (optional)</label><input type="time" id="favorTime"></div><div class="field"><label for="favorLen">Minutes</label><input type="number" min="1" max="720" id="favorLen" value="30" required></div>')}
      <p class="small dim">A time reserves a spot only after they accept.</p><button class="btn">Send request</button></form>`);
  }
  async function submitFavor(button,data){
    button.disabled=true;
    try{const item=await save('favor',data);if(item){refresh();if(button.isConnected&&$('#sheet').classList.contains('on'))favors({dataset:{arg:item.id}});if(item.pending)toast('Waiting to sync')}}
    finally{button.disabled=false}
  }

  const stickers={heart:'♥',star:'★',flower:'✿',sun:'☀',moon:'☾',none:''};
  function decoration(m){
    return `<div class="field"><label for="bookCaption">Scrapbook caption</label><input maxlength="160" id="bookCaption" value="${esc(m.caption||'')}"></div>
    <div class="field"><label for="bookSticker">Sticker</label><select id="bookSticker">${Object.entries(stickers).map(([k,v])=>`<option value="${k}" ${m.sticker===k?'selected':''}>${v} ${k}</option>`).join('')}</select></div>`;
  }
  let chapter='',page=0;
  const pages=()=>D.memory.filter(m=>m.date.startsWith(chapter)).sort((a,b)=>a.date.localeCompare(b.date));
  const month=k=>fmtDate(k+'-01',{year:'numeric',month:'long'});
  function sheet(m,print=false){
    const photos=(m.photos||[]).filter(havePhoto);
    return `<article class="paper"><div class="spread"><small>${esc(longDate(m.date))}, ${m.date.slice(0,4)}</small><span class="sticker">${stickers[m.sticker||'heart']||''}</span></div>
    ${photos.length?`<div class="polaroids">${photos.map(id=>`<figure><img src="${photoSrc(id,false)}" alt="${esc(m.title)}" ${print?'':'loading="lazy"'}></figure>`).join('')}</div>`:'<div class="paper-hearts">❦</div>'}
    <h3>${esc(m.title)}</h3>${m.location?`<small>${esc(m.location)}</small>`:''}
    <p class="ink">${esc(m.caption||'')}</p><p class="story-text">${esc(m.description||'')}</p>
    ${!print?voicePlayer(m.voice):''}</article>`;
  }
  function book(dir=0){
    const all=D.memory.slice().sort((a,b)=>b.date.localeCompare(a.date));
    if(!all.length)return '<h2>Our scrapbook</h2><p>Save your first memory to start your book.</p><button class="btn" data-act="memoryNew">Add memory</button>';
    if(!pages().length){chapter='';page=0}
    const years=[...new Set(all.map(m=>m.date.slice(0,4)))],list=pages();page=Math.max(0,Math.min(page,list.length-1));
    const m=list[page];
    return `<h2>Our scrapbook</h2><div class="field"><label for="chapterPick">Chapter</label><select id="chapterPick" data-act="bookChapter"><option value="">All memories</option>${years.map(y=>`<option value="${y}" ${chapter===y?'selected':''}>${y} · Full year</option>${[...new Set(all.filter(m=>m.date.startsWith(y)).map(m=>m.date.slice(0,7)))].map(k=>`<option value="${k}" ${k===chapter?'selected':''}>${month(k)}</option>`).join('')}`).join('')}</select></div>
    <div class="spread book-nav"><button class="chip" data-act="bookPage" data-arg="-1" ${!page?'disabled':''}>‹ Prev</button><b>${page+1} / ${list.length}</b><button class="chip" data-act="bookPage" data-arg="1" ${page===list.length-1?'disabled':''}>Next ›</button></div>
    <div class="${dir<0?'turn-back':'turn'}">${sheet(m)}</div>
    <div class="btns"><button class="btn ghost" data-act="memoryEdit" data-arg="${esc(m.id)}">Edit page</button><button class="btn" data-act="memoryNew">Add memory</button></div>
    <button class="btn ghost" style="margin-top:12px" data-act="bookPrint">Print / Save PDF · ${list.length} memories</button><p class="dim small">Prints the selected chapter. Voice notes play in DayWeaver only.</p>`;
  }
  async function printBook(el){
    if($('#bookPrint'))return;
    const owner=ME,root=document.createElement('div');
    root.id='bookPrint';root.innerHTML=pages().map(m=>sheet(m,true)).join('');document.body.append(root);
    el.disabled=true;el.textContent='Preparing pages…';
    const clean=()=>{root.remove();el.disabled=false;el.textContent='Print / Save PDF';window.removeEventListener('afterprint',clean)};
    try{
      await Promise.all([...root.querySelectorAll('img')].map(i=>i.decode()));
      if(owner!==ME||!el.isConnected||!$('#sheet').classList.contains('on'))return clean();
      window.addEventListener('afterprint',clean);window.print();
    }catch{clean();toast('Could not prepare print pages. Check your photos and connection.')}
  }

  const occasions={anniversary:'Anniversary',birthday:'Birthday',christmas:'Christmas',halloween:'Halloween',newyear:'New Year',valentine:'Valentine’s Day'};
  function occasion(){
    const d=todayIso(),md=d.slice(5);
    const dates=D.countdown.filter(c=>nextOcc(c)===d).map(c=>c.category).concat(eventsOn(d).filter(e=>!e.busy).map(e=>e.category));
    if(annivInfo()?.days===0||dates.includes('anniversary'))return 'anniversary';
    if(dates.includes('birthday'))return 'birthday';
    return {'12-24':'christmas','12-25':'christmas','10-31':'halloween','01-01':'newyear','12-31':'newyear','02-14':'valentine'}[md]||'';
  }
  function decor(k=occasion()){
    if(!k)return '';
    const symbols={anniversary:'🏮',birthday:'🎈',halloween:'🎃',valentine:'♥',christmas:'',newyear:'✦'};
    const n={anniversary:6,birthday:6,halloween:3,valentine:16,christmas:22,newyear:5}[k];
    const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
    return `<div class="festival ${k}" aria-hidden="true">${rep(n,i=>`<i style="--j:${i};--x:${k==='christmas'?(i+.5)*100/n:((i*37+14)%91)+3}%;--delay:-${(i*1.63+.4)%8}s;--shade:${['#ffadb5','#ffe7aa','#79e3ff','#e0b2ff'][i%4]}">${symbols[k]}${k==='newyear'?rep(12,j=>`<b style="--angle:${j*30}deg"></b>`):''}</i>`)}${k==='halloween'?'<span></span>':''}${k==='birthday'?rep(20,i=>`<u style="left:${i*5}%;animation-delay:-${i*.43}s"></u>`):''}</div>`;
  }
  let cinema=null,timer,swipe,chosen='auto',last='';
  const touch={
    coast:['Light the lighthouse','✦'],sakura:['Scatter petals','✿'],reef:['Release bubbles','○'],cabin:['Warm the fireplace','✧'],starfall:['Send shooting stars','✦'],library:['Cast a spell','✧'],
    aurora:['Light the sky','✧'],tokyo:['Ripple the neon','◇'],shrine:['Light the lanterns','✦'],autumn:['Scatter leaves','🍂'],hawaii:['Send sea spray','○'],rooftop:['Send a neon pulse','◇'],meadow:['Scatter seeds','✧'],train:['Send up steam','◌']
  };
  const theme=()=>document.documentElement.dataset.theme||'slate';
  const prompt=()=>touch[theme()]||['Scatter starlight','✧'];
  function effect(layer,x,y){
    if(!layer||!ME)return;
    const k=theme(),root=document.documentElement;
    if(Edition.touch(layer,k,x,y))return;
    layer.querySelector('.moment-fx')?.remove();
    const burst=document.createElement('span');burst.className='moment-fx fx-'+k;
    const dim=root.classList.contains('dw-still')||root.classList.contains('dw-no-drift');
    const single=['coast','cabin','shrine','aurora'].includes(k);
    if(single){x=k==='aurora'?50:k==='coast'?78.3:76;y=k==='coast'?18:k==='aurora'?19:61}
    burst.style.left=x+'%';burst.style.top=y+'%';
    const landscape=layer.querySelector('dw-landscape');
    if(landscape&&['coast','cabin','shrine'].includes(k)){
      landscape.illuminate?.();burst.classList.add('on-art');
    }
    const count=single||dim||root.classList.contains('dw-no-specks')?1:15;
    for(let i=0;i<count;i++){
      const p=document.createElement('i'),a=i*2.4;
      p.textContent=single?'':prompt()[1];
      const dx=k==='starfall'?-190-i*6:Math.cos(a)*(68+i*6);
      const dy=k==='starfall'?80+i*3:k==='reef'||k==='train'?-100-i*14:Math.sin(a)*(64+i*5);
      p.style.cssText=`--fx:${dx}px;--fy:${dy}px;--delay:${i*.025}s;--size:${14+(i*7)%17}px;--rot:${i*31}deg`;
      burst.append(p);
    }
    layer.appendChild(burst);
    setTimeout(()=>burst.remove(),dim?700:2700);
  }
  function next(){
    const now=restNow()%1440;
    for(let i=0;i<8;i++){
      const date=isoAdd(todayIso(),i);
      const r=Daily.entries(date).find(r=>!r.free&&!r.carry&&!r.allDay&&(i||r.a>=now));
      if(r)return `<small>UP NEXT · ${i===0?'TODAY':i===1?'TOMORROW':esc(shortDay(date)).toUpperCase()} · ${tfmt(r.a)}</small><b>${esc(r.title)}</b>`;
    }
    return '<small>UP NEXT</small><b>No timed plans this week</b>';
  }
  function update(force=false){
    if(!cinema||!ME)return;
    const iso=todayIso(),now=restNow()%1440;
    const template=document.createElement('template');template.innerHTML=dashboardSky();
    const sky=template.content.firstElementChild, id=sky.dataset.key+'-'+chosen;
    const target=cinema.querySelector('.screen-paint');
    if(force||last!==id){
      last=id;
      const art=sky.querySelector('.dw-art,svg');
      target.replaceChildren();if(art)target.append(art);
      const canopy=sky.querySelector('dw-canopy');if(canopy)target.append(canopy);
      target.insertAdjacentHTML('beforeend',decor(chosen==='auto'?occasion():chosen));
    }
    cinema.querySelector('.screen-clock').innerHTML=`<span>${esc(longDate(iso))}</span><strong>${tfmt(now).replace(/^(\d+) /,'$1:00 ').replace(' ','<small> ')}</small></strong><span>${esc(sky.querySelector('b')?.textContent||'')} · ${esc(sky.querySelector('.skychange')?.textContent||'')}</span>`;
    cinema.querySelector('.screen-next').innerHTML=next();
  }
  function exit(){
    clearInterval(timer);last='';swipe=null;
    if(cinema){cinema.close();cinema.remove();cinema=null}
    $('#bookPrint')?.remove();
  }
  function toggle(){
    if(!cinema)return;
    const hidden=cinema.classList.toggle('bare');
    cinema.querySelector('.screen-touch').setAttribute('aria-label',hidden?'Show controls':prompt()[0]);
    if(hidden)cinema.querySelector('.screen-touch').focus();
  }
  function launch(){
    exit();chosen='auto';
    cinema=document.createElement('dialog');cinema.id='dwCinema';cinema.setAttribute('aria-label','Cinematic mode');
    cinema.innerHTML=`<div class="screen-paint" aria-hidden="true"></div>
    <button class="screen-touch" aria-label="${prompt()[0]}" data-act="sceneTouch"></button>
    <header><button data-act="cinemaExit">‹ Back</button><button data-act="cinemaHide">Hide details</button></header>
    <div class="screen-clock"></div>
    <footer><div class="screen-next"></div><div class="screen-options">
      <select aria-label="Special occasion preview" data-act="celebrate"><option value="auto">Today’s scene</option><option value="">No decorations</option>${Object.entries(occasions).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select>
      <button data-act="sceneEffect">${prompt()[0]}</button></div></footer>`;
    document.body.appendChild(cinema);cinema.addEventListener('cancel',e=>{e.preventDefault();exit()});
    cinema.showModal();syncSky();update(true);timer=setInterval(()=>{if(!document.hidden)update()},10000);
    if(homeNear())loadWx().then(()=>update());
    if(['coast','cabin','shrine'].includes(theme()))ACT.sceneEffect();
  }
  function install(){
    Object.assign(ACT,{
      energyOpen,
      enSet:async el=>{
        const old=level(ME.id);const body={date:todayIso(),level:+el.dataset.arg};
        if(old)Object.assign(body,{id:old.id,version:old.version});
        if(await save('energy',body))refresh();
      },
      enClear:async()=>{const m=level(ME.id);if(m&&await remove('energy',m.id))refresh()},
      favors,favorNew,
      favorSend:(el,e)=>{e.preventDefault();return submitFavor(el.querySelector('button'),{to:PARTNER.id,state:'pending',title:$('#favorText').value,date:$('#favorDate').value,time:$('#favorTime').value,duration:+$('#favorLen').value})},
      favorReply:el=>{
        const [id,reply]=el.dataset.arg.split('|'),f=D.favor.find(x=>x.id===id);
        if(!f)return;
        if(reply==='accepted'&&f.time){
          const a=tmin(f.time);
          if(busyFor(f.date,ME.id).some(([x,y])=>x<a+f.duration&&y>a)&&!confirm('This overlaps your plans. Accept anyway?'))return;
        }
        return submitFavor(el,{...strip(f),reply,state:reply,later:reply==='later'?Date.now()+3600000:0});
      },
      scrapbook:()=>{chapter='';page=Math.max(0,D.memory.length-1);SHEET_LIVE=null;openSheet(book())},
      bookPage:el=>{page+=+el.dataset.arg;openSheet(book(+el.dataset.arg))},
      bookChapter:el=>{chapter=el.value;page=0;openSheet(book())},bookPrint:printBook,
      cinema:launch,cinemaHide:toggle,cinemaExit:exit,celebrate:el=>{chosen=el.value;update(true)},
      sceneEffect:()=>effect(cinema?.querySelector('.screen-paint'),50,50),
      sceneTouch:(el,e)=>{
        if(cinema?.classList.contains('bare'))return toggle();
        const rect=el.getBoundingClientRect();
        effect(cinema?.querySelector('.screen-paint'),e.detail?(e.clientX-rect.left)*100/rect.width:50,e.detail?(e.clientY-rect.top)*100/rect.height:50);
      }
    });
    document.addEventListener('pointerdown',e=>{
      if(e.target.closest('.screen-touch,.enter-cinema'))swipe=[e.clientX,e.clientY];
    });
    document.addEventListener('pointerup',e=>{
      if(!swipe)return;
      const [x,y]=swipe;swipe=null;
      if(Math.abs(e.clientX-x)<34||Math.abs(e.clientY-y)>Math.abs(e.clientX-x))return;
      const layer=cinema?.querySelector('.screen-paint')||e.target.closest('.dw-sky');
      if(layer){
        const block=ev=>{if(ev.target.closest('.screen-touch,.enter-cinema')){ev.preventDefault();ev.stopImmediatePropagation()}};
        document.addEventListener('click',block,{capture:true,once:true});
        setTimeout(()=>document.removeEventListener('click',block,true),300);
      }
      if(layer){const r=layer.getBoundingClientRect();effect(layer,(x-r.left)*100/r.width,(y-r.top)*100/r.height)}
    });
    document.addEventListener('pointercancel',()=>{swipe=null});
    document.addEventListener('keydown',e=>{if(cinema&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();exit()}},true);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cinema)update()});
  }
  return {install,energy,incoming,decoration,occasion,decor,exit};
})();

