// One versioned session per recipe. A stale command cannot replace a partner's changes.
import {cookBeep} from './solo.js?v=1';
const session=id=>D.cooking.find(c=>c.recipe===id);
let ticking;
function tick(){
 let n=0;
 document.querySelectorAll('[data-oven]').forEach(el=>{
   const left=Math.max(0,Math.ceil((+el.dataset.oven-Date.now())/1000));
   if(left)n++;
   else if(el.textContent&&el.textContent!=='Done'){try{cookBeep()}catch{}}
   el.textContent=left?Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'Done'
 });
 clearTimeout(ticking);if(n)ticking=setTimeout(tick,500)
}
function render(id){
 const r=D.recipe.find(x=>x.id===id),s=session(id);
 if(!r?.steps?.length)return openSheet('<h2>Recipe unavailable</h2>');
 const button=(label,action)=>`<button class="chip" type="button" data-act="cookChange" data-arg="${esc(action)}">${esc(label)}</button>`;
 const steps=r.steps.map((step,i)=>{
   const t=s?.tasks?.[i]||{};
   return `<li class="glass card" data-done="${!!t.done}"><small>Step ${i+1} · ${esc(t.by?nameOf(t.by):'Anyone')}</small><p>${esc(step)}</p><div class="chips">${button(t.done?'✓ Undo':'Done','toggle:'+i)}${!t.done?button(t.by===ME.id?'Release':'I’ll do it','me:'+i)+(PARTNER?button(PARTNER.name,'them:'+i):''):''}</div></li>`
 }).join('');
 openSheet(`<section id="joint" data-id="${esc(id)}" data-ver="${s?.version||0}"><h2>${esc(r.name)}</h2><p class="small">Cook together · Open this recipe on both phones. Keep this view open for timer alerts.</p>${s?.finished?button('Start again','reset'):`<div class="glass card">${(s?.timers||[]).map(t=>`<div class="spread"><b>${esc(t.label)}</b><time data-oven="${t.end}"></time>${button('Clear','clear:'+t.end)}</div>`).join('')}<form data-act="jointTimer" class="v5fields"><label>Label<input name="label" maxlength="40" placeholder="Oven"></label><label>Minutes<input name="minutes" inputmode="numeric" type="number" min="1" max="1440" required></label><button class="chip">Start</button></form></div><ol>${steps}</ol>${button('Finish cooking','finish')}`}</section>`);
 tick()
}
export function jointCook(id){
 live(()=>render(id));
 const owner=ME;
 loadData(['cooking']).then(()=>{if(owner===ME&&$('#sheet.on #joint')?.dataset.id===id&&+$('#joint').dataset.ver!==(session(id)?.version||0))render(id)}).catch(()=>{})
}
let busy=false;
async function change(action,timer){
 const box=$('#joint'),id=box.dataset.id,s=session(id);
 if(busy)return;
 if(!navigator.onLine)return toast('Reconnect to cook together.');
 if((s?.version||0)!==+box.dataset.ver){
   const draft=new FormData(box.querySelector('form')||document.createElement('form'));
   render(id);
   const updated=$('#joint form');
   if(updated)for(const [name,value] of draft)updated.elements[name].value=value;
   return toast('The session changed. Check the latest steps.')
 }
 const item={id:'cook_'+id,version:s?.version,recipe:id,tasks:{...s?.tasks},timers:[...(s?.timers||[])]};
 const [cmd,k]=action.split(':');
 if(cmd==='finish'){if(!confirm('End this session and clear timers for both of you?'))return;item.finished=true;item.timers=[]}
 else if(cmd==='reset'){item.tasks={};item.timers=[]}
 else if(cmd==='clear')item.timers=item.timers.filter(t=>t.end!==+k);
 else if(timer){if(item.timers.length>=6)return toast('Clear a timer first.');item.timers.push(timer)}
 else{
   const t={...item.tasks[k]};
   if(cmd==='toggle')t.done=!t.done;
   else t.by=cmd==='them'?PARTNER.id:t.by===ME.id?'':ME.id;
   item.tasks[k]=t
 }
 busy=true;
 const draft=new FormData(box.querySelector('form')||document.createElement('form'));
 try{if(await save('cooking',item)&&$('#sheet.on #joint')?.dataset.id===id){
   render(id);
   const updated=$('#joint form');
   if(!timer&&updated)for(const [name,value] of draft)updated.elements[name].value=value
 }}finally{busy=false}
}
ACT.cookChange=el=>change(el.dataset.arg);
ACT.jointTimer=(el,e)=>{e.preventDefault();return change('timer',{end:Date.now()+Number(el.elements.minutes.value)*60000,label:el.elements.label.value.trim()||'Timer'})};
