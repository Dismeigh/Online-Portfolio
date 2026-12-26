'use strict';
const LittleLove=(()=>{
 const tones={r:'Romantic',h:'Emotional',s:'Reassuring',p:'Playful',d:'Passionate'};
 const reactions=['Love','Made me smile','Thinking of you'];
 const loveDate=id=>id===todayIso()?'Today':new Date(id+'T12:00:00Z').toLocaleDateString(undefined,{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
 const list=()=>D.little||[];
 const current=()=>list().find(x=>x.id===todayIso())||list()[0];
 const find=id=>list().find(x=>x.id===id);
 const button=(act,arg,text,on=false)=>`<button type="button" class="chip" data-act="${act}" data-arg="${esc(arg)}" aria-pressed="${on}">${text}</button>`;
 function card(row){
   if(!row)return '<p class="dim">Connect once to load your first selection.</p>';
   const {entry:e,id}=row;
   const source=e.source?`<a href="https://www.gutenberg.org/ebooks/${e.source}" target="_blank" rel="noopener noreferrer" title="Read the source on Project Gutenberg">${esc(e.work)} ↗</a>`:esc(e.work);
   return `<section class="glass card loveCard" data-love="${id}">
     <div class="spread"><button class="loveHeading" data-act="littleOpen">${ico('heart')} A Little Love</button><button class="loveTune" aria-label="Love preferences" data-act="littleSettings"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/></svg></button></div>
     <div class="loveKicker">${esc(loveDate(id))} · ${e.poem?'Short poem':'Quotation'} · ${tones[e.tone]}</div>
     <blockquote>${esc(e.body)}</blockquote>
     <div class="loveCredit"><strong>${esc(e.author)}</strong><br>${source}</div>
     ${row.received!==null?`<div class="loveMessage">From ${esc(PARTNER?.name||'your partner')}${row.received?'<p>'+esc(row.received)+'</p>':' · Sent with love'}</div>`:''}
     ${row.other?`<p class="small">${esc(PARTNER?.name)} · ${esc(row.other)}</p>`:''}
     <div class="loveActions">
       ${button('littleSave',id,row.star?'✓ Saved':'Save',row.star)}
       ${PARTNER?button('littleReact',id,row.reaction?esc(row.reaction):'React',!!row.reaction)+(row.sent?'<small>Sent ✓</small>':button('littleSend',id,'Send')):''}
     </div></section>`;
 }
 const home=()=>ME.prefs.little?.hidden||!current()?'':card(current());
 const panel=html=>{SHEET_LIVE=null;openSheet(html)};
 const tabs=()=>`<div class="chips">${Refine.chip('littleOpen','Today')}${Refine.chip('littleStars','Favorites')}${Refine.chip('littleMail','Received')}${Refine.chip('littleSettings','Preferences')}</div>`;
 const show=id=>live(()=>openSheet('<h2>A Little Love</h2>'+tabs()+card(find(id)||current())));
 ACT.littleOpen=()=>show(current()?.id);
 ACT.littleRead=async el=>{
   const id=el.dataset.arg,owner=ME;
   if(!find(id)||navigator.onLine)await loadData(['little']).catch(()=>{});
   if(ME!==owner)return;
   if(!find(id))return toast('This entry isn’t on this device yet.');
   show(id);
 };
 function collection(received){
   const rows=list().filter(r=>received?r.received!==null:r.star);
   return `<h2>${received?'Sent to you':'My favorites'}</h2>${tabs()}
     <p class="dim small">${received?'Shared by your partner':'Only you can see your saved selections.'}</p>
     ${rows.map(r=>`<button class="glass card loveList" data-act="littleRead" data-arg="${r.id}"><b>${esc(r.entry.author)}</b><small>${esc(loveDate(r.id))}</small><span>${esc(r.entry.body)}</span></button>`).join('')||'<p>Nothing here yet.</p>'}`;
 }
 ACT.littleStars=()=>live(()=>openSheet(collection(false)));
 ACT.littleMail=()=>live(()=>openSheet(collection(true)));
 async function mark(el,day,action,value){
   if(!navigator.onLine)return toast('Reconnect to sync this change.');
   const owner=ME;
   if(el.dataset.busy)return;
   el.dataset.busy='1';
   try{
     await api('little',{day,action,value});
     if(owner!==ME)return;
     await loadData(['little']);
     if(owner!==ME)return;
     if(action!=='save'&&el.isConnected)closeSheet();
     refresh();
     if(action==='send'){Four.celebrate('heart');toast('Sent with love')}
     if(action==='save')toast(value?'Saved under Us · A Little Love':'Removed from favorites');
   }catch(x){toast(x.message)}finally{delete el.dataset.busy}
 }
 ACT.littleSave=el=>{const r=find(el.dataset.arg);if(r)return mark(el,r.id,'save',!r.star)};
 ACT.littleReact=el=>{
   const r=find(el.dataset.arg);if(!r)return;
   panel(`<h2>React to ${esc(r.entry.work)}</h2><p>${esc(PARTNER?.name)} can see your reaction.</p>
     <div class="chips">${reactions.map((t,i)=>button('littlePick',r.id+'|'+i,t,r.reaction===t)).join('')}${r.reaction?button('littlePick',r.id+'|-1','Remove reaction'):''}</div>`);
 };
 ACT.littlePick=el=>{const [id,i]=el.dataset.arg.split('|');return mark(el,id,'react',reactions[+i]||'')};
 ACT.littleSend=el=>{
   const r=find(el.dataset.arg);if(!r||r.sent)return;
   panel(`<h2>Send to ${esc(PARTNER?.name)}</h2><blockquote class="loveMessage">${esc(r.entry.body)}</blockquote><p class="dim small">${esc(r.entry.author)} · ${esc(r.entry.work)}</p>
    <form data-act="littlePost" data-arg="${r.id}"><label class="field">Personal note (optional)<textarea id="loveNote" rows="3" maxlength="300"></textarea></label><button class="btn">Send with love</button></form>`);
 };
 ACT.littlePost=(el,e)=>{e.preventDefault();return mark(el,el.dataset.arg,'send',$('#loveNote').value)};
 ACT.littleSettings=()=>{
   const s=ME.prefs.little||{};
   panel(`<h2>Love preferences</h2><form data-act="littleUpdate">
    <label class="li"><input type="checkbox" id="loveHome" ${s.hidden?'':'checked'}> Show on Home</label>
    <h3>More of what you love</h3><p class="small dim">You share one selection each day from 500 pieces, including 100 published selections and 400 DayWeaver originals. Both sets of preferences influence future picks. Leave all unchecked for variety.</p>
    <div class="loveChoices">${Object.entries(tones).map(([k,v])=>`<label class="chip"><input type="checkbox" value="${k}" ${s.tones?.includes(k)?'checked':''}> ${v}</label>`).join('')}</div>
    <h3>Daily reminder</h3>
    <label class="li"><input type="checkbox" id="lovePing" ${s.time?'checked':''}> Notify me each morning</label>
    <label class="field">Household time · ${esc(TZ())}<input id="loveTime" type="time" value="${esc(s.time||'08:00')}"></label>
    <p class="dim small">Uses your Together notifications and quiet hours. Times are approximate.</p>
    <label class="li"><input id="loveAI" type="checkbox" ${s.poem?'checked':''}> Personalized Weaver poems</label>
    <p class="dim small">When both people opt in here and enable Weaver, every fifth selection can use one Creative request, shared between your accounts. Names are inserted after generation. Shared poems are kept in DayWeaver. If AI is unavailable, a library pick takes its place.</p>
    <button class="btn">Save preferences</button></form><div class="chips">${Refine.chip('wvPrivacy','AI & privacy')}${Refine.chip('openNotifySettings','Notifications')}</div>`);
 };
 ACT.littleUpdate=async(el,e)=>{
   e.preventDefault();
   const owner=ME,time=$('#loveTime').value;
   if($('#lovePing').checked&&!time)return toast('Choose a reminder time.');
   const little={tones:[...el.querySelectorAll('.loveChoices input:checked')].map(x=>x.value),hidden:!$('#loveHome').checked,poem:$('#loveAI').checked,time:$('#lovePing').checked?time:''};
   try{const result=await api('profile',{little});if(owner!==ME)return;
     ME.prefs=result.prefs;saveSnap();closeSheet();refresh();toast('Love preferences saved');
   }catch(x){toast(x.message)}
 };
 let updating=false;
 async function rollover(){
   if(!ME||!D.little||document.hidden||!navigator.onLine||current()?.id===todayIso()||updating||document.body.classList.contains('gated'))return;
   const owner=ME;updating=true;
   try{if(await loadData(['little'])&&ME===owner)patchPartnerView()}catch{}finally{updating=false}
 }
 setInterval(rollover,60000);
 document.addEventListener('visibilitychange',rollover);
 window.addEventListener('online',rollover);
 return {home};
})();
