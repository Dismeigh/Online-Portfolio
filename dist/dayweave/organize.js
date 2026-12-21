'use strict';
// Each destination links to the existing editor, including its permissions and live updates.
const Organize=(()=>{
 const tabs={
   lists:['Organize','list'],us:['Us','users'],openMeals:['Meals','utensils'],
   openGroceries:['Groceries','cart'],openChores:['Tasks','check'],storyHub:['Our Story','heart'],scheduleHub:['Schedules','briefcase']
 };
 function dock(){
   const pair=ME?.prefs?.dock;
   const ids=pair?.length===2&&pair.every(k=>Object.hasOwn(tabs,k))?pair:['lists','us'];
   return NAV.slice(0,3).concat(ids.map(k=>[k,...tabs[k]]));
 }
 const storeKey=k=>'dw-layout:'+ME.id+':'+k;
 function get(k){try{return localStorage.getItem(storeKey(k))||''}catch{return ''}}
 function put(k,v){try{localStorage.setItem(storeKey(k),v)}catch{}}
 const button=(act,title,arg='',icon='chev')=>`<button type="button" data-act="${act}" data-arg="${esc(arg)}">${ico(icon)}<span class="grow">${esc(title)}</span>${icon==='chev'?'':ico('chev')}</button>`;
 const links=rows=>'<div class="list glass card dw-links">'+rows.map(r=>button(...r)).join('')+'</div>';
 const sheet=(name,html)=>{SHEET_LIVE=null;openSheet('<h2>'+esc(name)+'</h2>'+html)};
 const tools={
   dinnerHub:['Decide Dinner',['openRandom','Pick a recipe'],['eatOpen','Vote on nearby restaurants'],['duelOpen','Cook or go out?'],['openMeals','Meal plan & suggestions']],
   kitchenHub:['Kitchen Inventory',['openInv','Pantry','pantry'],['openLeftovers','Leftovers'],['openScan','Scan fridge or pantry']],
   choresHub:['Household Tasks',['openChores','Tasks & chores'],['openRoutines','Routines'],['favors','Household requests']],
   scheduleHub:['Schedule Manager',['shiftNew','Add a shift'],['bulkOpen','Enter several shifts'],['importShots','Import screenshots'],['dwReview','Schedule review'],['dwResolve','Resolve conflicts'],['dwRollback','Import history & rollback']],
   littleHub:['Little Things',['little','Hugs, surprises & love jar'],['handoffNew','Note for later'],['loveWrite','Love letter'],['pulse','Send a pulse']],
   storyHub:['Our Story',['openMemories','Memories & milestones'],['scrapbook','Scrapbook'],['openYear','Year in Weave']],
   helpHub:['Help & support',['openAssist','Ask DayWeaver'],['dwIdeas','Suggestion box'],['dwAbout','About & release notes']]
 };
 for(const [key,[title,...rows]] of Object.entries(tools)){
   ACT[key]=()=>sheet(title,(key==='storyHub'?storyCard():'')+links(rows.map(([a,n,v])=>[a,n,a==='shiftNew'?todayIso():v])));
 }
 ACT.checkHub=()=>live(()=>openSheet('<h2>Daily Check-in</h2>'+nowCard()));
 ACT.moreHub=()=>sheet('More',links([['go','Home','home','home'],['go','Calendar','calendar','calendar'],['go','Organize','lists','list'],['go','Us','us','heart'],['dockEdit','Customize navigation','','palette'],['sectionEdit','Arrange sections','','list']])+links([
   ['sheet','My profile','profile','user'],['sheet','Household','household','home2'],['sheet','Appearance & themes','appearance','palette'],['cinema','Cinematic mode','','images'],['dwStudio','Personalize','','palette'],['editDashboard','Dashboard layout','','list'],['quickEdit','Quick access','','sparkles'],['dailyBrief','Daily briefing','','sparkles'],['openSync','Sync & offline','','check'],['openNotifySettings','Notifications','','bell'],['dwPrivacy','Privacy','','lock'],['sheet','Security & devices','security','shield'],['dwUpdates','Update Center','','download'],['helpHub','Help & support','','note'],['go','All settings','settings','user']
 ]));
 ACT.dockEdit=()=>{
   const selected=dock().slice(-2);
   sheet('Customize navigation',`<form data-act="dockSave"><p class="dim small">Home, Calendar and Create stay in place. Find every section in More.</p>${selected.map(([v],i)=>`<label class="field">Position ${i+4}<select name="slot">${Object.entries(tabs).map(([k,[n]])=>`<option value="${k}" ${v===k?'selected':''}>${n}</option>`).join('')}</select></label>`).join('')}<button class="btn">Save navigation</button></form>`);
 };
 ACT.dockSave=async(form,e)=>{
   e.preventDefault();const pair=new FormData(form).getAll('slot'),owner=ME;
   if(pair[0]===pair[1])return toast('Choose two different destinations');
   try{const result=await api('profile',{dock:pair});if(owner!==ME)return;ME.prefs=result.prefs;saveSnap();drawDock();closeSheet();toast('Navigation saved')}catch(x){toast(x.message)}
 };
 function sectionRows(us){
   const today=todayIso(),left=D.gitem.filter(i=>!i.done).length,due=openTasks(x=>x.due&&x.due<=today&&!x.petId).length;
   const rows=us?[
     ['Our Story','images',D.memory.length+' memories · Milestones & scrapbook',[['storyHub','Open our story'],['memoryNew','Add a memory']]],
     ['Date Nights','heart','Dates, restaurants & activities',[['openDates','Date nights & ideas'],['openDraft','Date Night Draft'],['openActivities','Activities'],['openTonight','Tonight'],['openSpots','Places nearby'],['openRestaurants','Saved restaurants'],['dinnerHub','Decide Dinner']]],
     ['Connection','users','Mood, energy, questions & letters',[['checkHub','Daily Check-in'],['littleHub','Little Things'],['openQA','Daily questions'],['qaPool','Add a question']]],
     ['Adventures','plane',D.travel.length+' trips · Bucket list',[['openTrips','Trips & packing'],['openBucket','Bucket list']]],
     ['Something Special','gift','Surprises & wishlists',[['openSurprise','Surprise Mode'],['surpriseNew','Plan a surprise'],['openWish','Wishlist']]],
     ['Planning Together','calendar','Free time, decisions & countdowns',[['openRadar','Shared availability'],['openWeave','Weekly Weave'],['dwOffers','Plan together'],['dwRoom','Decision room'],['dwWatches','Tell me when'],['openCountdowns','Countdowns'],['planNew','Loose plan']]]
   ]:[
     ['Kitchen','utensils',D.recipe.length+' recipes · Meals & inventory',[['openMeals','Meal planning'],['openRecipes','Recipes'],['dinnerHub','Decide Dinner'],['kitchenHub','Kitchen Inventory']]],
     ['Shopping','cart',left?left+' grocery items left':'Grocery list is clear',[['openGroceries','Groceries'],['openShop','Start shopping mode'],['openInv','Household supplies','home']]],
     ['Household','home2',due?due+' tasks due or overdue':'Routines, requests & supplies',[['choresHub','Household Tasks'],['openInv','Supplies & storage','home']]],
     ['Care & Maintenance','paw',D.pet.length+' pets · '+D.vehicle.length+' vehicles',[['openPets','Pet care & vet visits'],['openGarage','Garage & maintenance']]],
     ['Notes & Tasks','note',D.note.filter(n=>!n.archived).length+' notes · Tasks & reminders',[['openNotes','Shared & private notes'],['openChores','Tasks & reminders'],['planNew','Loose plan'],['dwWatches','Tell me when']]]
   ];
   const order=get(us?'usOrder':'listOrder').split(',').filter(Boolean);
   const ids=[...new Set([...order,...rows.map((_,i)=>String(i))])].filter(i=>/^[0-9]$/.test(i)&&rows[i]);
   return ids.map(i=>[i,...rows[i]]);
 }
 ACT.sectionEdit=()=>{
   const controls=us=>'<h3>'+(us?'Us':'Organize')+'</h3><div class="glass card">'+sectionRows(us).map(([id,name],i,list)=>
     '<div class="row"><b class="grow">'+esc(name)+'</b>'+[-1,1].map(delta=>`<button class="iconbtn" aria-label="Move ${name} ${delta<0?'up':'down'}" data-act="sectionMove" data-arg="${Number(us)}|${id}|${delta}" ${list[i+delta]?'':'disabled'}>${delta<0?'↑':'↓'}</button>`).join('')+'</div>').join('')+'</div>';
   sheet('Arrange sections','<p class="small dim">Changes are saved on this device.</p>'+controls(false)+controls(true)+'<button class="btn ghost" data-act="sectionReset">Restore original order</button>');
 };
 function refreshSections(){
   const y=$('#sheet').scrollTop;
   if(['lists','us'].includes(VIEW))patchPartnerView();
   ACT.sectionEdit();$('#sheet').scrollTop=y;
 }
 ACT.sectionMove=el=>{
   const [group,id,d]=el.dataset.arg.split('|'),us=group==='1',ids=sectionRows(us).map(row=>row[0]);
   const i=ids.indexOf(id),j=i+Number(d);
   if(i<0||!ids[j])return;
   [ids[i],ids[j]]=[ids[j],ids[i]];put(us?'usOrder':'listOrder',ids.join(','));refreshSections();
 };
 ACT.sectionReset=()=>{put('usOrder','');put('listOrder','');refreshSections()};
 function groups(us){
   const a=annivInfo(),rows=sectionRows(us);
   return topBar(us?'Us':'Organize')+(us?`<button class="glass card dw-together" data-act="storyHub">${ico('heart')}<span>${a?'Together for '+esc(a.together):'Our Story'}<small>${a?(a.days?'Anniversary in '+a.days+' days':'Happy anniversary!'):'Memories & milestones'}</small></span></button>`:'')+
     rows.map(([i,name,icon,sub,items])=>`<details class="glass dw-group" name="sections" id="group-${i}"><summary>${ico(icon)}<span>${name}<small>${esc(sub)}</small></span></summary>${links(items)}</details>`).join('');
 }
 function create(date){
   const d=date||isoAdd(todayIso(),VIEW==='home'?DAY:0);
   const basics=[['shiftNew','Work shift',d,'briefcase'],['eventNew','Event',d,'calendar'],['newMeal','Meal',d,'utensils'],['newGrocery','Grocery item','','cart'],['taskNew','Task',JSON.stringify({due:d}),'check'],['noteNew','Note','','note']];
   const sections=[
     ['Schedule & planning',[['bulkOpen','Several shifts'],['planNew','Loose plan',JSON.stringify({date:d})],['sleepEdit','Sleep planner',d],['sleepNap','Schedule a nap',d],['lateOpen','I’m running late']]],
     ['Kitchen & shopping',[['recipeNew','Recipe'],['leftNew','Leftovers'],['invNew','Inventory item'],['openMeals','Meal suggestion',d]]],
     ['Household & pets',[['routineNew','Routine'],['taskNew','Pet-care task',JSON.stringify({category:'pet',due:d})],['logService','Vehicle maintenance'],['favorNew','Household request']]],
     ['Relationship & memories',[['dateNew','Date night'],['ideaNew','Date idea'],['memoryNew','Memory'],['countdownNew','Countdown'],['wishNew','Wishlist item'],['bucketNew','Bucket list item'],['tripNew','Trip'],['surpriseNew','Surprise'],['openSurprise','Private surprise'],['handoffNew','Note for later'],['pulse','Send a pulse'],['qaPool','Add a question']]],
     ['Import & scan',[['importShots','Shifts from screenshot'],['openShare','Share or paste'],['openScan','Scan fridge or pantry'],['recipeSnap','Recipe from link or photo']]]
   ];
   if(VIEW==='lists')basics.push(...basics.splice(0,2));
   if(VIEW==='us')sections.unshift(sections.splice(3,1)[0]);
   sheet('Create',`<button class="btn" data-act="dwText">Quick entry</button><p class="small dim">Type or dictate a shift, meal or plan.</p><h3>${esc(longDate(d))}</h3><div class="dw-create">${basics.map(r=>button(...r)).join('')}</div>`+sections.map(([title,items])=>`<details class="dw-fold" name="create-group"><summary>${title}</summary>${links(items)}</details>`).join(''));
 }
 ACT.newMeal=el=>{
   const d=el.dataset.arg;
   const slot=['dinner','lunch','breakfast'].find(k=>!mealsOn(d).some(m=>m.slot===k));
   openSheet(mealForm(null,d,slot||'dinner'));
 };
 ACT.newGrocery=()=>{ACT.openGroceries();$('#gN')?.focus()};
 ACT.createDay=el=>create(el.dataset.arg);
 ACT.pickDay=()=>sheet('Choose a day',`<form data-act="dayJump"><input aria-label="Date" type="date" id="homeDate" required min="1900-01-01" max="2100-12-31" value="${isoAdd(todayIso(),DAY)}"><button class="btn">Show day</button></form>`);
 ACT.dayJump=async(el,e)=>{
   e.preventDefault();const d=$('#homeDate').value,owner=ME;
   try{await ensureRange(d);if(ME!==owner)return;if(!RANGE||d<RANGE.from||d>RANGE.to)return toast('Connect to load this date');DAY=daysTo(d);closeSheet();show('home')}catch(x){toast(x.message)}
 };
 ACT.calMore=()=>sheet('Calendar tools',links([['scheduleHub','Schedule Manager'],['openRadar','Shared availability'],['openWeave','Weekly Weave'],['sleepEdit','Sleep planner',todayIso()],['openCalSub','Calendar subscriptions']]));
 ACT.calFilters=()=>sheet('Show on calendar',links([['me',ME.name],...(PARTNER?[['partner',PARTNER.name]]:[]),['events','Events & plans'],['meals','Meals']].map(([k,v])=>['calFilter',v,k,CALF[k]?'check':'plus'])));
 let hold,block,x,y;
 document.addEventListener('pointerdown',e=>{
   const el=e.target.closest('.cal [data-act="dayOpen"]');if(!el||e.button!==0)return;
   clearTimeout(hold);block=null;x=e.clientX;y=e.clientY;
   hold=setTimeout(()=>{block=el;create(el.dataset.arg)},530);
 });
 document.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)clearTimeout(hold)},true);
 for(const name of ['pointerup','pointercancel','scroll'])document.addEventListener(name,()=>clearTimeout(hold),true);
 document.addEventListener('contextmenu',e=>{if(e.target.closest('.cal [data-act="dayOpen"]'))e.preventDefault()});
 document.addEventListener('click',e=>{if(block&&block.contains(e.target)){e.preventDefault();e.stopImmediatePropagation()}block=null},true);
 function sortBar(key,opts,filters=[]){
   const buttons=(type,options)=>options.map(([id,n],i)=>`<button class="chip ${(get(type+key)||options[0][0])===id?'on':''}" data-act="orderList" data-arg="${key}|${type}|${id}">${n}</button>`).join('');
   return `<details class="dw-fold" id="sort-${key}"><summary>Sort & filter${get('filter'+key)&&get('filter'+key)!=='all'?' · filtered':''}</summary><div class="chips">${buttons('sort',opts)}</div><div class="chips">${buttons('filter',filters)}</div></details>`;
 }
 const sorts=[['az','A–Z'],['updated','Recently updated'],['created','Recently added']];
 const owners=[['all','Everyone'],['mine','Mine'],['partner','Partner'],['shared','Shared']];
 function sort(key,items){
   const order=get('sort'+key),filter=get('filter'+key);
   const selected=items.filter(x=>{
     const who=x.assigned||x.who;
     if(filter==='mine')return who===ME.id;
     if(filter==='partner')return !!PARTNER&&who===PARTNER.id;
     if(filter==='shared')return !who||['both','either'].includes(x.assign);
     if(filter==='favorite')return (x.favs||x.pins||[]).includes(ME.id);
     if(filter==='high')return x.priority==='high';
     return true;
   });
   return selected.sort((a,b)=>{
     if(order==='az')return (a.title||a.name||'').localeCompare(b.title||b.name||'');
     if(order==='created'||order==='updated')return (b[order]||0)-(a[order]||0);
     if(order==='priority')return Number(b.priority==='high')-Number(a.priority==='high');
     return 0;
   });
 }
 ACT.orderList=el=>{
   const [key,type,id]=el.dataset.arg.split('|');put(type+key,id);
   openSheet(({tasks:choresSheet,notes:notesSheet,recipes:recipesSheet,groceries:groceriesSheet})[key]());
   $('#sort-'+key).open=true;
 };
 return {dock,groups,create,get,put,sortBar,sort,sorts,owners,links};
})();
