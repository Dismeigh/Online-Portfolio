'use strict';
// Household and guest phones render the same private ballot. No optimistic votes.
globalThis.DWBallot=(()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const opts={love:'Love it',yes:'Yes',maybe:'Maybe',no:'Pass'};
 const small=text=>`<p class="small dim" style="margin:7px 0">${esc(text)}</p>`;
 const btn=(a,t,v='')=>`<button type="button" class="chip" data-ballot="${a}" data-choice="${esc(v)}">${esc(t)}</button>`;
 const row=html=>`<div style="display:flex;gap:7px;flex-wrap:wrap;margin:10px 0">${html}</div>`;
 const links=p=>{
   const link=(url,text)=>/^https?:\/\//i.test(url||'')?`<a class="chip" style="text-decoration:none" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${text}</a>`:'';
   const name=encodeURIComponent(p.name+' '+(p.addr||[p.lat,p.lon].join(',')));
   // Activities ("What should we do?") have no menu, and an idea for staying in has no directions either.
   return row((p.dist==null&&p.activity?'':link('https://www.google.com/maps/dir/?api=1&destination='+name,'Directions'))+(p.activity?'':link(p.menu||'https://www.google.com/search?q='+name+'+menu','Menu'+(p.menu?'':' search')))+link(p.web,'Website')+(/^\+?[0-9 ()-]{7,25}$/.test(p.phone||'')?`<a class="chip" href="tel:${p.phone.replace(/[^+0-9]/g,'')}">Call</a>`:''));
 };
 function photos(p){
   const images=[...new Set([p.img,...(p.photos||[])].filter(url=>/^https:\/\//i.test(url)))];
   if(p.album?.startsWith('/api/dw/photo?id='))images.unshift(p.album);
   return images;
 }
 function info(p,why=''){
   const cost=p.activity&&p.cost?(p.cost==='free'?'Free':'Paid')+(p.sure?'':'?'):'';
   const meta=[p.label||p.cuisine||({sit:'Sit-down',fast:'Fast food',sweet:'Coffee & dessert',bar:'Bar'}[p.kind]),cost,p.price,p.dist!=null?p.dist+' mi':'',p.estimated?'~'+p.estimated+' min drive':''].filter(Boolean);
   return `<div class="v5place" style="overflow-wrap:anywhere"><b style="font-size:20px">${esc(p.name)}</b>
    ${small(meta.join(' · '))}${why?`<b class="small" style="color:var(--accent)">${esc(why)}</b>`:''}
    ${p.activity?'':`<div class="v5hours" data-tone="${p.open===true?'ok':p.open===false?'bad':'warn'}">${p.open===true?'Open at search time':p.open===false?'Closed at search time':'Hours unknown'}</div><details><summary>Details & directions</summary>`}${p.addr?small(p.addr):''}${p.facts?.length?small(p.facts.join(' · ')):''}
    ${p.activity?(p.about?small(p.about):''):(p.hours?small(p.hours):'')}
    ${links(p)}${p.activity?'':'</details>'}</div>`;
 }
 function tieWheel(names){
   const colors=['#df8c62','#3b928b','#7162b9'];
   const segments=names.map((n,i)=>colors[i]+' '+(360*i/names.length)+'deg '+(360*(i+1)/names.length)+'deg').join(',');
   return `<div style="position:relative;margin:22px auto;width:150px;height:150px"><div aria-hidden="true" data-wheel style="height:100%;border:4px solid var(--line);border-radius:50%;background:conic-gradient(${segments})">${names.map((n,i)=>`<b style="position:absolute;left:50%;top:50%;color:white;transform:translate(-50%,-50%) rotate(${360*(i+.5)/names.length}deg) translateY(-45px) rotate(-${360*(i+.5)/names.length}deg)">${i+1}</b>`).join('')}</div><span style="position:absolute;top:-14px;left:calc(50% - 8px)">▼</span></div>${names.map((n,i)=>small((i+1)+'. '+n)).join('')}`;
 }
 function render(a,deck,mine,reason=()=>'',progress=''){
   const find=id=>deck.find(p=>p.id===id);
   const left=deck.filter(p=>!mine[p.id]),p=left[0],last=Object.keys(mine).at(-1);
   const closed=a.expired||a.deadline>0&&Date.now()>=a.deadline;
   const title=a.ties.length?'A tie':a.finals.length?'Final vote':a.mode==='quick'?'Quick Match':'Best Match';
   const total=a.people*a.total;
   let html=`<div class="spread"><h2 style="margin:0">${title}</h2><span class="tag">${a.finals.length?a.finalCount+' / '+a.people+' voted':(deck.length-left.length)+' / '+deck.length}</span></div>
    <progress style="width:100%;accent-color:var(--accent);height:7px" aria-label="Round progress" max="${a.finals.length?a.people:total}" value="${a.finals.length?a.finalCount:a.progress}"></progress>
    ${small([a.rule==='ranked'?'Ranked final':a.rule==='majority'?'Majority':'Everyone',a.anonymous?'Anonymous':'Private votes',a.finished+' of '+a.people+' finished swiping',progress].filter(Boolean).join(' · '))}`;
   if(a.loading)html+=small(deck.length+' ready · Finding more places while you vote…');
   if(a.incomplete)html+=small('Some places couldn’t load. You can finish with these choices.');
   const wrap=body=>`<section data-ballot-root>${html}${body}<div role="status" class="small" data-status></div></section>`;
   if(a.ties.length)return wrap(tieWheel(a.ties.map(id=>find(id)?.name))+(a.host?small('Weaver picks the tied place with the highest first-round score. The wheel picks at random.')+row(btn('resolve','Let Weaver pick','weaver')+btn('resolve','Spin the wheel','spin')):small('Waiting for the host to break the tie.')));
   if(a.deadline)html+=small('Deadline · '+new Date(a.deadline).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}));
   if(closed)return wrap(small('Voting paused at the deadline.')+(a.host?row(btn('close','Count submitted votes')+btn('extend','Add 15 min')):small('Waiting for the host.')));
   if(a.finals.length){
     const ranked=a.rule==='ranked';
     return wrap(small(a.voted?'Your vote is saved. You can change it until everyone finishes.':ranked?'Tap each finalist in order, favorite first.':'Choose your favorite, then submit your private vote.')+
       a.finals.map(id=>find(id)).filter(Boolean).map(x=>`<div class="glass card" style="padding:14px;margin:10px 0">${info(x,reason(x))}${btn('choose',ranked?'Rank this':'Choose',x.id)}</div>`).join('')+
       `<button type="button" class="btn" data-ballot="final" disabled>${a.voted?'Change vote':'Submit final vote'}</button>`);
   }
   const revisit=Object.keys(mine).filter(id=>mine[id]==='maybe'&&find(id));
   // Expand search lives in the round's "More options" (moments-tools.js); the click handler on the sheet still catches it.
   const controls=row(last?btn('undo','Undo last vote',last):'')
     +(revisit.length?`<details><summary>Reconsider maybes (${revisit.length})</summary>${row(revisit.map(id=>btn('undo',find(id).name,id)).join(''))}</details>`:'');
   if(!p&&a.loading)return wrap(small('More places are loading…')+controls);
   if(!p)return wrap(small(a.complete?'No match yet. Reconsider a maybe, undo a vote or widen the search.':'You’re caught up. Your votes are saved.')+controls);
   const images=photos(p);
   const image=images[0]||p.logo;
   return wrap(`<div class="glass card" data-swipe style="padding:0;overflow:hidden;touch-action:pan-y;user-select:none">
   <div style="position:relative;background:linear-gradient(120deg,var(--surface2),color-mix(in srgb,var(--accent) 30%,var(--surface2)));height:${images.length?182:116}px;display:grid;place-items:center">
   ${!p.activity&&globalThis.V5?V5.dish(p):p.icon?`<span style="font-size:58px" aria-hidden="true">${esc(p.icon)}</span>`:`<svg width="84" height="84" viewBox="0 0 80 80" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="40" cy="40" r="23"/><circle cx="40" cy="40" r="17" opacity=".6"/><path d="M7 16v12q4 9 8 0V16M11 16v47M70 63V16q-7 8-5 24h5M32 43q8 9 16 0M36 33h.1m8 0h.1"/></svg>`}
   ${image?`<img alt="${esc(p.name)}" decoding="async" data-food-img src="${esc(image)}" referrerpolicy="no-referrer" style="position:absolute;inset:0;width:100%;height:100%;object-fit:${images.length?'cover':'contain'};background:var(--surface2)">`:''}${images.length>1?'<button type="button" class="chip" data-photo-next style="position:absolute;bottom:10px;right:10px;background:#132033df;color:white">Photo 1 / '+images.length+'</button>':''}</div>
   <div style="padding:13px">${info(p,reason(p))}</div></div>
   <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px">${Object.entries({no:'×',maybe:'?',yes:'✓',love:'♥'}).map(([k,icon])=>`<button type="button" data-ballot="vote" data-choice="${k}" class="btn ghost" style="padding:9px 1px;display:block;min-width:0;font-size:13px"><span aria-hidden="true" style="display:block;font-size:21px;color:${k==='love'?'#fa92b6':'var(--accent)'}">${globalThis.V5?V5.vote(k):icon}</span>${opts[k]}</button>`).join('')}</div>`+
   small('Swipe left to pass or right for yes.'+(p.dist!=null?' Drive times are rough estimates, without traffic.':''))+controls);
 }
 function bind(root,a,deck,mine,save,expand){
   const box=root.querySelector('[data-ballot-root]');if(!box)return;
   const current=deck.find(p=>!mine[p.id]),order=[];
   const msg=box.querySelector('[data-status]');
   let busy=false;
   const send=async payload=>{
     if(busy)return;busy=true;
     msg.textContent='Saving…';
     try{
       for(let i=0;i<2;i++){
         try{await save({...payload,revision:a.revision});break}
         catch(e){if(i||e.status&&e.status<500)throw e;msg.textContent='Reconnecting…';await new Promise(r=>setTimeout(r,700))}
       }
       msg.textContent='';
     }catch(e){box.querySelector('[data-wheel]')?.getAnimations?.().forEach(x=>x.cancel());msg.textContent=e.message||'Check your connection and try again.'}
     finally{busy=false}
   };
   const photo=box.querySelector('[data-food-img]');
   if(photo&&current){
     const urls=photos(current);
     const next=box.querySelector('[data-photo-next]');
     let i=0;
     const advance=failed=>{
       if(failed)urls.splice(i,1);else i++;
       if(!urls.length){photo.remove();next?.remove();return}
       i%=urls.length;photo.src=urls[i];
       if(next){next.hidden=urls.length<2;next.textContent='Photo '+(i+1)+' / '+urls.length}
     };
     next?.addEventListener('click',()=>advance(false));
     photo.addEventListener('error',()=>advance(true));
     if(photo.complete&&!photo.naturalWidth)advance(true);
   }
   box.addEventListener('click',e=>{
     const b=e.target.closest('[data-ballot]');if(!b||busy)return;
     const action=b.dataset.ballot,value=b.dataset.choice;
     if(action==='expand')return expand?.();
     if(action==='choose'){
       if(a.rule!=='ranked')order.length=0;
       if(order.includes(value))order.splice(order.indexOf(value),1);else order.push(value);
       for(const x of box.querySelectorAll('[data-ballot=choose]')){
         const n=order.indexOf(x.dataset.choice);x.setAttribute('aria-pressed',String(n>=0));x.classList.toggle('on',n>=0);x.textContent=n<0?'Choose':a.rule==='ranked'?'Rank '+(n+1):'Selected';
       }
       box.querySelector('[data-ballot=final]').disabled=order.length!==(a.rule==='ranked'?a.finals.length:1);
       return;
     }
     if(action==='resolve'&&value==='spin'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
       box.querySelector('[data-wheel]')?.animate?.([{transform:'rotate(0)'},{transform:'rotate(360deg)'}],{duration:600,iterations:Infinity});
     }
     send({action,value,order:[...order],place:action==='undo'?value:current?.id});
   });
   const c=box.querySelector('[data-swipe]');if(!c)return;
   let start=null;
   c.onpointerdown=e=>{if(busy||e.target.closest('a,button,summary,details'))return;start=e.clientX;c.setPointerCapture(e.pointerId)};
   c.onpointermove=e=>{if(start!==null)c.style.transform='translateX('+Math.min(90,Math.max(-90,e.clientX-start))+'px)'};
   c.onpointercancel=()=>{start=null;c.style.transform=''};
   c.onpointerup=e=>{if(start===null)return;const dx=e.clientX-start;c.onpointercancel();if(Math.abs(dx)>75)send({action:'vote',place:current.id,value:dx>0?'yes':'no'})};
 }
 return {render,bind,info};
})();

