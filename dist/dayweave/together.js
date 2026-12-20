// DayWeaver 1.1 — account-aware controls and shared views.
const Together=(()=>{
 const {chip,strip}=Refine;
 const card=html=>`<section class="glass card rf-card">${html}</section>`;
 const note=s=>`<p class="small dim">${esc(s)}</p>`;
 const when=t=>new Date(t).toLocaleString(undefined,{timeZone:TZ(),month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
 let digest=null,hiddenAt=0,roomBusy=false;
 const attempt=fn=>async(el,e)=>{e?.preventDefault();try{await fn(el,e)}catch(x){toast(x.message||'Try again when connected.')}};
 function open(html){SHEET_LIVE=null;openSheet(html)}
 function look(p){
   const r=p.rotation;
   if(!r||r.mode==='off'||!r.ids?.length)return p;
   const {iso,hour}=dayParts(), day=Date.parse(iso)/86400000;
   const index=r.mode==='period'?(hour<6||hour>=21?3:hour<12?0:hour<17?1:2):r.mode==='weekly'?Math.floor((day+3)/7):day;
   return {...p,theme:r.ids[index%r.ids.length]};
 }
 function rotate(){
   if(!ME||document.hidden||DWLook.editing||document.body.classList.contains('gated'))return;
   const p=look(ME.prefs);
   if(p.rotation?.mode&&p.rotation.mode!=='off'&&p.theme!==document.documentElement.dataset.theme){
     applyLook();updateSky();
   }
 }
 function themes(){
   const r=ME.prefs.rotation||{mode:'off',ids:[]},f=ME.prefs.favoriteThemes||[];
   const order=[...new Set([...r.ids,...f,...Object.keys(DWLook.themes)])].filter(k=>DWLook.art(k));
   const selected=r.ids.length?r.ids:f;
   open(`<h2>Rotation & weather</h2>
     ${note('Your theme changes on this account only. Choose Off to return to your manually selected theme.')}
     <form data-act="twSave">
     <label class="field">Season<select id="dwSeason">${['auto','winter','spring','summer','autumn','off'].map(s=>`<option value="${s}" ${(ME.prefs.season||'auto')===s?'selected':''}>${s==='auto'?'Automatic · Northern Hemisphere':s[0].toUpperCase()+s.slice(1)}</option>`).join('')}</select></label>
     <label class="row rf-check"><input type="checkbox" id="dwLight" ${ME.prefs.lighting===false?'':'checked'}>Adjust lighting through the day</label>
     <label class="field">Change theme<select id="twMode">
     ${[['off','Off'],['daily','Each midnight'],['weekly','Every Monday'],['period','By time of day']].map(([v,l])=>`<option value="${v}" ${r.mode===v?'selected':''}>${l}</option>`).join('')}</select></label>
     ${note('Choose in order. Time of day uses morning from 6 AM, afternoon from noon, evening from 5 PM and night from 9 PM. Short lists repeat.')}
     <div id="twOrder" class="small" aria-live="polite"></div>
     ${strip(chip('twFav','Use favorites'),chip('twClear','Clear choices'),chip('twJump','Weather preview'))}
     <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px">
     ${order.map(k=>`<label class="glass" style="padding:8px;border-radius:14px"><img alt="" loading="lazy" class="dw-sample" src="/dayweave/scenes/${k}.webp"><span class="row small"><input type="checkbox" style="width:20px;height:20px;flex:none" data-act="twPick" value="${k}" ${selected.includes(k)?'checked':''}>${esc(DWLook.art(k)[0])}</span></label>`).join('')}</div>
     <button class="btn" style="margin-top:14px">Save appearance</button></form>
     ${card('<b>Weather preview</b>'+note('Snow appears only on winter themes. The snow preview uses Cozy Cabin when your theme has no snow. Tap to disturb the rain or snow. Motion and battery settings apply.')+strip(...['Cloud','Rain','Snow','Fog','Storm'].map((s,i)=>chip('twWeather',s,String(i+1))))+'<div id="twSky" style="isolation:isolate;position:relative;overflow:hidden;height:165px;border-radius:14px"></div>'+strip(chip('sheet','Home area','household')))}`);
   picks=selected.filter(k=>order.includes(k));drawOrder();preview(2);
 }
 let picks=[];
 function drawOrder(){
   document.querySelectorAll('[data-act=twPick]').forEach(c=>c.checked=picks.includes(c.value));
   $('#twOrder').textContent=picks.map(k=>DWLook.art(k)[0]).join(' → ')||'No themes selected';
 }
 function preview(n){
   const selected=document.documentElement.dataset.theme;
   const key=n===3&&!ThemeGallery.snowy(selected)?'cabin':DWLook.art(selected)?selected:'coast';
   $('#twSky').innerHTML=paintedScene(key,2,n,(len,fn)=>Array.from({length:len},(_,i)=>fn(i)).join(''),true);
   $('#twSky .dw-art').style.cssText='position:absolute;inset:0;height:100%;width:100%';
   $('#twSky img').style.objectFit='cover';
 }
 function summary(){
   const rows=digest && digest.uid===ME?.id?digest.items:[];
   return `<div id="twDigest">${rows.length?`<button type="button" data-act="dwChanges" class="glass little-row" style="width:100%;text-align:left"><span class="grow">Since your last visit · ${rows.length}${rows.length===100?'+':''} ${rows.length===1?'change':'changes'} from ${esc(PARTNER?.name||'your partner')}</span>›</button>`:''}</div>`;
 }
 async function visit(body={action:'open'}){
   const owner=ME;if(!owner||!PARTNER)return;
   try{
     const result=await api('visit',body);
     if(owner!==ME)return;
     digest={uid:ME.id,...result};
     if($('#twDigest'))$('#twDigest').outerHTML=summary();
   }catch(e){if(body?.action==='read'||body===null)throw e}
 }
 async function changes(){
   await visit(digest?.uid===ME?.id?null:{action:"open"});
   if(!ME)return;
   const rows=digest?.uid===ME.id?digest.items:[];
   const verb={create:'Added',update:'Changed',delete:'Removed',restore:'Restored',undo:'Undid'};
   open(`<h2>Since your last visit</h2>${note('Shared activity from '+(PARTNER?.name||'your partner')+'. Visits less than five minutes apart are grouped.')}
     ${rows.length?strip(chip('twRead','Mark reviewed',String(digest.through))):note('No shared changes to show yet.')}
     ${rows.length?card(rows.map(x=>`<div class="li"><span><span class="tiny dim">${esc(when(x.at))}</span><br>${esc(verb[x.action]||'')} ${esc(x.summary)}</span></div>`).join('')):''}
     ${strip(chip('openActivity','Full history'))}`);
 }
 function round(r){
   const finished=r.matches!==null;
   const options=r.options.map((s,i)=>`<label class="row rf-check"><input type="checkbox" value="${i}">${esc(s)}</label>`).join('');
   return card(`<b>${esc(r.title)}</b>
     ${finished?(r.matches.length?'<p class="dim small">You both chose</p>'+r.matches.map(i=>`<p>♡ ${esc(r.options[i])}</p>`).join(''):note('No match this round. Try a different set of choices.')):
       r.voted?note('Your vote is locked. Waiting for your partner.'):
       `<form data-act="twVote" data-arg="${r.id}">${note(r.ready?'Your partner voted. Pick any you like.':'Choose any you like. Leave all unchecked for none.')}${options}<button class="btn">Lock my vote</button></form>`}
     ${r.mine?strip(chip('twClose','Close round',r.id)):''}`);
 }
 async function room(body){
   if(roomBusy)return;
   const owner=ME, wait=$('#sheet.on #twRoom');
   roomBusy=true;
   try{
     const result=await api('decisions',body);
     if(owner!==ME||(wait&&(!wait.isConnected||!$('#sheet.on'))))return;
     open(`<section id="twRoom"><h2>Decision room</h2>
       ${note('Vote independently. Only choices you both picked are revealed.')}
       ${strip(chip('twNew','New round'),chip('dwRoom','Refresh'))}
       ${result.rounds.map(round).join('')||card('Choose a restaurant, activity or weekend plan together.')}</section>`);
   }finally{roomBusy=false}
 }
 function refreshRoom(){
   if($('#sheet.on #twRoom')&&!$('#twRoom input:checked'))room().catch(()=>{});
 }
 async function rollback(){
   const r=await api('restore-week');
   open(`<h2>Roll back imports</h2>${note('Choose a week from a screenshot or bulk entry. New imports are available here for 90 days. Weeks start on Monday.')}
     ${r.points.map(p=>card(`<b>${esc(nameOf(p.owner))} · ${esc(longDate(p.week))}</b>${note(p.n+' entries added by '+nameOf(p.actor)+' · '+when(p.created))}${chip('twPreview','Review week',p.id)}`)).join('')||card('No saved imports yet.')}`);
 }
 async function previewRestore(el){
   const id=el.dataset.arg,r=await api('restore-week',{action:'preview',id});
   open(`<h2>Review rollback</h2><b>${esc(nameOf(r.owner))} · week of ${esc(r.week)}</b>
     ${note('Only the following unchanged entries from this import will be removed. Other plans and newer edits stay in place.')}
     ${r.skipped?note(r.skipped+' edited or removed entries will be skipped.'):''}
     ${r.rows.length?card(r.rows.map(x=>`<div class="li">${esc(x.date)} · ${esc(shiftText(x))}</div>`).join('')):note('Nothing left to remove.')}
     ${r.rows.length?`<button class="btn bad" data-act="twUndo" data-arg="${id}">Remove ${r.rows.length} imported ${r.rows.length===1?"entry":"entries"}</button>`:''}
     ${strip(chip('dwRollback','Back to imports'))}`);
 }
 function install(){
   setInterval(rotate,60000);
   document.addEventListener('visibilitychange',()=>{
     if(document.hidden){hiddenAt=Date.now();return}
     rotate();if(hiddenAt&&Date.now()-hiddenAt>=300000)visit();
   });
   Object.assign(ACT,{
     dwChanges:attempt(changes),twRead:attempt(async el=>{await visit({action:'read',through:+el.dataset.arg});closeSheet()}),
     dwRoom:attempt(()=>room()),twNew:()=>open(`<h2>New round</h2><form data-act="twStart">
       <label class="field">Question<input id="twTitle" required maxlength="90" placeholder="Where should we eat?"></label>
       <label class="field">Choices, one per line<textarea id="twOptions" rows="7" required placeholder="Pizza&#10;Tacos&#10;Ramen"></textarea></label>
       ${note('Add 2–10 choices. Once a vote is submitted it cannot be changed.')}<button class="btn">Start round</button></form>`),
     twStart:attempt(()=>room({action:'start',title:$('#twTitle').value,options:$('#twOptions').value.split('\n')})),
     twVote:attempt(form=>{
       const picks=[...form.querySelectorAll('input:checked')].map(c=>+c.value);
       if(!picks.length&&!confirm('Vote for none of these options?'))return;
       return room({action:'vote',id:form.dataset.arg,picks});
     }),
     twClose:attempt(el=>{if(confirm('Close this round and erase both votes?'))return room({action:'close',id:el.dataset.arg})}),
     dwRotate:themes,twPick:el=>{picks=picks.filter(x=>x!==el.value);if(el.checked)picks.push(el.value);drawOrder()},
     twFav:()=>{picks=[...(ME.prefs.favoriteThemes||[])];drawOrder()},twClear:()=>{picks=[];drawOrder()},
     twJump:()=>$("#twSky").scrollIntoView({block:"center"}),twWeather:el=>preview(+el.dataset.arg),
     twSave:attempt(async()=>{
       const mode=$('#twMode').value;
       if(mode!=='off'&&picks.length<2)return toast('Choose at least two themes');
       if(mode==='period'&&picks.length>4)return toast('Select up to four themes for time of day');
       const owner=ME,r=await api('profile',{season:$('#dwSeason').value,lighting:$('#dwLight').checked,rotation:{mode,ids:picks}});
       if(owner!==ME)return;
       ME.prefs=r.prefs;closeSheet();applyLook();saveSnap();refresh();toast('Appearance saved');
     }),
     dwRollback:attempt(rollback),twPreview:attempt(previewRestore),
     twUndo:attempt(async el=>{
       if(OUT.length||ISSUES.length||SYNCING)return toast('Finish syncing before rollback');
       if(!confirm('Remove the listed entries from this week?'))return;
       const r=await api('restore-week',{action:'restore',id:el.dataset.arg});
       await loadData(['shift']);closeSheet();refresh();toast(r.removed+' entries removed · '+r.skipped+' skipped');
     })
   });
 }
 return {install,visit,refreshRoom,look,summary};
})();

// A glass layer in front of the painted scene. Only visible panels run.
(()=>{
 const root=document.documentElement, reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const live=new Set(), visible=new IntersectionObserver(rows=>{
   for(const e of rows){
     if(e.isIntersecting&&e.target.isConnected)live.add(e.target);else live.delete(e.target);
   }
   update();
 });
 const calm=()=>document.hidden||reduced.matches||root.matches('.dw-no-drift,.dw-still,.dw-economy,.rf-low,.rf-battery');
 const frac=n=>n-Math.floor(n),rand=i=>frac(Math.sin(i*513.33)*17611.8);
 let id,last=0;
 function update(){
   if(!live.size||calm()){
     clearInterval(id);id=null;
     for(const w of live)w.style.visibility='hidden';
   }else if(!id){
     last=performance.now();id=setInterval(()=>{
       const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now;
       for(const w of live)w.paint(dt);
     },50);
   }
 }
 new MutationObserver(update).observe(root,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',update);reduced.addEventListener('change',update);
 document.addEventListener('pointerdown',e=>{
   const w=e.target.closest('.dw-sky,#dwCinema,#twSky')?.querySelector('dw-weather');
   if(!w||calm())return;
   const box=w.getBoundingClientRect();
   w.touch={x:(e.clientX-box.left)/box.width,y:(e.clientY-box.top)/box.height,time:w.t};
 },true);
 class Weather extends HTMLElement{
   connectedCallback(){
     this.style.cssText='pointer-events:none;position:absolute;inset:0;display:block;overflow:hidden';
     this.t=0;this.mode=Number(this.dataset.condition);
     const v=document.createElement('canvas');v.style.cssText='display:block;width:100%;height:100%';
     this.replaceChildren(v);this.c=v.getContext('2d');
     this.size=new ResizeObserver(()=>{
       const scale=Math.min(1.6,devicePixelRatio,1200/Math.max(1,this.clientWidth,this.clientHeight));
       v.width=this.clientWidth*scale;v.height=this.clientHeight*scale;
     });this.size.observe(this);visible.observe(this);
   }
   disconnectedCallback(){this.size.disconnect();visible.unobserve(this);live.delete(this);update()}
   paint(dt){
     const c=this.c,W=c.canvas.width,H=c.canvas.height;
     if(!W||!H)return;
     this.style.visibility='visible';this.t+=dt;
     const t=this.t,m=this.mode,wet=m===2||m===5,snow=m===3,particles=!root.classList.contains('dw-no-specks');
     const age=t-(this.touch?.time??-10),x=this.touch?.x*W,y=this.touch?.y*H;
     c.clearRect(0,0,W,H);
     for(let i=0;i<9;i++){
       const u=frac(i*.39+t*(.005+rand(i)*.008))*1.8-.4;
       c.save();c.translate(W*u,H*(m===4?.46:.04)+H*rand(i+21)*.19);c.scale(W*.32,H*(m===4?.48:.23));
       const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,m===5?'#15193578':'#dae9ff55');g.addColorStop(1,'#bcd9ff00');
       c.globalAlpha=m===4?1:.56;c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
     }
     if(m===5){
       const p=t%26;
       if(p>9&&p<10.6){c.fillStyle='rgba(197,213,255,'+.24*Math.pow(Math.sin((p-9)*Math.PI/1.6),2)+')';c.fillRect(0,0,W,H)}
     }
     if(wet&&particles){
       for(let i=0;i<34;i++){
         const z=frac(rand(i+11)+t*(.046+rand(i)*.105));
         const xx=W*rand(i+1)+3*Math.sin(z*11+i),yy=H*(z*z*1.3-.04),r=1.3+rand(i+7)*3;
         const fall=Math.max(0,Math.min(1,1-age/1.4))*H*.42;
         const drop=age<1.4&&Math.abs(x-xx)<W*.13&&Math.abs(y-yy)<H*.3?fall*Math.sin(age*2):0;
         c.strokeStyle='#e1f4ff42';c.lineWidth=r*.44;c.beginPath();c.moveTo(xx,yy+drop);c.lineTo(xx-1,yy+drop-z*27);c.stroke();
         c.fillStyle='#bfeaff66';c.beginPath();c.ellipse(xx,yy+drop,r*.82,r*1.26,0,0,Math.PI*2);c.fill();
         c.fillStyle='#ffffffbc';c.fillRect(xx-r*.45,yy+drop-r*.72,1.2,1.3);
       }
     }
     if(snow&&particles){
       const depth=H*.062*(1-Math.exp(-t/24));
       c.fillStyle='#e3f4ffad';c.beginPath();c.moveTo(0,H);
       for(let i=0;i<=W;i+=2){
         const cleared=age<6?Math.exp(-Math.pow((i-x)/(.11*W),2))*(1-age/6):0;
         c.lineTo(i,H-depth*(1-cleared)*(.78+.17*Math.sin(i*.032)+.07*Math.cos(i*.11)+.09*rand(i)));
       }
       c.lineTo(W,H);c.fill();
     }
     if(age<1&&particles){
       c.strokeStyle='rgba(225,244,255,'+.55*(1-age)+')';c.lineWidth=1.7;c.beginPath();
       c.arc(x,y,age*W*.13,0,Math.PI*2);c.stroke();
     }
   }
 }
 customElements.define('dw-weather',Weather);
})();
