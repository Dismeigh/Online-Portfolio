const day=iso=>new Date(iso+'T12:00:00Z').toLocaleDateString(undefined,{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
function history(p){
 const rows=[];
 function add(at,label,detail){
   if(!at)return;
   const dated=typeof at==='string';
   rows.push({n:dated?Date.parse(at+'T12:00:00Z'):at,label,detail,date:dated?day(at):new Date(at).toLocaleString(undefined,{timeZone:TZ(),month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})});
 }
 for(const f of p.fed||[])add(f.at,'Fed',fedWho(f));
 for(const v of p.vet||[])add(v.date,v.what,v.notes);
 for(const w of p.weights||[])add(w.date,'Weight',w.lbs+' lb');
 for(const t of D.task.filter(t=>t.petId===p.id))for(const h of t.history||[])add(h.at,t.title,nameOf(h.by));
 return rows.sort((a,b)=>b.n-a.n)
}
export function petHistory(id){
 live(()=>{
   const p=D.pet.find(x=>x.id===id);
   if(!p)return closeSheet();
   const list=history(p);
   openSheet(`<h2>${esc(p.name)} · Care timeline</h2><p class="small dim">Feeding history covers the last 14 days. Other entries follow your saved records.</p><ol class="v5track">${list.map(x=>`<li><time>${esc(x.date)}</time><b>${esc(x.label)}</b>${esc(x.detail||'')}</li>`).join('')||Atlas.empty('paw','Care entries will appear here.')}</ol>`)
 })
}
export function passport5(){
 live(()=>{
   const groups=new Map(),ratings=ME.prefs.dining||[];
   for(const r of ratings){
     const k=r.name.toLowerCase()+'|'+r.lat+'|'+r.lon;
     if(!groups.has(k))groups.set(k,[]);
     groups.get(k).push(r)
   }
   const stamps=[...groups.values()].map(rows=>{
     rows.sort((a,b)=>b.at-a.at);
     const p=rows[0],date=r=>new Date(r.at).toLocaleDateString(undefined,{timeZone:TZ()});
     const best=[...new Set(rows.map(v=>v.favorite||v.order).filter(Boolean))].join(' · ');
     return `<details class="glass card v5stamp"><summary>${ico('utensils')} ${esc(p.name)}<small>${rows.length} visit${rows.length===1?'':'s'} · ${(rows.reduce((n,r)=>n+r.food,0)/rows.length).toFixed(1)} / 5</small></summary>
      <p>First logged ${date(rows.at(-1))} · Latest ${date(p)}</p>${best?'<p>'+esc(best)+'</p>':''}
      ${rows.map(r=>`<div class="li small">${date(r)} · ${r.food}/5 · ${esc(r.order||r.cuisine||'Visit')}</div>`).join('')}</details>`
   });
   openSheet(`<h2>Restaurant passport</h2><p>${groups.size} locations · ${ratings.length} rated visits</p>${stamps.join('')||Atlas.empty('utensils','Rate a winning restaurant to collect your first visit.')}<h3>Shared stamps</h3>${passport()}`)
 })
}
