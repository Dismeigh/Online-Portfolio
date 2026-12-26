'use strict';
window.V5=(()=>{
 const chip=Refine.chip, fields={personality:'Personality',quirks:'Quirks',toys:'Favorite toys',sleep:'Sleeping spots',likes:'Food preferences',dislikes:'Dislikes'};
 const traits=p=>`<details class="glass card"><summary>Personality & favorites</summary>${Object.entries(fields).map(([k,v])=>`<label class="field">${v}<input id="trait-${k}" maxlength="150" value="${esc(p.traits?.[k]||'')}"></label>`).join('')}</details>`;
 const petValues=()=>Object.fromEntries(Object.keys(fields).map(k=>[k,$('#trait-'+k).value]));
 function pet(p){
   const bio=Object.entries(fields).filter(([k])=>p.traits?.[k]).map(([k,v])=>`<div class="small"><b>${v}</b> · ${esc(p.traits[k])}</div>`).join('');
   return `<section class="glass card v5bio">${bio||chip('petEdit','Add personality & favorites',p.id)}<div class="chips">${chip('petHistory','Care timeline',p.id)}</div></section>`
 }
 const modules={petHistory:'records',passport5:'records',jointCook:'joint'};
 for(const [a,m] of Object.entries(modules))ACT[a]=async el=>{
   const owner=ME,arg=el.dataset.arg;
   try{const mod=await import('/dayweave/'+m+'.js?v=1');if(owner===ME)mod[a](arg)}
   catch{toast('Couldn’t open this view. Reconnect and try again.')}
 };
 function background(fn){
   const who=ME,run=()=>{if(who===ME&&who)Promise.resolve().then(fn).catch(()=>{})};
   if(window.scheduler?.postTask)scheduler.postTask(run,{priority:'background'});
   else if(window.requestIdleCallback)requestIdleCallback(run,{timeout:800});else setTimeout(run,50)
 }
 const portrait=()=>({art:$('#bannerArt').value,color:$('#bannerInk').value,symbol:$('#bannerIcon').value});
 const ink=p=>/^#[a-f0-9]{6}$/i.test(p?.color)?p.color:'#72ccb8';
 const badge=p=>p?.symbol?`<span class="v5badge" style="color:${ink(p)}">${ico(p.symbol)}</span>`:'';
 function banner(p){
   return `<div id="banner5" class="v5banner ${esc(p.art||'ridge')}" style="--ink:${ink(p)}">${ico(p.symbol||'heart')}<b>${esc(ME.name)}</b></div>`
 }
 function profile(){
   const p=ME.prefs.portrait||{};
   const choices=(key,items)=>items.map(i=>`<option value="${i}" ${p[key]===i?'selected':''}>${i[0].toUpperCase()+i.slice(1)}</option>`).join('');
   return banner(p)+`<div class="v5fields"><label>Backdrop<select id="bannerArt">${choices('art',['ridge','sea','stars'])}</select></label><label>Emblem<select id="bannerIcon">${choices('symbol',['heart','moon','paw','sparkles'])}</select></label><label>Tint<input type="color" id="bannerInk" value="${ink(p)}"></label></div>`
 }
 document.addEventListener('input',e=>{if(e.target.matches('#bannerArt,#bannerIcon,#bannerInk'))$('#banner5').outerHTML=banner(portrait())});
 function state(){
   if(!navigator.onLine||OFFLINE)return ['Offline','warn'];
   if(ISSUES.length)return ['Needs attention','warn'];
   if(OUT.length||SYNCING)return ['Syncing','wait'];
   if(!LiveChanges.last||syncStale())return ['Checking for changes','wait'];
   return ['Synced','ok']
 }
 function connection(){
   const el=$('#v5sync');if(!el||!ME)return;
   const [label,tone]=state();el.dataset.tone=tone;el.textContent=label
 }
 function syncBadge(){const [label,tone]=state();return `<button type="button" id="v5sync" data-act="openSync" data-tone="${tone}">${label}</button>`}
 setInterval(connection,30000);
 function clip(){
   return `<div class="chips">${chip('paste5','Paste from phone')}${chip('importShots','Work schedule')}${chip('clipRecipe','Recipe link')}</div><p id="clipType" class="small" role="status"></p><div id="localClip" class="chips"></div>`
 }
 const lines=t=>[...new Set(t.split(/\r?\n/).map(x=>x.replace(/^\s*(?:[-•*]|\[[ x]\])\s*/,'').trim()).filter(Boolean))];
 ACT.clipLocal=el=>{
   const t=$('#shT').value.trim(),kind=el.dataset.arg;
   if(!t||SHARE_IMG)return;
   const url=t.match(/https:\/\/\S+/i)?.[0]||'',name=t.replace(url,'').trim().split('\n')[0];
   if(kind==='place'){
     const title=name||window.prompt('Restaurant name');
     if(!title)return;
     SHARE={list:[{type:'restaurant',kind:'dateidea',item:{title,website:url,description:t.slice(0,600),category:'restaurant'}}],inbound:''};
   }else SHARE={list:[kind==='list'?{type:'groceries',kind:'gitem',item:{names:lines(t)}}:{type:'note',kind:'note',item:{title:'Private note',body:t,visibility:'private'}}],inbound:''};
   openSheet(shareReview())
 };
 ACT.clipRecipe=()=>{const url=$('#shT').value.match(/https?:\/\/\S+/i)?.[0];ACT.recipeSnap();if(url)$('#snU').value=url};
 ACT.paste5=async()=>{
   const el=$('#shT');
   try{
     if(navigator.clipboard?.read){
       const items=await navigator.clipboard.read().catch(()=>[]);
       for(const item of items){
         const type=item.types.find(t=>t.startsWith('image/'));
         if(type){const file=await item.getType(type);if(el.isConnected)ACT.shareShot({files:[file]});return}
       }
     }
     const t=await navigator.clipboard.readText();if(el.isConnected){el.value=t.slice(0,6000);el.dispatchEvent(new Event('input',{bubbles:true}))}
   }catch{el.focus();toast('Use Paste in the text field or attach a screenshot.')}
 };
 document.addEventListener('paste',e=>{
   if(e.target.id!=='shT')return;
   const f=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'));
   if(f){e.preventDefault();ACT.shareShot({files:[f]})}
 });
 document.addEventListener('input',e=>{
   if(e.target.id!=='shT')return;
   const t=e.target.value.trim(),kind=/recipe|ingredient|tablespoon/i.test(t)?'Recipe':/restaurant|maps\.|dinner|cafe/i.test(t)?'Place or restaurant':/shift|work schedule/i.test(t)?'Work schedule':/appointment|reservation|concert|\d+:\d\d/i.test(t)?'Calendar event':/\d+ .+ (street|avenue|blvd|rd|drive)\b/i.test(t)?'Address':t.includes('\n')?'Shopping list':'Note or link';
   const names=lines(t);
   const canList=names.length>1&&names.length<=60&&names.every(x=>x.length<=60);
   $('#localClip').innerHTML=t&&!SHARE_IMG?
    (canList?chip('clipLocal','Review groceries','list'):'')+
    (t.length<=5000?chip('clipLocal','Review private note','note'):'')+
    (/^https?:/i.test(t)||kind==='Place or restaurant'?chip('clipLocal','Review restaurant','place'):''):'';
   $('#clipType').textContent=t?kind+' · Read it to review suggestions before saving.':''
 });
 return {pet,traits,petValues,profile,portrait,badge,connection,syncBadge,background,clip}
})();

Object.assign(V5,{
 dish(p){
  const food=(p.cuisine||p.kind||'').toLowerCase();
  const path=/pizza|italian/.test(food)?'M17 23Q40 4 63 23L40 66ZM21 30Q40 14 59 30M34 34h1m11 7h1m-8 8h1':/coffee|cafe|sweet|bakery/.test(food)?'M17 33H57V43Q56 61 36 61T17 43ZM57 36Q75 36 61 50H56M12 65H66M27 26Q20 19 27 12M42 26Q35 19 42 12':/burger|fast|american/.test(food)?'M13 35Q13 13 39 13T66 35ZM14 41L30 43L39 49L48 43H66M14 51H66Q65 64 56 64H24Q15 64 14 51ZM32 25h1m12-3h1':/bar|pub/.test(food)?'M15 18H65L40 45ZM40 45V65M26 65H54M26 29H53M45 30L60 8':/sushi|asian|chinese|japanese|thai|ramen/.test(food)?'M12 37H68Q65 61 40 61T12 37ZM30 64H50M38 37L64 10M46 37L71 14M17 36Q17 20 31 20T46 36M23 33Q27 20 38 32':'M12 53H68M19 59H61M18 47Q18 22 40 22T62 47ZM40 21V14M36 14H44M25 39Q27 32 34 30';
  return `<svg aria-hidden="true" width="130" height="100" viewBox="-12 0 104 80" fill="none" stroke="var(--accent)" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.6"><circle cx="40" cy="40" r="37" stroke="none" fill="var(--accent)" opacity=".1"/><path d="${path}"/><path d="M2 19h8m-4-4v8M71 58h6m-3-3v6" opacity=".7"/></svg>`
 },
 vote(k){return k==='love'||k==='yes'?ico(k==='love'?'heart':'check'):`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="${k==='no'?'M5 5l14 14M5 19L19 5':'M7 8a5 5 0 1 1 8 4q-3 2-3 4m0 4h.01'}"/></svg>`}
});
function fitSheet(){
 const v=window.visualViewport,s=$('#sheet');
 if(!v||!s)return;
 const keyboard=v.scale===1&&innerHeight-v.height>110;
 s.style.setProperty('--usable',Math.max(180,v.height-12)+'px');
 s.style.setProperty('--lift',keyboard?Math.max(0,innerHeight-v.height-v.offsetTop)+'px':'0px');
 if(keyboard&&s.contains(document.activeElement))document.activeElement.scrollIntoView({block:'nearest'})
}
window.visualViewport?.addEventListener('resize',fitSheet);

V5.decode=async response=>{
 const text=await response.text();
 if(text.length<90000||!window.Worker)return JSON.parse(text);
 let worker;
 try{
   worker=new Worker('/dayweave/decode.js?v=1');
   return await new Promise((resolve,reject)=>{
     const timeout=setTimeout(reject,3500);
     worker.onmessage=e=>{clearTimeout(timeout);if(e.data.ok)resolve(e.data.value);else reject()};
     worker.onerror=()=>{clearTimeout(timeout);reject()};
     worker.postMessage(text)
   })
 }catch{return JSON.parse(text)}finally{worker?.terminate()}
};
Object.assign(P,{
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v1a7 7 0 0014 0v-1M12 18v4M8 22h8"/>',
 dice:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8h.1M12 12h.1M16 16h.1M8 16h.1M16 8h.1"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 camera:'<path d="M3 6h5l2-3h4l2 3h5v14H3z"/><circle cx="12" cy="13" r="4"/>',
 takeout:'<path d="M5 8h14l-2 13H7zM3 5l2 3m16-3-2 3M11 8l6-6M15 8l6-6M9 13h6"/>',
 message:'<path d="M3 5h18v13H9l-6 4zM7 10h10M7 14h6"/>',
 swap:'<path d="M3 7h18l-4-4M21 17H3l4 4"/>',
 clean:'<path d="M12 12L21 3M6 12q4-5 9 0l-4 9-9-3zM7 19l2-4"/>',
 flame:'<path d="M12 2q9 8 7 14a7 7 0 01-14 0q-1-4 3-8l1 5q4-3 3-11Z"/>'
});

