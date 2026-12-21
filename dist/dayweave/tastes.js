// DayWeaver "Weaver learns you": what you both seem to like, worked out on this phone from history it can already see:
// meals you cooked or ordered, recipe favorites, date-idea ratings, favorites and your own swipes, matches you both said
// yes to, and date plans you did or dropped. Nothing new is collected, stored or sent for this. The only thing saved is
// your own edits (hide a line, add a like or dislike, turn learning off) in your profile, which your partner's phone never
// receives. Your partner's private swipes never count: only matches you were both told about.
const DWTastes=(()=>{
 const HALF=60, WINDOW=240, LIMIT=12;
 const CATS={restaurant:'Restaurants',outdoor:'Outdoor dates',market:'Markets & shops',home:'Dates at home',entertainment:'Movies & fun',daytrip:'Day trips',special:'Special occasions'};
 const norm=s=>String(s||'').trim().toLowerCase().replace(/[_;]+/g,' ').replace(/\s+/g,' ').slice(0,120);
 const levels={like:'Love it',avoid:'Prefer to avoid',dislike:'Never suggest'};
 const cap=s=>s.replace(/(^|\s)\S/g,c=>c.toUpperCase());
 const settings=()=>ME?.prefs?.tastes||{};
 function age(iso){const t=todayIso();if(!iso||iso>t)return -1;return (Date.parse(t)-Date.parse(iso))/864e5}
 const weight=iso=>{const a=age(iso);return a<0||a>WINDOW?0:Math.pow(.5,a/HALF)};

 // Returns every learned line: {key, area, label, score, why:{reason:count}, mine:boolean}. `mine` marks lines that rest
 // only on your own signals or on household facts you both see, so they can go to Weaver as "my preferences".
 function raw(){
   const map=new Map(),me=ME.id,pid=PARTNER?.id,pn=PARTNER?.name||'Your partner';
   const add=(key,area,label,score,why,mine=true)=>{
     if(!label||!score)return;
     const x=map.get(key)||{key,area,label,score:0,why:{},mine:true};
     x.score+=score;x.why[why]=(x.why[why]||0)+1;x.mine=x.mine&&mine;map.set(key,x);
   };
   for(const m of D.meal){
     // A meal teaches once it has happened: marked "We had it", or simply in the past, unless marked "We skipped it".
     if(m.skipped||!(m.done||m.date<todayIso())||!Array.isArray(m.who)||!m.who.includes(me))continue;
     const shared=pid&&m.who.includes(pid);
     const reason=verb=>shared?'together: '+verb:verb;
     const w=weight(m.date);if(!w)continue;
     const r=m.recipeId&&D.recipe.find(x=>x.id===m.recipeId);
     if(r){add('recipe:'+r.id,'food',r.name,w,reason('cooked'));if(r.cuisine)add('cuisine:'+norm(r.cuisine),'food',cap(norm(r.cuisine)),w*.6,reason('cooked'))}
     else if(['takeout','out'].includes(m.kind))add('dish:'+norm(m.name),'food',m.name,w*.7,reason(m.kind==='out'?'ate out':'ordered'));
     else if(m.kind!=='leftovers')add('dish:'+norm(m.name),'food',m.name,w*.8,reason('cooked'));
   }
   for(const r of D.recipe){
     const f=r.favs||[];
     if(f.includes(me))add('recipe:'+r.id,'food',r.name,2,'your favorite');
     if(pid&&f.includes(pid))add('recipe:'+r.id,'food',r.name,2,pn+'’s favorite',false);
     if(f.length&&r.cuisine)add('cuisine:'+norm(r.cuisine),'food',cap(norm(r.cuisine)),.8,'in your favorites',!(pid&&f.includes(pid)&&!f.includes(me)));
   }
   for(const i of D.dateidea){
     const cat=CATS[i.category]?i.category:'',lab=CATS[cat];
     for(const [u,v] of Object.entries(i.ratings||{})){
       const mine=u===me;if(!mine&&u!==pid)continue;
       const sc=v==='yes'?2:v==='no'?-2:0;if(!sc)continue;
       const why=(mine?'you':pn)+(sc>0?' would go back':' wouldn’t go back');
       add('idea:'+i.id,'dates',i.title,sc,why,mine);if(cat)add('cat:'+cat,'dates',lab,sc*.4,why,mine);
     }
     if((i.favs||[]).includes(me)){add('idea:'+i.id,'dates',i.title,1.5,'your favorite');if(cat)add('cat:'+cat,'dates',lab,.5,'your favorite')}
     if(pid&&(i.favs||[]).includes(pid))add('idea:'+i.id,'dates',i.title,1.5,pn+'’s favorite',false);
     const sw=i.swipes||{};
     if(sw[me]==='yes'&&pid&&sw[pid]==='yes'){add('idea:'+i.id,'dates',i.title,2,'you both said yes');if(cat)add('cat:'+cat,'dates',lab,.6,'you both said yes')}
     else if(sw[me]==='yes'){add('idea:'+i.id,'dates',i.title,.8,'you said yes');if(cat)add('cat:'+cat,'dates',lab,.3,'you said yes')}
     else if(sw[me]==='no'){add('idea:'+i.id,'dates',i.title,-1,'you passed');if(cat)add('cat:'+cat,'dates',lab,-.3,'you passed')}
     if(i.done){add('idea:'+i.id,'dates',i.title,Math.min(3,i.done)*.8,'you’ve done it');if(cat)add('cat:'+cat,'dates',lab,Math.min(3,i.done)*.4,'you’ve done it')}
     if(i.setting&&(i.done||sw[me]==='yes'))add('setting:'+i.setting,'dates',i.setting==='outdoor'?'Being outdoors':'Staying in',.5,'dates you chose');
   }
   for(const p of D.plan||[]){
     const w=weight(p.doneOn||p.date);if(!w||p.status==='open')continue;
     const i=p.ideaId&&D.dateidea.find(x=>x.id===p.ideaId),cat=i&&CATS[i.category]?i.category:'';
     const sc=p.status==='done'?w:-.6*w,why=p.status==='done'?'you did it':'you dropped it';
     if(i)add('idea:'+i.id,'dates',i.title,sc,why);if(cat)add('cat:'+cat,'dates',CATS[cat],sc*.5,why);
   }
   for(const x of ME.prefs?.dining||[]){
     const w=weight(new Date(x.at).toISOString().slice(0,10));
     const score=(x.again==='yes'?2:x.again==='no'?-2:0)+(x.food+x.value-6)/4;
     if(!w||!score)continue;
     for(const i of D.dateidea)if(i.category==='restaurant'&&norm(i.title)===norm(x.name))add('idea:'+i.id,'dates',i.title,score*w,'your visit rating');
     if(x.cuisine)add('cuisine:'+norm(x.cuisine.split(',')[0]),'food',cap(norm(x.cuisine.split(',')[0])),score*w*.7,'your visit rating');
   }
   // Date night votes you finished (kept in your own profile when a vote ends in a match)
   const open=new Set((D.eatround||[]).map(r=>r.id));
   for(const h of ME.prefs?.doHistory||[]){
     if(open.has(h.round))continue;  // still on the phone: counted below
     const w=weight(new Date(h.at).toISOString().slice(0,10));if(!w)continue;
     if(h.match)add(h.match[0],'dates',h.match[1],1.5*w,'you both picked it');
     for(const [k,label,v] of h.votes||[])add(k,'dates',label,(v==='love'?.8:v==='yes'?.4:-.3)*w,v==='love'?'you loved it in a vote':v==='yes'?'you said yes':'you passed');
   }
   for(const r of D.eatround||[]){
     const w=weight(new Date(r.matchedAt||r.started||0).toISOString().slice(0,10));if(!w)continue;
     if(r.mode==='do'){  // "What should we do?": kinds of places (going out) and ideas (staying in) you vote for
       const mine=(r.swipes||{})[me]||{};
       for(const c of r.deck||[]){
         const key=c.ideaId?'idea:'+c.ideaId:c.spot?'spot:'+c.spot:'';if(!key)continue;
         const label=c.ideaId?c.name:c.label,v=mine[c.id];
         if(c.id===r.match)add(key,'dates',label,1.5*w,'you both picked it');
         else if(v==='love'||v==='yes')add(key,'dates',label,(v==='love'?.8:.4)*w,v==='love'?'you loved it in a vote':'you said yes');
         else if(v==='no')add(key,'dates',label,-.3*w,'you passed');
       }
       continue;
     }
     const won=r.match&&(r.deck||[]).find(x=>x.id===r.match);
     if(won&&!r.ballot){add('dish:'+norm(won.name),'food',won.name,1.5*w,'you both picked it');if(won.cuisine)add('cuisine:'+norm(won.cuisine.split(',')[0]),'food',cap(norm(won.cuisine.split(',')[0])),w,'you both picked it')}
     const mine=(r.swipes||{})[ME.id]||{};
     for(const place of r.deck||[]){
       const v=mine[place.id];if(!v||v==='maybe'||!place.cuisine||place.id===r.match)continue;
       const c=norm(place.cuisine.split(',')[0]);add('cuisine:'+c,'food',cap(c),(v==='love'?.8:v==='yes'?.4:-.3)*w,v==='yes'||v==='love'?'you said yes':'you passed');
     }
   }
   return [...map.values()];
 }
 function learn(){
   const s=settings();if(s.off)return {off:true,likes:[],avoid:[],like:s.like||[],dislike:s.dislike||[]};
   const hide=new Set(s.hide||[]),all=raw().filter(x=>!hide.has(x.key));
   const rejected=[...(s.avoid||[]),...(s.dislike||[])].map(norm);
   const likes=all.filter(x=>x.score>=1.2&&!rejected.includes(norm(x.label))).sort((a,b)=>b.score-a.score).slice(0,LIMIT);
   const avoid=all.filter(x=>x.score<=-1.2).sort((a,b)=>a.score-b.score).slice(0,6);
   return {off:false,likes,avoid,like:s.like||[],dislike:s.dislike||[]};
 }
 function because(x){
   const [top,n]=Object.entries(x.why).sort((a,b)=>b[1]-a[1])[0]||[];
   if(!top)return '';
   if(top.startsWith('together: '))return top.slice(10)+' together '+(n>1?n+' times lately':'recently');
   if(top==='cooked')return n>1?'cooked '+n+' times lately':'cooked recently';
   if(top==='ordered'||top==='ate out')return n>1?top+' '+n+' times lately':top+' recently';
   return top;
 }
 // The same reason as a phrase that follows "Because…" on a suggestion.
 function sentence(x){
   const r=because(x),pn=PARTNER?.name||'';
   if(r.includes(' together '))return 'you both '+r;
   if(/^cooked /.test(r))return 'you’ve '+r.replace('cooked','cooked it');
   if(/^(ordered|ate out) /.test(r))return 'you’ve '+r.replace('ate out','eaten there').replace('ordered','ordered it');
   if(r==='your favorite'||(pn&&r===pn+'’s favorite')||r==='in your favorites')return 'it’s '+r;
   if(r==='you would go back')return 'you said you’d go back';
   if(pn&&r===pn+' would go back')return pn+' said they’d go back';
   if(r==='you’ve done it')return 'you’ve done it before and liked it';
   if(r==='you did it')return 'you did it recently';
   return r;
 }
 // Old “Don’t” values remain hard exclusions even with learning disabled.
 function preference(item){
   const s=settings();
   const fields=[item.name,item.title,item.cuisine,item.category,CATS[item.category],item.setting,
     item.setting==='outdoor'?'Being outdoors':item.setting==='indoor'?'Staying in':'',
     ...(item.tags||[]),...(item.ingredients||[]).map(i=>typeof i==='string'?i:i?.name)];
   const text=fields.filter(Boolean).map(x=>String(x).toLowerCase().replace(/[_;]+/g,' ').replace(/\s+/g,' '));
   for(const level of ['dislike','avoid','like']){
     const word=(s[level]||[]).find(w=>text.some(v=>v.includes(norm(w))));
     if(word)return {level,word};
   }
   return {};
 }
 function eligible(item){return preference(item).level!=='dislike'}
 function score(item,kind,t){
   const {level,word}=preference(item);
   if(level==='dislike')return {score:-Infinity,why:'',excluded:true};
   if(level==='avoid')return {score:-5,why:'',avoid:true};
   if(settings().off&&!level)return {score:0,why:''};
   const keys=kind==='recipe'?['recipe:'+item.id,'cuisine:'+norm(item.cuisine),'dish:'+norm(item.name)]:kind==='spot'?['spot:'+item.spot,'idea:'+item.ideaId]:['idea:'+item.id,'cat:'+item.category,'setting:'+item.setting];
   const hits=[...t.likes,...t.avoid].filter(x=>keys.includes(x.key));
   let total=hits.reduce((a,x)=>a+x.score,0),why=hits.sort((a,b)=>Math.abs(b.score)-Math.abs(a.score))[0];
   if(level==='like')return {score:total+3,why:'you told Weaver you like '+word};
   if(!why||why.score<=0)return {score:total,why:''};
   const label=why.key.startsWith('recipe:')||why.key.startsWith('idea:')?'':why.label;
   return {score:total,why:label?'you like '+label+' ('+because(why)+')':sentence(why)};
 }
 // Never fall back to an excluded choice, even when the filtered pool is empty.
 function pick(items,kind){
   const t=learn(),scored=items.map(item=>({item,...score(item,kind,t)})).filter(x=>!x.excluded);
   if(!scored.length)return null;
   const weights=scored.map(x=>x.avoid ? 0.08 : Math.exp(Math.max(-4,Math.min(4,x.score))*.4));
   let r=Math.random()*weights.reduce((a,b)=>a+b,0);
   for(let i=0;i<scored.length;i++){r-=weights[i];if(r<0)return scored[i]}
   return scored.at(-1);
 }
 // What Weaver may be told as "my preferences" (only lines that rest on your own signals or shared household facts).
 function summary(){
   const t=learn();if(t.off)return '';
   const s=settings(),never=s.dislike||[],soft=s.avoid||[];
   const likes=[...t.like,...t.likes.filter(x=>x.mine).map(x=>x.label)].filter(label=>!preference({name:label}).level||preference({name:label}).level==='like').slice(0,10);
   const avoid=[...soft,...t.avoid.filter(x=>x.mine).map(x=>x.label)].slice(0,5);
   return [never.length?'Never suggest: '+never.join(', ')+'.':'',avoid.length?'Prefer to avoid: '+avoid.join(', ')+'.':'',likes.length?'Likes: '+likes.join(', ')+'.':''].filter(Boolean).join(' ').slice(0,600);
 }
 async function saveTastes(next){
   const owner=ME;
   try{const r=await api('profile',{tastes:next});if(owner!==ME)return;ME.prefs=r.prefs;saveSnap();openSheet(sheet())}catch(x){toast(x.message)}
 }
 function sheet(){
   const t=learn(),s=settings();
   const line=x=>`<div style="padding:12px 0;overflow-wrap:anywhere"><strong>${esc(x.label)}</strong><div class="dim small">${esc(because(x))}</div>
     <div class="chips" style="flex-wrap:wrap;margin-top:7px"><button type="button" class="chip" data-act="tasteHide" data-arg="${esc(x.key)}">Forget this</button>
     ${x.score>0?`<button type="button" class="chip" data-act="tasteReject" data-arg="${esc(x.label)}">I don’t like this</button>`:''}</div></div>`;
   const group=(label,rows)=>rows.length?`<p class="set-h" role="heading" aria-level="3">${label}</p><div class="glass card list" style="padding:4px 14px">${rows.join('')}</div>`:'';
   const food=t.likes.filter(x=>x.area==='food'),dates=t.likes.filter(x=>x.area==='dates');
   return `<h2>What Weaver has learned</h2>
   <p class="dim small" style="margin-top:-6px">${t.off?'Learning is off. Local picks still respect your manual choices.':`Based on completed meals you were part of, favorites, and date activity. Your edits are private. Forget this hides a learned line. I don’t like this adds it to Prefer to avoid.`}</p>
   ${t.off?'':`
   ${food.length||dates.length?group('Food you keep coming back to',food.map(line))+group('Dates you enjoy',dates.map(line)):'<div class="glass card"><p class="small" style="margin:0">Nothing learned yet. Cook from your recipes, rate places and favorite date ideas, and this fills in over the next few weeks.</p></div>'}
   ${group('Not so much',t.avoid.map(line))}`}
   <p class="set-h" role="heading" aria-level="3">Tell Weaver yourself</p>
   <div class="glass card"><form data-act="tasteAdd">
   <input id="tasteWord" maxlength="120" required autocomplete="off" placeholder="e.g. sushi, mushrooms, hiking" aria-label="Food or activity">
   <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><select id="tasteLevel" class="grow" style="min-width:0;width:auto" aria-label="Preference">${Object.entries(levels).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><button class="btn" style="width:auto">Save</button></div></form>
   <p class="dim tiny">Prefer to avoid makes a pick less likely. Never suggest removes matches from local recipe and date picks, including listed ingredients. Save the same term again to change its level.</p>
   ${Object.entries(levels).map(([k,v])=>s[k]?.length?`<p class="small">${v}</p><div class="chips" style="flex-wrap:wrap">${s[k].map(w=>`<button type="button" class="chip" style="max-width:100%;white-space:normal;overflow-wrap:anywhere" data-act="tasteDrop" data-level="${k}" data-arg="${esc(w)}" aria-label="Remove ${esc(w)}">${esc(w)} ×</button>`).join('')}</div>`:'').join('')}</div>
   <div class="btns" style="margin-top:14px">${(s.hide||[]).length?'<button type="button" class="btn ghost" data-act="tasteReset">Restore forgotten lines ('+s.hide.length+')</button>':''}<button type="button" class="btn ghost" data-act="${t.off?'tasteOn':'tasteOff'}">Turn learning ${t.off?'on':'off'}</button></div>`;
 }
 function setPreference(w,level){
   w=w.trim();if(!w||!Object.hasOwn(levels,level))return;
   const next={...settings()};
   for(const k of Object.keys(levels))next[k]=(next[k]||[]).filter(v=>norm(v)!==norm(w));
   if(next[level].length>=20)return toast('Remove a preference before adding another.');
   next[level].push(w);
   return saveTastes(next);
 }
 function install(){
   ACT.tastesOpen=()=>{SHEET_LIVE=null;openSheet(sheet())};
   ACT.tasteHide=el=>{const s=settings();return saveTastes({...s,hide:[...new Set([...(s.hide||[]),el.dataset.arg])].slice(-80)})};
   ACT.tasteReset=()=>saveTastes({...settings(),hide:[]});
   ACT.tasteOff=()=>saveTastes({...settings(),off:true});
   ACT.tasteOn=()=>saveTastes({...settings(),off:false});
   ACT.tasteReject=el=>setPreference(el.dataset.arg,'avoid');
   ACT.tasteDrop=el=>{
     const {level,arg}=el.dataset,s=settings();
     if(Object.hasOwn(levels,level))return saveTastes({...s,[level]:(s[level]||[]).filter(v=>v!==arg)});
   };
   ACT.tasteAdd=(form,e)=>{e.preventDefault();return setPreference($('#tasteWord').value,$('#tasteLevel').value)};
 }
  // What to lean an activity vote toward, from your own choices: kinds of places, or ids of ideas for staying in.
 function lean(where){
   const t=learn();if(t.off)return [];
   if(where==='out')return t.likes.filter(x=>x.mine&&x.key.startsWith('spot:')).map(x=>x.key.slice(5)).slice(0,8);
   return D.dateidea.filter(i=>where==='fav'||i.category==='home').map(i=>({id:i.id,...score(i,'idea',t)})).filter(x=>!x.excluded).sort((a,b)=>b.score-a.score).map(x=>x.id).slice(0,40);
 }
 return {install,learn,eligible,pick,score,summary,because,lean};
})();
DWTastes.install();
