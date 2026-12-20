// Shared, scene-specific foreground for Home and Cinema.
const Edition=(()=>{
 const root=document.documentElement;
 const names={slate:'Modern Slate',woven:'Woven Home',evening:'Soft Evening'};
 const current=()=>root.dataset.theme||'slate';
 const quiet=()=>root.matches('.dw-still,.dw-economy,.dw-no-drift,.rf-low,.rf-battery,.calm')||matchMedia('(prefers-reduced-motion: reduce)').matches;
 function instant(wall){
   let ms=wall*60000;
   const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:TZ(),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
   for(let i=0;i<4;i++){
     const f=Object.fromEntries(fmt.formatToParts(ms).map(x=>[x.type,x.value]));
     const delta=wall-(DWRest.base(f.year+'-'+f.month+'-'+f.day)+Number(f.hour)*60+Number(f.minute));
     if(!delta)return ms;
     ms+=delta*60000;
   }
   return NaN;
 }
 function wakeChoices(){
   const plan=sleepPlan(PARTNER.id),times=new Set();
   for(let i=-1;i<14&&times.size<3;i++){
     const night=DWRest.night(plan&&{...plan,days:plan.days||{}},D.shift,PARTNER.id,isoAdd(todayIso(),i));
     if(night){const at=instant(night.b);if(at>Date.now())times.add(at)}
   }
   return [...times].map(at=>`<label class="li"><input type="radio" name="hoW" value="${at}" data-label="Your scheduled wake-up"><span>Scheduled wake-up · ${esc(unlockText(at))}</span></label>`).join('')||'<p class="tiny dim">No upcoming wake-ups in the shared sleep schedule.</p>';
 }
 async function picture(input){
   const panel=$('#hoPreview'),file=input.files[0];input.picture='';panel.textContent='';
   if(!file)return;
   panel.textContent='Preparing a small copy…';
   let bitmap;
   try{
     if(!file.type.startsWith('image/')||file.size>20000000)throw Error();
     bitmap=await createImageBitmap(file);
     const c=document.createElement('canvas');
     for(const size of [800,600,480,360,240]){
       const scale=Math.min(1,size/Math.max(bitmap.width,bitmap.height));
       c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));
       c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);
       const value=c.toDataURL('image/jpeg',.70);
       if(file!==input.files[0])return;
       if(value.length<=44000){
         input.picture=value;
         panel.innerHTML=`<img alt="Enclosed photo preview" width="112" style="border-radius:12px" src="${value}"><button type="button" class="tag" data-act="unpinPicture">Remove photo</button>`;return;
       }
     }
     throw Error();
   }catch{if(file===input.files[0])panel.innerHTML='Try a smaller JPEG or PNG. <button type="button" class="tag" data-act="unpinPicture">Remove</button>'}
   finally{bitmap?.close()}
 }
 const iconFocus={cabin:72,rooftop:62,library:60,meadow:62,shrine:67,train:70,autumn:64,hawaii:65,sakura:76,coast:78,starfall:66,aurora:69,tokyo:72,reef:69};
 function animal(i,sleep){
   const dog=i===3,fur=['#777b87','#201d32','#9b785e','#643d34'][i],chest=['#fff9e8','#393149','#e7cca1','#fef3dc'][i];
   return `<svg viewBox="0 0 100 80" aria-hidden="true" style="--fur:${fur};--bib:${chest}" class="visitor v${i} ${sleep?'nap':''}">
   <ellipse cx="50" cy="72" rx="40" ry="5" fill="#14142666"/>
   <g fill="var(--fur)"><path class="tail78" d="M40 63Q6 72 14 35" fill="none" stroke="var(--fur)" stroke-linecap="round" stroke-width="10"/>
   <ellipse cx="44" cy="55" rx="30" ry="17"/><ellipse cx="59" cy="56" rx="15" ry="15" fill="var(--bib)"/>
   <g class="head78"><path d="${dog?'M33 20Q12 17 22 45L37 33M73 19Q97 16 87 45L69 33':'M31 29L31 6L50 18M57 18L77 6L77 31'}"/>
   <ellipse cx="54" cy="33" rx="25" ry="21"/>
   ${i===2?'<path stroke="#574236" d="M44 15l5 9 5-8 5 8 5-9M31 33l8 3-6 3M77 33l-8 3 6 3" fill="none" stroke-width="3"/>':''}
   ${i===0||dog?'<path d="M50 13H58L62 40H46Z" fill="var(--bib)"/>':''}
   <ellipse cx="54" cy="42" rx="12" ry="9" fill="var(--bib)"/>
   <path fill="#312333" d="M50 39h8l-4 4Z"/>
   ${sleep?'<path d="M37 32q5 6 10 0M61 32q5 6 10 0" fill="none" stroke="#231922" stroke-width="2.6"/>':`<g class="eyes78" fill="${dog?'#a6e4ff':'#ffdc82'}"><circle cx="42" cy="31" r="5"/><circle cx="66" cy="31" r="5"/><path stroke="#1d1725" stroke-width="4" d="M42 28v6M66 28v6"/></g>`}
   ${i===2?'<path stroke="#ffd03c" stroke-width="4" d="M36 49Q54 62 72 49"/><path fill="#ffe16d" d="M54 52l2 5h5l-4 3 2 5-5-3-5 3 2-5-4-3h5Z"/>':''}</g>
   <g fill="var(--bib)"><ellipse cx="51" cy="69" rx="8" ry="4"/><ellipse cx="68" cy="69" rx="8" ry="4"/></g></g></svg>`;
 }
 function empty(i,copy){
   return `<div class="pause78 dim small">${animal(i,i===0)}<span>${esc(copy)}</span></div>`;
 }
 function land(k){
   return `<div aria-hidden="true" class="year78 y-${k}"><div class="edge78"></div></div>`;
 }
 function touch(layer,k,x,y){
   if(quiet())return true;
   const water=['coast','shrine','reef','hawaii','sakura','aurora','starfall','autumn','tokyo','rooftop'].includes(k)&&y>57;
   if(!water&&k!=='library'&&k!=='train'&&k!=='meadow')return false;
   layer.querySelector('.tap78')?.remove();
   const fx=document.createElement('div');fx.className='tap78';fx.style.cssText='left:'+x+'%;top:'+y+'%';
   const count=root.classList.contains('dw-no-specks')?1:water?4:14;
   for(let n=0;n<count;n++){
     const p=document.createElement('i');p.className=water?'ring78':k==='train'?'puff78':'spark78';
     p.style.cssText='--dx:'+Math.sin(n*2.4)*(26+4*n)+'px;--dy:'+(-45-n*6)+'px;animation-delay:'+n*(water?150:38)+'ms';
     fx.append(p);
   }
   layer.append(fx);setTimeout(()=>fx.remove(),2300);
   if(k==='library')layer.querySelector('dw-landscape')?.illuminate();
   return true;
 }
 function controls(){return `<div class="row" style="flex-wrap:wrap;margin:10px 0"><button class="tag" data-act="graphics">Graphics</button><button class="tag" data-act="homeIcons">Home screen icons</button><button class="tag" data-act="openSync">Sync &amp; offline</button></div>`}
 async function icon(key){
   const art=DWLook.art(key),c=document.createElement('canvas');c.width=c.height=512;
   const g=c.getContext('2d'),shade=g.createLinearGradient(0,0,512,512);
   const colors=art?[art[3],art[1]]:({woven:['#143e46','#9fcd9c'],evening:['#562642','#e89791'],slate:['#102440','#79aeda']})[key];
   shade.addColorStop(0,colors[0]);shade.addColorStop(1,colors[1]);g.fillStyle=shade;g.fillRect(0,0,512,512);
   if(art){
     const pic=new Image();pic.src='/dayweave/scenes/'+key+'.webp';await pic.decode();
     const h=pic.height,s=Math.min(pic.width-h,Math.max(0,pic.width*(iconFocus[key]||68)/100-h/2));
     g.drawImage(pic,s,0,h,h,0,0,512,512);g.fillStyle='#07122c55';g.fillRect(0,0,512,512);
   }
   g.lineJoin=g.lineCap='round';g.shadowColor='#06052599';g.shadowBlur=15;
   g.strokeStyle='#fff';g.lineWidth=32;
   g.stroke(new Path2D('M256 393 C218 351 92 269 92 196 C92 115 200 84 256 173 C312 84 420 115 420 196 C420 269 294 351 256 393Z'));
   g.strokeStyle=art?art[2]:'#ffe5ba';g.lineWidth=21;
   g.stroke(new Path2D('M96 257 C192 152 309 353 416 242'));return c.toDataURL();
 }
 async function icons(){
   SHEET_LIVE=null;
   openSheet('<h2>Home screen icons</h2><p class="dim small">Save a PNG and choose it in an iPhone Shortcuts home screen shortcut or a compatible Android launcher. Installed icons stay unchanged.</p><div id="icons78"></div>');
   const host=$('#icons78');
   for(const k of new Set([current(),...Object.keys(DWLook.themes),...Object.keys(names)])){
     if(!host?.isConnected)return;
     const a=document.createElement('a');a.textContent=DWLook.art(k)?.[0]||names[k];host.append(a);
     try{a.download='DayWeaver-'+k+'.png';a.href=await icon(k);const img=new Image();img.src=a.href;img.alt='';a.prepend(img)}
     catch{a.append(' · unavailable offline')}
   }
 }
 let lastIcon='';
 function matchIcon(){
   const key=current();
   if(lastIcon===key)return;
   lastIcon=key;
   icon(key).then(url=>{
     if(current()!==key)return;
     for(const link of document.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"]'))link.href=url;
   }).catch(()=>{if(lastIcon===key)lastIcon=''});
 }
 function install(){
   ACT.homeIcons=icons;ACT.notePicture=picture;ACT.unpinPicture=()=>{const el=$('#hoPhoto');el.value='';picture(el)};
 }
 function compare(mine,theirs){
   const summary=x=>[x.title||x.name||x.body,x.date,x.start,x.end,x.time,x.status,x.notes,x.location].filter(Boolean).join(' · ').slice(0,350);
   return `<p class="small"><b>On this phone</b> ${esc(summary(mine))}</p><p class="small"><b>Shared version</b> ${esc(summary(theirs))}</p>`;
 }
 return {matchIcon,compare,install,wakeChoices,instant,land,empty,touch,controls};
})();

// Foreground signals are only hints. The normal sync route remains authoritative.
const LiveChanges=(()=>{
 let source,owner,retry,timer,failures=0,last=0;
 function status(){
   const text=!navigator.onLine||OFFLINE?'Offline':!PARTNER?'Waiting for partner':source?.readyState===1?'Live connection':failures?'Reconnecting · periodic checks active':'Checking for changes';
   return text+(last?' · Last sync '+new Date(last).toLocaleTimeString():'');
 }
 function display(){const el=document.getElementById('live87');if(el)el.textContent=status()}
 function synced(){last=Date.now();display()}
 function stop(){
   clearTimeout(timer);clearTimeout(retry);source?.close();source=owner=null;if(!ME)last=0;display();
 }
 function wake(){
   if(!ME||document.hidden)return;
   clearTimeout(timer);
   if(Refine.syncing||SYNCING){timer=setTimeout(wake,180);return}
   pollSync();
 }
 function start(){
   if(!ME||!PARTNER||!window.EventSource||document.hidden||!navigator.onLine||document.body.classList.contains('gated'))return stop();
   if(owner===ME.id&&source)return;
   stop();owner=ME.id;
   const stream=source=new EventSource('/api/dw/changes?since='+SEQ);
   stream.onopen=()=>{if(stream===source){failures=0;display()}};
   stream.onmessage=e=>{if(stream===source&&ME?.id===owner&&Number(e.data)>SEQ)wake()};
   stream.onerror=()=>{
     if(stream!==source)return;
     const delay=Math.min(30000,900*2**Math.min(5,failures++));stop();retry=setTimeout(start,delay+Math.random()*300);
   };
 }
 document.addEventListener('visibilitychange',start);
 addEventListener('pagehide',stop);addEventListener('pageshow',start);
 addEventListener('offline',stop);addEventListener('online',()=>{start();wake()});
 return {start,stop,status,synced};
})();
