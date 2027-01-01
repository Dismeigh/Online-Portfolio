// Navigation, shared scheduling and foreground lifecycle.
const Refine=(()=>{
 const root=document.documentElement, key='dw-device-locked', version=126;
 const release='5.0.1', releaseChannel='Stable', label='v'+release+' · Build '+version;
 const historyRows=[
   [version,'Startup recovery',['The app’s cached startup files and recovery version now stay in sync.']],
   [125,'Mobile alignment',['Our time keeps both tab names on one line. Pulse and other buttons now center icons with their labels.']],
   [124,'Better Together',[
    'Try Cook together from a recipe for shared steps, assignments and timers. Paste or scan into DayWeaver Clipboard from Create.',
    'Explore restaurant passports and redesigned voting cards. Open a pet for their personality and care timeline.',
    'Customize your profile banner. Look for the sync indicator on Home, lighter navigation and grouped alerts.'
   ]],
   [123,'A Little Love',[
     'Read a shared daily quotation or a complete short poem. Save your favorites under Us, react together or send a personal note.',
     'Choose your favorite tones, a morning reminder and optional personalized Weaver poems in Love preferences.'
   ]],
   [122,'Centered button labels',['Dashboard shortcuts and other pill buttons now center their labels, including when the text wraps.']],
   [121,'A clearer day together',[
     'Open Household for the next tasks, Activity for a grouped feed, or Briefing for today’s plan.',
     'Compare availability on Calendar → Free. Scan a schedule or import a recipe and review it before saving.',
     'Send a letter for the next app open or difficult check-in. Request sitter updates and save favorite dishes.',
     'Explore the new theme finishes and find permissions, sessions and backups in Privacy & security.'
   ]],
   [120,'Feeding summaries',[
     'See how many pets have eaten on Home. When everyone is fed, tap the notification to see who fed each pet and when.',
     'If a meal is still unfinished after 30 minutes, the reminder names the pets still waiting.'
   ]],
   [119,'Your day together',[
     'See both statuses and your next shared window on Home. Tap to open your daily timeline. Choose Heading home from your status.',
     'Start voting while nearby places load. Save restaurants to your own collections and see partner progress on non-anonymous rounds.',
     'Untimed Best Match swipes can wait on this device for a connection. Final votes still need a connection.',
     'Scenic light now reaches the dock and cards. Updated icons and quieter transitions follow your motion settings.'
   ]],
   [110,'What should we eat? What should we do?',[
     'New: What should we do? Stay in votes on your date ideas for staying in; Go out votes on real places nearby. Same private voting as restaurants, and Weaver learns which kinds of places you both pick, then leans the next vote toward them and says why.',
     'Find places nearby for date nights now searches with Geoapify first: faster, and your phone no longer contacts OpenStreetMap unless Geoapify can’t answer. New kinds: theme & water parks, escape rooms, climbing & trampolines, theaters & shows, and viewpoints & lighthouses.',
     'Dinner duel is replaced by one question: What should we eat? At home swipes through your recipes and leftovers together; Eating out goes to restaurant voting.',
     'Choose how many places go into a vote, 10 to 500. It’s shared: either of you can change it, and you both see who set it last. Saved places and favorites go in first, then the nearest, mixing cuisines.',
     'Votes read the room: on a low-energy day closer places come first, when rain is likely outdoor places drop out, and when sunset is close beaches and viewpoints move up. The vote says why, and you can turn it off for any vote.',
     'New: Old favorites. Vote on date ideas either of you hearted or would go back to, past date night winners, and, if you choose, restaurants you said you’d go back to.'
   ]],
   [109,'Smoother voting and Our time',[
     'Swiping restaurants no longer shows “Bad request.” after each vote.',
     'Switching Our time between Summary and Timeline keeps your place instead of jumping to the top.',
     'Past meals now teach Weaver unless you mark them “We skipped it”. Less-used voting controls moved under More options. Settings → Privacy lists the outside services DayWeaver uses.'
   ]],
   [108,'Nearby searches',[
     'Restaurant voting uses Geoapify first. If it cannot load the list, retry or choose OpenStreetMap.'
   ]],
   [107,'Simpler restaurant voting',[
     'Vote on every matching location in your radius. Clear the category chips to include every kind of place.'
   ]],
   [106,'Faster restaurant voting',[
     'Start voting directly from recent nearby results. Geoapify can find new places with OpenStreetMap as a backup.'
   ]],
   [105,'Where should we eat?',[
     'Love, say yes, mark maybe or pass. Best Match gives everyone a private final vote. Choose Quick Match to stop at the first agreement.',
     'Invite friends, undo votes, revisit maybes, search farther or rate the winning spot after your visit.',
     'Weaver learns from meals you actually shared or ate. Forget a suggestion or choose Love it, Prefer to avoid or Never suggest.'
   ]],
   [104,'Tidier settings and search',[
     'Weaver learns what you both enjoy from what you cook, rate and pick. What should we eat? and Date night lean toward it and say why. See or edit it in Settings → What Weaver has learned.',
     'Settings is one organized list. Search and Ask DayWeaver are now one box: find things or ask a question in the same place.',
     'Setup reminders on Home are combined into one card, quick access is edited from Edit dashboard, and Settings → This phone shows when this phone last synced.',
     'Button rows no longer scroll sideways. Quick access on Home, Settings and the other button rows now wrap onto a second line so every button is in view.',
     'The new-notification sound plays again while the app is open, and the app can restore itself correctly if it ever fails to start.'
   ]],
   [103,'Early breakfasts',[
     'With a 9 AM and 9 PM schedule, feeding at 6 AM now checks off breakfast and keeps the actual time. Duplicate warnings still apply to the same meal.'
   ]],
   [102,'Check-ins and pet care',[
     'A new set of illustrated moods appears across Daily Check-in. Swipe between pets without covering their progress.',
     'AI & privacy now loads permissions separately and offers a retry if the connection fails.'
   ]],
   [101,'Meet Weaver',[
     'In Ask DayWeaver choose Quick for local answers, Smart for planning or Creative for fresh ideas.',
     'External AI is off by default. Choose permissions in Settings → AI & privacy, then review every request. Shared categories need both partners.',
     'Try a dinner suggestion, a daily briefing or an evening plan. Suggestions never change your calendar automatically.'
   ]],
   [100,'Plan an evening privately',[
     'Open AI planning preview in Ask DayWeaver to see proposed times and optionally include one recipe title.',
     'Review a proposal on this device. External AI is off.'
   ]],
   [99,'Command center',[
     'Tap Search to find a feature, create a plan or ask a question. Try Dinner, Work or Pet care.',
     'Use the back arrow to return to your results. Creating or changing an entry still requires review.'
   ]],
   [98,'A place for everything',[
     'Tap your profile for favorites and recent tools. Use the back arrow to revisit the previous screen.',
     'See Next up on Home and compare both schedules in Calendar → Timeline. Open Us → Planning Together for the decision board.',
     'Choose one of six type styles under Personalize. Scenic lighting, dashboard cards and the floating dock follow your theme.'
   ]],
   [97,'Your daily briefing',[
     'Open your briefing on Home. Ask Search about meals and days off, or have Ask DayWeaver prepare a plan for review.',
     'Send a handwritten pulse from Daily Check-in. Scenic cards pick up the sky and ground colors.',
     'Search your saved copy offline. Routine updates group for 15 minutes. You can switch grouping off in Notifications.'
   ]],
   [96,'A simpler day together',[
     'Home puts work, shared time and meals first. Use the three dots on any card to collapse it or change its size.',
     'Find chores, pets and shopping in Organize. Use the profile icon to open More, change your navigation or find settings.',
     'Hold a calendar date to create a plan. Check Action needed in the bell for requests, and Activity for history and undo.'
   ]],
   [95,'Rain on city streets',[
     'Kyoto After Rain, Tokyo Nights and Cyberpunk Rooftop keep a steady shower when the local forecast is clear. Watch the drops splash on wet pavement.',
     'The weather beside your greeting still shows local conditions.'
   ]],
   [94,'Rain across the scenery',[
     'Rain is easier to see on Home and in Cinema, even with lighter graphics. Drizzle, showers and thunderstorms fall at different speeds.',
     'Watch the rain through the café and library windows. Rainy Japanese Shrine keeps a steady shower even on a clear day.'
   ]],
   [93,'A closer look at all 25 themes',[
     'Watch the locomotive round the bend on fixed rails, cherry blossoms sway and the northern lights ripple across the lake.',
     'Waves break along the shore, waterfalls accelerate over the rocks and raindrops bend the light on café windows.'
   ]],
   [92,'Moving water and reflected light',[
     'The four coasts now draw moving water from the horizon to the shore. The same swell drives the wave face, foam and wet sand.',
     'Water reflects the scenery. Watch for light moving through trees, over the reef and across the café table.'
   ]],
   [91,'Water, wind and light',[
     'Waves follow the shoreline. Foam spreads and drains as each swell breaks.',
     'Look for steam, flowing streams, softer reflections and weather that fills the screen in Cinema.'
   ]],
   [90,'Eight new landscapes',[
     'Find all eight in Theme gallery under New. Adjust Wallpaper visibility separately from card transparency.',
     'Seasonal colors, reflected light and themed navigation follow your scene. Taps and swipes no longer create visual effects.'
   ]],
   [89,'Scenes through the day',[
     'Light follows sunrise and sunset. Watch for passing gulls, distant trains and shooting stars.',
     'Weather changes the surf, library windows and underwater light on Home and in Cinema.'
   ]],
   [88,'Snow stays in winter scenes',['Only Cozy Cabin, Northern Lights, Midnight Train Ride and Starfall show snow. Your local weather reading stays accurate.']],
   [87,'Lighting, calendars and live updates',[
     'Themed glass reflects scene lighting. Month artwork grows through the season.',
     'Settings → Graphics lets each device choose adaptive or maximum detail.',
     'Partner changes update in place. Check the connection under Sync & offline.',
     'Notification health now checks for repeated problems and offers guided repairs.']],
   [86,'Living landscapes',['All 17 themes now carry motion above the horizon on Home and in Cinema, with drifting mist, shifting light and nearby weather.']],
   [85,'Scenery to the top',['All 17 Home themes extend behind the toolbar while keeping the full landscape and its animations in place.']],
   [84,'More room for your day',['A shorter Home greeting brings the scenery and your first card higher while keeping the full landscape in view.']],
   [83,'A wider view on Home',['Your landscape now reaches both sides of the screen, with the full width of every theme preserved.']],
   [82,'Handwritten love letters',[
     'Open Us → Love letter to write by hand, choose stationery and break a wax seal.',
     'The bottom navigation now matches each of the 17 themes.',
     'Review phone acknowledgments in Delivery audit and spot delays.',
     'Check possible duplicate shifts, appointments, groceries and plans before saving.']],
   [81,'A simpler Home screen',['Removed the time preview slider below the scenery.']],
   [80,'Uninterrupted scenery',['Removed pet overlays from all themes on Home and in Cinema.']],
   [79,'More reliable offline startup',['An unavailable optional script won’t interrupt startup. All the new pet, theme, note and sync features from Build 78 are included.']],
   [78,'Little visits and better sync',[
     'Look for pet visits and seasonal changes. Tap water and books in Cinema. Find 17 downloadable icons in Settings.',
     'Enclose a photo in a note for later, or choose a scheduled wake-up.',
     'See changes while both apps are open. Review offline edits under Sync & offline. A cached previous interface can recover from startup errors.'
   ]],
   [77,'A distinct look for all 17 themes',['Look for waterfalls, butterflies, moving reflections and glowing books across the scenic themes.','Modern Slate, Woven Home and Soft Evening each have their own horizon. Every theme has its own card finish.']],
   [76,'Your day in two colors',[
     'Follow both schedules on the timeline and slide the home clock to preview today. Shared availability uses one calendar engine.',
     'Explore layered scenery, themed surfaces and illustrated pets.',
     'See delivery times and review a problem report under Settings. The household admin can check device health and reports.'
   ]],
   [75,'Plan together',[
     'Tell me when checks both schedules for shared days off and evening openings while the app is closed.',
     'Propose an activity, change the time or day, decide later, or agree together to add it to the calendar.',
     'Ask for dinner and a movie in one sentence. Check the timeline and sleep goal before sharing.'
   ]],
   [74,'Ask DayWeaver',[
     'Find shared days off, dinner openings and movie times that account for sleep goals. Unconfirmed schedules are flagged.',
     'Compare feeding coverage and check meal ingredients against your pantry. Follow up with a different date or duration.',
     'Open Ask DayWeaver from Us or Create. Answers use the data on this device and never edit your plans.'
   ]],
   [73,'Make plans faster',[
     'Review and save several entries from a sentence. Compare times for conflicting plans in one place.',
     'Act on supported phone alerts or open DayWeaver to respond. Vote on ideas in your household suggestion box.'
   ]],
   [72,'Plan ahead',[
     'Compare screenshot shifts with saved hours, plans and possible missing days.',
     'Choose an evening briefing and check notification delivery in Notification health.',
     'Seasonal scenes and ambient lighting are available in Rotation & weather.',
     'Keep pending edits visible offline and sync feeding times when reconnected.'
   ]],
   [71,'Version alerts',[
     'DayWeaver now checks for a new release after deployment, even when both phones have the app closed.'
   ]],
   [70,'More reliable reminders',[
     'More frequent reminder checks, retries for temporary push failures and device-specific testing.',
     'Feeding reminders update as pets are marked fed and clear when everyone is done.'
   ]],
   [69,'Plan together',[
     'Get a version notification and see shared changes since your last visit.',
     'Vote privately in the decision room and discover your matches.',
     'Rotate themes automatically and interact with the weather.',
     'Review and roll back new weekly shift imports while keeping later edits.'
   ]],
   [68,'Shared scheduling',[
     'A schedule admin can add and edit shifts for either person. Each shift keeps its original owner and color.',
     'Screenshot imports recognize mobile schedule cards and ignore notes without shift times.',
     'The lighthouse, boat and other animated details follow the scenery as you rotate your phone.'
   ]],
   [66,'On-device screenshot reading',['Review the dates and correct scanned text before adding shifts. Screenshots stay on your device.']],
   [65,'Planning and privacy',['Review schedule conflicts, restore a previous dashboard layout and set an optional inactivity lock.']]
 ];
 function about(){
   return topBar('About')+strip(chip('dwBack','‹ Back'),chip('dwUpdates','Update Center'))+
     `<section class="glass card release-card"><span class="release-channel">${releaseChannel} release</span>
       <h1>DayWeaver</h1><strong>${label}</strong>
       <p class="small dim">A shared planner for two. Coordinate work shifts, meals, sleep and time together in one place.</p>
       <button type="button" class="chip" data-act="copyRelease">Copy version</button></section>
       <h2 class="release-heading">Release history</h2>
       <div class="glass card release-list">${historyRows.map(([build,title,notes],i)=>
         `<details ${i===0?'open':''}><summary><span class="small">${i?(build===68?'v1.0.0 · ':'')+'Build '+build:label}</span><strong>${title}</strong></summary>
         <ul class="small">${notes.map(note=>'<li>'+esc(note)+'</li>').join('')}</ul></details>`).join('')}</div>`;
 }
 let purged,closing=false,locking=false,last=Date.now(), area='', timer, launch, pop=false, openRecord, checked=0, channel, observer, audio, recent=[],uid, sounded=Date.now();
 const studio=()=>ME?.prefs?.studio||{};
 const chip=(a,t,v='')=>`<button type="button" class="chip" data-act="${a}" data-arg="${esc(v)}">${esc(t)}</button>`;
 const strip=(...items)=>`<div class="rf-strip">${items.join('')}</div>`;
 const call=(a,v='')=>ACT[a]?.({dataset:{arg:v}});
 const settings=()=>strip(chip('dwBack','‹ Back'),chip('dwStudio','Personalize'),chip('dwPrivacy','Privacy'),chip('wvPrivacy','AI & privacy'),chip('dwUpdates','Updates'));
 const us=()=>strip(chip('openAssist','Ask DayWeaver'),chip('dwOffers','Plan together'),chip('dwWatches','Tell me when'),chip('dwRoom','Decision room'),chip('dwIdeas','Suggestion box'),chip('go','Settings','settings'),chip('dwStudio','Personalize'),chip('dwUpdates','Updates'));
 const calendar=()=>strip(chip('dwReview','Schedule review'),chip('dwResolve','Resolve conflicts'),chip('dwRollback','Roll back imports'),chip('sleepEdit','Sleep'),chip('shiftNew','Add shift',todayIso()));
 const directory=()=>{
   const choices={...QUICK,dwText:['','Quick entry'],dwResolve:['','Resolve conflicts'],dwIdeas:['','Suggestion box'],sleepEdit:['','Sleep & goals'],editDashboard:['','Dashboard layout'],quickEdit:['','Pin shortcuts'],openActivity:['','History & deleted'],dwPrivacy:['','Privacy & lock'],dwDevices:['','Security & passkeys'],openNotifySettings:['','Notification settings'],openExport:['','Export & backup'],dwRoom:['','Decision room'],dwRotate:['','Theme rotation & weather'],dwChanges:['','Since your last visit'],dwRollback:['','Roll back shift imports'],dwAbout:['','About DayWeaver · Version & release history'],dwSettings:['','Settings'],dwTimeline:['','Daily timeline']};
   return choices;
 };
 function nav(v){
   if($('#sheet.on')){
     pop=true;closeSheet();pop=false;
     if(history.state?.modal)history.replaceState({dw:v,from:VIEW},'');
     return;
   }
   if(v!==VIEW){
     history.replaceState({...history.state,dw:VIEW,y:scrollY,group:$('#root .dw-group[open]')?.id},'');
     history.pushState({dw:v,from:VIEW},'');
   }
 }
 function open(){
   if(!ME)return;
   if(!$('#sheet.on')&&!history.state?.modal)history.pushState({dw:VIEW,modal:true},'');
   queueMicrotask(()=>{
     const f=$('#sheetBody form[data-arg]'),kind=({mealSave:'meal',taskSave:'task',eventSave:'event',shiftSave:'shift',gSave:'gitem'})[f?.dataset.act];
     openRecord=kind&&D[kind]?.find(x=>x.id===f.dataset.arg);
     if(openRecord)openRecord={...structuredClone(openRecord),recordType:kind};
     lease();
   });
 }
 function close(){
   openRecord=null;
   if(!pop&&!closing&&history.state?.modal){closing=true;history.back()}
   queueMicrotask(lease);
 }
 async function lease(renew=false){
   const next=studio().editing&&ME&&PARTNER&&!document.hidden&&$('#sheet.on')?($('#mlD')?'meal':$('#tkD')?'chore':$('#giN')?'groceries':''):'';
   if(area===next&&!renew)return;
   clearTimeout(timer);area=next;
   if(!ME)return;
   if(area)timer=setTimeout(()=>lease(true),11500);
   try{
     const r=await api('editing',{area});
     if(next&&next===area&&$('#sheet.on')){
       $('#rf-edit')?.remove();
       if(r.area===area)$('#sheetBody').insertAdjacentHTML('afterbegin','<p class="tag" id="rf-edit">Your partner is editing '+next+' details too</p>');
     }
   }catch{}
 }
 function buffered(day){
   const rows=Daily.blocks(day), base=DWRest.base(day);
   for(const p of people()){
     const id=p.id, plan=sleepPlan(id), buf=(id===ME.id?ME.prefs:PARTNER)?.buffers||{};
     function add(a,b,title,source){
       if(b>a&&a<1440&&b>0)rows.push({busy:true,who:[id],a:Math.max(0,a),b:Math.min(1440,b),title:p.name+' · '+title,buffer:true,source});
     }
     for(const s of D.shift.filter(s=>s.owner===id&&['scheduled','completed'].includes(s.status))){
       const a=DWRest.base(s.date)-base+tmin(s.start),b=DWRest.base(s.date)-base+tmin(s.end)+(s.overnight?1440:0);
       add(a-(plan?.prep||0)-(plan?.commute||0),a,'Get ready & commute');
       add(b,b+(plan?.commute||0)+(buf.rest||0),'Travel home & unwind');
     }
     if(buf.meal)for(const m of D.meal.filter(m=>m.time&&(!m.who?.length||m.who.includes(id)))){
       const a=DWRest.base(m.date)-base+tmin(m.time);
       add(a-buf.meal,a,'Meal prep',m.id);
     }
   }
   return rows;
 }
 // Only merge changes across unrelated groups. Time fields stay together.
 async function persist(kind,item){
   const base=openRecord?.id===item.id&&openRecord?.recordType===kind?openRecord:null;
   const send=item=>api('save',{kind,item});
   if(!base||!['meal','task','event','shift','gitem'].includes(kind))return send(item);
   const mine={...item,version:base.version};
   try{return await send(mine)}catch(e){
     const other=e.data?.current;
     if(!other||other.id!==base.id||other.busy||!other.version)throw e;
     const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
     const changed=(x)=>Object.keys(x).filter(k=>!['updated','updatedBy','version','pending'].includes(k)&&!same(x[k],base[k]));
     const group=k=>['notes','location','workplace','title','name','done'].includes(k)?k:'plan';
     const delta=changed(mine).filter(k=>!same(mine[k],other[k]));
     if(delta.some(k=>changed(other).some(j=>group(k)===group(j))))throw e;
     const merged={...other};for(const k of delta)merged[k]=mine[k];
     const result=await send(merged);toast('Kept both edits');return result;
   }
 }
 function style(p){
   const s=p.studio||{};
   if(p.tint&&/^#[0-9a-f]{6}$/i.test(p.tint)){
     root.style.setProperty('--dw-primary',p.tint);
     root.style.setProperty('--accent',p.tint);
   }else root.style.removeProperty('--accent');
   root.dataset.rfFont=s.font||'system';root.dataset.rfCards=s.cards||'theme';
   root.classList.toggle('rf-contrast',!!s.contrast);
   root.classList.toggle('rf-private',!!(s.privacy||s.idle));
 }
 function mounted(){
   if(!pop&&!location.hash&&!history.state?.modal&&history.state?.dw!==VIEW)history.replaceState({dw:VIEW},'');
   if(uid!==ME?.id){uid=ME?.id;recent=[]}
   observer?.disconnect();
   for(const el of document.querySelectorAll('#root .card'))observer?.observe(el);
   for(const img of document.querySelectorAll('#root img:not([loading])'))if(img.getBoundingClientRect().top>innerHeight)img.loading='lazy';
   if(studio().lab&&VIEW==='home')$('#root .top')?.insertAdjacentHTML('afterend',calendar());
   if(studio().idle&&purged!==uid){purged=uid;purge()}else if(!studio().idle)purged=null;
   check();
 }
 async function purge(){
   if(!ME)return;
   const id=ME.id;
   clearTimeout(SNAP_T);
   try{await idbS('data','readwrite',s=>{s.delete(id);s.delete('last')})}catch{}
 }
 function locked(){try{return localStorage.getItem(key)==='yes'}catch{return false}}
 async function lock(){
   if(!ME||locking)return;locking=true;
   root.classList.add('rf-lock');
   try{localStorage.setItem(key,'yes')}catch{}
   channel?.postMessage('lock');
   await purge();
   try{await fetch('/api/dw/signout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(3500)})}catch{}
   location.reload();
 }
 const expire=()=>ME&&studio().idle&&Date.now()-last>=studio().idle*60000;
 const interval=()=>document.querySelector('[data-ballot-root]')?3000:Date.now()-last<20000?(area?2200:4200):15000;
 function sent(path,body,j){
   if(['signin','passkey-signin','join','reset'].includes(path)){
     try{localStorage.removeItem(key)}catch{} last=Date.now();
   }
   if(body&&(QUEUEABLE.has(path)||['profile','restore','undo'].includes(path)))channel?.postMessage('sync');
 }
 async function check(force=false){
   if(!ME||!navigator.onLine||(!force&&Date.now()-checked<3600000))return;
   checked=Date.now();
   try{
     const r=await fetch('/dayweave/version.json',{cache:'no-store'});if(!r.ok)throw Error();
     const j=await r.json();if(!Number.isInteger(j.version))throw Error();
     if(j.version>version&&!$('#rf-update'))$('#root .top')?.insertAdjacentHTML('afterend','<div id="rf-update">'+chip('dwUpdates','Update available')+'</div>');
     return j.version;
   }catch{return null}
 }
 const rank=i=>i.cat==='late'||i.cat==='security'?0:i.choices?.length?1:2;
 const group=(i,prev)=>prev&&rank(i)===rank(prev)?'':`<h3 class="rf-section">${['Priority','Needs a response','Updates'][rank(i)]}</h3>`;
 const summary=list=>`<p class="small">${list.filter(i=>!i.read).length} unread · ${list.filter(i=>!i.read&&i.choices?.length).length} awaiting a response</p>`;
 function tone(name){
   if(!audio||!name||name==='off')return;
   const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
   o.frequency.value=name==='bell'?880:540;o.frequency.exponentialRampToValueAtTime(name==='bell'?1100:300,t+.15);
   g.gain.value=.07;g.gain.exponentialRampToValueAtTime(.0001,t+.38);
   o.connect(g).connect(audio.destination);o.start();o.stop(t+.4);
 }
 function sound(){
   const item=INBOX?.items.find(x=>!x.read&&x.at>sounded);if(!item||document.hidden)return;
   sounded=item.at;
   const q=INBOX.notify?.quiet,m=restNow()%1440;
   if(q?.on&&(q.from<q.to?m>=tmin(q.from)&&m<tmin(q.to):m>=tmin(q.from)||m<tmin(q.to)))return;
   if(ME.prefs.sleep?.quiet&&restOn(todayIso(),ME.id).some(w=>w.from<=m&&w.to>m))return;
   tone(studio().sounds?.[rank(item)===0?'urgent':['pulse','together'].includes(item.cat)?'social':'plans']);
 }
 function previous(a){
   return a.previous?chip('dwPrevious','Version',String(a.id)):'';
 }
 async function tools(){
   if(!launch)launch=new Promise((ok,no)=>{
     const el=document.createElement('script');el.src='/dayweave/tools.js?v=11';
     el.onload=ok;el.onerror=()=>{launch=null;no(Error('Reconnect to open this tool.'))};document.head.append(el);
   });
   return launch;
 }
 function install(){
   DWRender.install();
   for(const a of ['dwStudio','dwPrivacy','dwReview','dwUpdates','dwBackup','dwPrevious','dwSounds','dwAdvanced']){
     ACT[a]=async el=>{
       SHEET_LIVE=null;
       try{await tools();if(ME)window.DWTools[a](el?.dataset?.arg)}catch(e){toast(e.message)}
     };
   }
   ACT.dwAbout=()=>call('go','about');
   ACT.copyRelease=async()=>{
     try{await navigator.clipboard.writeText('DayWeaver '+label+' · '+channel);toast('Version copied')}
     catch{toast('DayWeaver '+label)}
   };
   ACT.dwSettings=()=>call('go','settings');
   ACT.dwDevices=()=>call('sheet','security');
   ACT.dwTimeline=()=>{CALV='timeline';call('go','calendar')};
   ACT.dwBack=()=>history.state?.from?history.back():call('go','us');
   ACT.dwLock=lock;
   if(!location.hash)history.replaceState({dw:'home'},'');
   addEventListener('popstate',e=>{
     if(!ME){closing=false;return}
     if(closing){
       closing=false;
       if($('#sheet.on'))history.pushState({dw:VIEW,modal:true},'');
       else if(history.state?.dw!==VIEW)history.replaceState({dw:VIEW},'');
       return;
     }
     if($('#sheet.on')&&Atlas.back()){history.pushState({dw:VIEW,modal:true},'');return}
     pop=true;
     if($('#sheet.on'))closeSheet();
     if(e.state?.dw&&e.state.dw!==VIEW&&!e.state.modal){
       show(e.state.dw);
       const group=document.getElementById(e.state.group);
       if(group?.matches('.dw-group'))group.open=true;
       scrollTo(0,e.state.y||0);
     }
     pop=false;
   });
   try{channel=new BroadcastChannel('dw-updates');channel.onmessage=e=>{if(e.data==='lock')location.reload();else if(ME)pollSync()}}catch{}
   navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.dwChange&&ME)pollSync()});
   const active=()=>{if(expire())return lock();last=Date.now()};
   for(const ev of ['pointerdown','keydown','wheel','touchstart'])addEventListener(ev,active,{passive:true});
   document.addEventListener('click',e=>{
     const a=e.target.closest('[data-act]')?.dataset.act;
     if(ME&&Object.hasOwn(QUICK,a))recent=[a,...recent.filter(x=>x!==a)].slice(0,5);
     if(!audio&&window.AudioContext&&(a==='rfTest'||Object.values(studio().sounds||{}).some(x=>x!=='off')))audio=new AudioContext();
     if(audio?.state==='suspended')audio.resume().catch(()=>{});
   },true);
   setInterval(()=>{if(expire())lock()},5000);
   addEventListener('focus',()=>{if(expire())return lock();root.classList.remove('rf-blur')});
   addEventListener('blur',()=>root.classList.add('rf-blur'));
   document.addEventListener('visibilitychange',()=>{
     if(expire())return lock();
     root.classList.toggle('rf-blur',document.hidden);root.classList.toggle('rf-pause',document.hidden);
     lease();if(!document.hidden)check();
   });
   if(window.IntersectionObserver)observer=new IntersectionObserver(entries=>entries.forEach(e=>e.target.classList.toggle('rf-away',!e.isIntersecting)));
   if(navigator.connection?.saveData)root.classList.add('rf-low');
   navigator.getBattery?.().then(b=>{const run=()=>root.classList.toggle('rf-battery',!b.charging&&b.level<.2);run();b.addEventListener('levelchange',run);b.addEventListener('chargingchange',run)}).catch(()=>{});

 }
 return {install,style,open,close,nav,locked,mounted,buffered,persist,sent,interval,rank,sound,summary,group,previous,calendar,settings,us,directory,chip,strip,call,studio,tone,version,release,channel:releaseChannel,label,about,check,purge,
   tonesLink:()=>strip(chip('dwSounds','In-app sounds')),backupLink:()=>strip(chip('dwBackup','Encrypted backup'))};
})();
