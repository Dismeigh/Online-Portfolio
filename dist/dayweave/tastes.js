// DayWeaver "Weaver learns you": what you both seem to like, worked out on this phone from history it can already see:
// meals you cooked or ordered, recipe favorites, date-idea ratings, favorites and your own swipes, matches you both said
// yes to, and date plans you did or dropped. Nothing new is collected, stored or sent for this. The only thing saved is
// your own edits (hide a line, add a like or dislike, turn learning off) in your profile, which your partner's phone never
// receives. Your partner's private swipes never count: only matches you were both told about.
const DWTastes=(()=>{
 const HALF=60, WINDOW=240, LIMIT=12;
 const CATS={restaurant:'Restaurants',outdoor:'Outdoor dates',market:'Markets & shops',home:'Dates at home',entertainment:'Movies & fun',daytrip:'Day trips',special:'Special occasions'};
 const norm=s=>String(s||'').trim().toLowerCase().replace(/[_;]+/g,' ').replace(/\s+/g,' ').slice(0,40);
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
     const w=weight(m.date);if(!w)continue;
     const r=m.recipeId&&D.recipe.find(x=>x.id===m.recipeId);
     if(r){add('recipe:'+r.id,'food',r.name,w,'cooked');if(r.cuisine)add('cuisine:'+norm(r.cuisine),'food',cap(norm(r.cuisine)),w*.6,'cooked')}
     else if(['takeout','out'].includes(m.kind))add('dish:'+norm(m.name),'food',m.name,w*.7,m.kind==='out'?'ate out':'ordered');
     else if(m.kind!=='leftovers')add('dish:'+norm(m.name),'food',m.name,w*.8,'cooked');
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
   for(const r of D.eatround||[]){
     const w=weight(new Date(r.matchedAt||r.started||0).toISOString().slice(0,10));if(!w)continue;
     const won=r.match&&(r.deck||[]).find(x=>x.id===r.match);
     if(won){add('dish:'+norm(won.name),'food',won.name,1.5*w,'you both picked it');if(won.cuisine)add('cuisine:'+norm(won.cuisine.split(',')[0]),'food',cap(norm(won.cuisine.split(',')[0])),w,'you both picked it')}
     const mine=(r.swipes||{})[ME.id]||{};
     for(const place of r.deck||[]){
       const v=mine[place.id];if(!v||!place.cuisine||place.id===r.match)continue;
       const c=norm(place.cuisine.split(',')[0]);add('cuisine:'+c,'food',cap(c),(v==='yes'?.4:-.3)*w,v==='yes'?'you said yes':'you passed');
     }
   }
   return [...map.values()];
 }
 function learn(){
   const s=settings();if(s.off)return {off:true,likes:[],avoid:[],like:s.like||[],dislike:s.dislike||[]};
   const hide=new Set(s.hide||[]),all=raw().filter(x=>!hide.has(x.key));
   const likes=all.filter(x=>x.score>=1.2).sort((a,b)=>b.score-a.score).slice(0,LIMIT);
   const avoid=all.filter(x=>x.score<=-1.2).sort((a,b)=>a.score-b.score).slice(0,6);
   return {off:false,likes,avoid,like:s.like||[],dislike:s.dislike||[]};
 }
 function because(x){
   const [top,n]=Object.entries(x.why).sort((a,b)=>b[1]-a[1])[0]||[];
   if(!top)return '';
   if(top==='cooked')return n>1?'cooked '+n+' times lately':'cooked recently';
   if(top==='ordered'||top==='ate out')return n>1?top+' '+n+' times lately':top+' recently';
   return top;
 }
 // The same reason as a phrase that follows "Because…" on a suggestion.
 function sentence(x){
   const r=because(x),pn=PARTNER?.name||'';
   if(/^cooked /.test(r))return 'you’ve '+r.replace('cooked','cooked it');
   if(/^(ordered|ate out) /.test(r))return 'you’ve '+r.replace('ate out','eaten there').replace('ordered','ordered it');
   if(r==='your favorite'||(pn&&r===pn+'’s favorite')||r==='in your favorites')return 'it’s '+r;
   if(r==='you would go back')return 'you said you’d go back';
   if(pn&&r===pn+' would go back')return pn+' said they’d go back';
   if(r==='you’ve done it')return 'you’ve done it before and liked it';
   if(r==='you did it')return 'you did it recently';
   return r;
 }
 // Score one suggestion. kind: 'recipe' (a saved recipe) or 'idea' (a date idea).
 function score(item,kind,t){
   const s=settings();if(s.off)return {score:0,why:''};
   const keys=kind==='recipe'?['recipe:'+item.id,'cuisine:'+norm(item.cuisine),'dish:'+norm(item.name)]:['idea:'+item.id,'cat:'+item.category,'setting:'+item.setting];
   const hits=[...t.likes,...t.avoid].filter(x=>keys.includes(x.key));
   let total=hits.reduce((a,x)=>a+x.score,0),why=hits.sort((a,b)=>Math.abs(b.score)-Math.abs(a.score))[0];
   const text=norm([item.name,item.title,item.cuisine,item.category,...(item.tags||[])].join(' '));
   const liked=(s.like||[]).find(w=>text.includes(norm(w))),disliked=(s.dislike||[]).find(w=>text.includes(norm(w)));
   if(disliked)return {score:-6,why:''};
   if(liked)return {score:total+3,why:'you told Weaver you like '+liked};
   if(!why||why.score<=0)return {score:total,why:''};
   const label=why.key.startsWith('recipe:')||why.key.startsWith('idea:')?'':why.label;
   return {score:total,why:label?'you like '+label+' ('+because(why)+')':sentence(why)};
 }
 // A weighted random pick: favorites come up more often, but there's still variety, and anything you said you
 // dislike almost never does. Returns {item, why}.
 function pick(items,kind){
   if(!items.length)return null;
   const t=learn(),scored=items.map(item=>({item,...score(item,kind,t)}));
   const rest=scored.some(x=>x.score>-6);  // a "Don't" only comes up if everything left is one
   const weights=scored.map(x=>x.score<=-6&&rest?0:Math.exp(Math.max(-4,Math.min(4,x.score))*.4));
   let r=Math.random()*weights.reduce((a,b)=>a+b,0);
   for(let i=0;i<scored.length;i++){r-=weights[i];if(r<=0)return scored[i]}
   return scored.at(-1);
 }
 // What Weaver may be told as "my preferences" (only lines that rest on your own signals or shared household facts).
 function summary(){
   const t=learn();if(t.off)return '';
   const likes=[...t.like,...t.likes.filter(x=>x.mine).map(x=>x.label)].slice(0,10),avoid=[...t.dislike,...t.avoid.filter(x=>x.mine).map(x=>x.label)].slice(0,5);
   return [likes.length?'Likes: '+likes.join(', ')+'.':'',avoid.length?'Not into: '+avoid.join(', ')+'.':''].filter(Boolean).join(' ').slice(0,600);
 }
 async function saveTastes(next){
   const owner=ME;
   try{const r=await api('profile',{tastes:next});if(owner!==ME)return;ME.prefs=r.prefs;saveSnap();openSheet(sheet())}catch(x){toast(x.message)}
 }
 function sheet(){
   const t=learn(),s=settings();
   const line=x=>`<div class="li"><span class="grow"><span style="display:block;font-weight:600">${esc(x.label)}</span><span class="dim small">${esc(because(x))}</span></span><button type="button" class="tag" data-act="tasteHide" data-arg="${esc(x.key)}" aria-label="${x.score>0?'Not into '+esc(x.label):'Hide '+esc(x.label)}">${x.score>0?'Not into it':'Hide'}</button></div>`;
   const words=(list,act)=>list.map(w=>`<button type="button" class="chip" data-act="${act}" data-arg="${esc(w)}" aria-label="Remove ${esc(w)}">${esc(w)} ×</button>`).join('');
   const group=(label,rows)=>rows.length?`<p class="set-h" role="heading" aria-level="3">${label}</p><div class="glass card list" style="padding:4px 14px">${rows.join('')}</div>`:'';
   if(t.off)return `<h2>What Weaver has learned</h2><p class="dim small">Learning is off. Suggestions are picked at random, and nothing is learned.</p><button type="button" class="btn" data-act="tasteOn">Turn learning back on</button>`;
   const food=t.likes.filter(x=>x.area==='food'),dates=t.likes.filter(x=>x.area==='dates');
   return `<h2>What Weaver has learned</h2>
   <p class="dim small" style="margin-top:-6px">Worked out on this phone from what you’ve cooked, rated, favorited and said yes to. Nothing new is collected, and ${esc(PARTNER?.name||'your partner')} can’t see this page or your edits. Suggestions in What should we eat? and Date night use it.</p>
   ${food.length||dates.length?group('Food you keep coming back to',food.map(line))+group('Dates you enjoy',dates.map(line)):'<div class="glass card"><p class="small" style="margin:0">Nothing learned yet. Cook from your recipes, rate places and favorite date ideas, and this fills in over the next few weeks.</p></div>'}
   ${group('Not so much',t.avoid.map(line))}
   <p class="set-h" role="heading" aria-level="3">Tell Weaver yourself</p>
   <div class="glass card"><form data-act="tasteAdd" class="row" style="gap:8px"><input class="grow" style="min-width:0;width:0" id="tasteWord" maxlength="30" autocomplete="off" placeholder="e.g. spicy, sushi, hiking" aria-label="Something you like or don’t"><button class="btn" style="width:auto;padding:10px 14px" name="like" value="1">Like</button><button class="btn ghost" style="width:auto;padding:10px 14px" name="dislike" value="1">Don’t</button></form>
   ${t.like.length?`<p class="dim tiny" style="margin:10px 2px 4px">You like</p><div class="chips">${words(t.like,'tasteDropLike')}</div>`:''}${t.dislike.length?`<p class="dim tiny" style="margin:10px 2px 4px">You’d rather skip</p><div class="chips">${words(t.dislike,'tasteDropDislike')}</div>`:''}</div>
   <div class="btns" style="margin-top:14px">${(s.hide||[]).length?'<button type="button" class="btn ghost" data-act="tasteReset">Bring back hidden lines ('+s.hide.length+')</button>':''}<button type="button" class="btn ghost" data-act="tasteOff">Turn learning off</button></div>`;
 }
 function install(){
   ACT.tastesOpen=()=>{SHEET_LIVE=null;openSheet(sheet())};
   ACT.tasteHide=el=>{const s=settings();saveTastes({...s,hide:[...new Set([...(s.hide||[]),el.dataset.arg])].slice(-80)})};
   ACT.tasteReset=()=>saveTastes({...settings(),hide:[]});
   ACT.tasteOff=()=>saveTastes({...settings(),off:true});
   ACT.tasteOn=()=>saveTastes({...settings(),off:false});
   ACT.tasteDropLike=el=>{const s=settings();saveTastes({...s,like:(s.like||[]).filter(w=>w!==el.dataset.arg)})};
   ACT.tasteDropDislike=el=>{const s=settings();saveTastes({...s,dislike:(s.dislike||[]).filter(w=>w!==el.dataset.arg)})};
   ACT.tasteAdd=(form,e)=>{
     e.preventDefault();const w=$('#tasteWord').value.trim().slice(0,30);if(!w)return;
     const s=settings(),bad=e.submitter?.name==='dislike',drop=x=>(x||[]).filter(v=>norm(v)!==norm(w));
     saveTastes({...s,like:bad?drop(s.like):[...drop(s.like),w].slice(-20),dislike:bad?[...drop(s.dislike),w].slice(-20):drop(s.dislike)});
   };
 }
 return {install,learn,pick,score,summary,because};
})();
DWTastes.install();
