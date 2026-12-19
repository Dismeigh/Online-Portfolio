// Ink is stored as bounded integer coordinates, never user markup or a screen image.
const LetterDesk=(()=>{
 const options={paper:['Ivory','Rose','Mist'],envelope:['Wine','Ocean','Forest'],wax:['Gold','Ruby','Pearl']};
 function compose(){
   return '<details id="desk82"><summary>Stationery & handwriting</summary><p class="small">Draw with a finger or type below. Turn off stationery to send a plain note.</p><label class="row"><input type="checkbox" id="use82"> Use stationery</label>'+
     Object.entries(options).map(([key,values])=>'<label class="field">'+key[0].toUpperCase()+key.slice(1)+'<select id="l82'+key+'">'+values.map(v=>'<option>'+v+'</option>').join('')+'</select></label>').join('')+
     '<div class="mail82"><div class="cover82" aria-hidden="true"><i>♥</i></div><canvas width="640" height="500" aria-label="Handwriting pad. You can also type in Your note below."></canvas></div><div class="row"><button type="button" class="tag" data-act="undo82">Undo stroke</button><button type="button" class="tag" data-act="clear82">Clear ink</button></div></details>';
 }
 function style(el,l){
   for(const key in options)el.dataset[key]=options[key].includes(l[key])?l[key]:options[key][0];
 }
 function paint(c,lines){
   const ctx=c.getContext('2d');ctx.clearRect(0,0,640,500);ctx.lineWidth=4;ctx.lineJoin=ctx.lineCap='round';ctx.strokeStyle='#382844';
   for(const line of lines){
     ctx.beginPath();ctx.moveTo(...line[0]);ctx.lineTo(line[0][0]+.1,line[0][1]);
     for(const [x,y] of line)ctx.lineTo(x,y);
     ctx.stroke();
   }
 }
 function setup(d){
   if(d.readInk)return;
   const c=d.querySelector('canvas'),lines=[],use=d.querySelector('#use82');
   use.checked=true;
   d.readInk=()=>({...Object.fromEntries(Object.keys(options).map(k=>[k,d.querySelector('#l82'+k).value])),lines});
   const update=()=>{use.checked=true;style(c.parentNode,d.readInk());paint(c,lines)};
   d.querySelectorAll('select').forEach(s=>s.onchange=update);
   d.erase=all=>{if(all)lines.length=0;else lines.pop();paint(c,lines)};
   let active=null,count=0;
   function draw(e){
     if(active!==e.pointerId)return;
     const rect=c.getBoundingClientRect(),x=Math.max(0,Math.min(640,Math.round((e.clientX-rect.left)*640/rect.width))),y=Math.max(0,Math.min(500,Math.round((e.clientY-rect.top)*500/rect.height)));
     const line=lines.at(-1),p=line.at(-1);
     if(p&&Math.hypot(p[0]-x,p[1]-y)<3)return;
     line.push([x,y]);paint(c,lines);
     if(++count>=3000){active=null;toast('Ink limit reached. You can still type below.')}
   }
   c.onpointerdown=e=>{
     if(active!==null||!e.isPrimary)return;
     count=lines.reduce((n,l)=>n+l.length,0);
     if(lines.length>=300||count>=3000)return toast('Ink limit reached. Undo a stroke or type below.');
     use.checked=true;c.setPointerCapture(e.pointerId);active=e.pointerId;lines.push([]);draw(e);
   };
   c.onpointermove=draw;c.onlostpointercapture=c.onpointercancel=c.onpointerup=e=>{if(e.pointerId===active)active=null};
   update();
 }
 document.addEventListener('toggle',e=>{if(e.target.id==='desk82'&&e.target.open)setup(e.target)},true);
 ACT.undo82=()=>$('#desk82').erase(false);
 ACT.clear82=()=>{if(confirm('Clear all handwriting?'))$('#desk82').erase(true)};
 ACT.loveWrite=()=>{ACT.handoffNew();const d=$('#desk82');if(d){d.open=true;setup(d)}};
 ACT.break82=el=>{const mail=el.parentNode;mail.classList.add('unsealed');el.disabled=true;const page=mail.querySelector('article');page.hidden=false;page.focus()};
 function open(h,audio){
   openSheet('<h2>From '+esc(nameOf(h.owner))+'</h2><div class="mail82" id="mail82"><button type="button" class="cover82" data-act="break82"><i>♥</i>Tap to break the seal</button><article hidden tabindex="-1">'+
     (h.letter.lines.length?'<canvas width="640" height="500" aria-label="Handwritten letter"></canvas>':'')+
     (h.body?'<p>'+esc(h.body)+'</p>':'')+(h.picture?'<img alt="Enclosed photo" src="'+esc(h.picture)+'">':'')+audio+
     (h.owner===ME.id?'':'<button class="btn ghost" data-act="loveWrite">Write one back</button>')+'</article></div>');
   const m=$('#mail82');style(m,h.letter);if(h.letter.lines.length)paint(m.querySelector('canvas'),h.letter.lines);
 }
 return {compose,open,read:()=>$('#use82')?.checked?$('#desk82').readInk():null};
})();

function warnDuplicates(path,body,data,me){
 const kind=path==='save'?body.kind:path==='bulk-shifts'?'shift':path==='bulk-groceries'?'gitem':'';
 if(!['event','shift','gitem','plan'].includes(kind))return;
 const rows=path==='save'?[body.item]:body.shifts||body.items||[];
 const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\p{P}\s]+/gu,' ').trim();
 function key(r){
   if(!r||r.done||['done','dropped','cancelled'].includes(r.status)||r.busy)return;
   switch(kind){
     case 'gitem':return JSON.stringify([r.list||'main',normalize(r.name)]);
     case 'plan':return JSON.stringify([r.date,r.part||'anytime',normalize(r.title)]);
     case 'event':return JSON.stringify([r.date,normalize(r.title),r.allDay?'day':[r.start,r.end]]);
     case 'shift':return JSON.stringify([r.scheduleFor||r.owner||body.scheduleFor||me.id,r.date,r.start?[r.start,r.end]:r.status]);
   }
 }
 const seen=new Map(),matches=new Set();
 for(const x of data[kind]||[]){const k=key(x);if(k)seen.set(k,[...(seen.get(k)||[]),x.id])}
 for(const r of rows){
   const k=key(r);if(!k)continue;
   if(seen.get(k)?.some(id=>!r.id||id!==r.id))matches.add([r.title||r.name||'Shift',r.date,r.start].filter(Boolean).join(' · '));
   seen.set(k,[...(seen.get(k)||[]),r.id]);
 }
 if(matches.size&&!confirm('Possible duplicate'+(matches.size>1?'s':'')+'\n'+[...matches].slice(0,4).join('\n')+'\n\nContinue saving anyway?'))throw Error('Save canceled. Review the matching entries.');
}
