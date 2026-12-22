import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {diagnostics,startTrace,finishTrace,traceDDL} from '../lib/dayweave-diagnostics.js';
import '../dist/dayweave/rest.js';
import '../dist/dayweave/match.js';
test('Delivery stages are private and household metrics require admin access',async()=>{
 const db=new DatabaseSync(':memory:');
 const env={ARCADE:{prepare(sql){let a=[];return {bind(...params){a=params;return this},first(){return db.prepare(sql).get(...a)},all(){return {results:db.prepare(sql).all(...a)}},async run(){return {meta:db.prepare(sql).run(...a)}}}},batch(stmts){return Promise.all(stmts.map(s=>s.run()))}}};
 db.exec(traceDDL.join(';')+`;CREATE TABLE dw_inbox(id INTEGER,user_id TEXT,title TEXT);INSERT INTO dw_inbox VALUES (4,'a','Private test');
 CREATE TABLE dw_items(data TEXT,kind TEXT,deleted INTEGER);
 CREATE TABLE site_settings(key TEXT,value TEXT);
 CREATE TABLE dw_sessions(h TEXT,user_id TEXT,label TEXT,seen INTEGER,expires INTEGER);`);
 const user={id:'a',session:'secret'},admin={id:'b',scheduleAdmin:true,session:'other'};
 const call=(me,body)=>diagnostics({me,env},body);
 assert.equal((await call(user)).status,403);
 const key=await startTrace(env.ARCADE,'a',{url:'/dayweave/#n=4',due:44,at:Date.now()},'Submitted');
 await finishTrace(env.ARCADE,key,201);
 await call(admin,{action:'received',token:key});
 const traces=async me=>(await(await call(me,{action:'traces'})).json()).rows;
 assert.equal((await traces(user))[0].received,null);
 assert.equal((await traces(admin)).length,0);
 for(const action of ['received','opened'])await call(user,{action,token:key});
 const stage=(await traces(user))[0];assert(stage.accepted&&stage.received&&stage.opened&&stage.due===44);
 await call(user,{action:'report',text:'Screen failed'});
 await call(user,{action:'stats',build:76,errors:['TypeError','not a code']});
 const report=await(await call(admin)).json();
 assert.equal(report.reports[0].body,'Screen failed');
 assert.equal(report.stats.received,1);assert(!JSON.stringify(report).includes('Private test'));
 assert.equal((await call(user,{action:'resolve',id:report.reports[0].id})).status,403);
 const trial=await startTrace(env.ARCADE,'a',{tag:'dw-background-test',due:Date.now()},'Submitted','https://web.push.apple.com/private');
 await finishTrace(env.ARCADE,trial,201);
 await call(admin,{action:'received',token:trial,state:'visible'});
 await call(user,{action:'received',token:trial,state:'closed'});
 await call(user,{action:'received',token:trial,state:'visible'});
 const row=(await traces(user)).find(r=>r.nid===-1);
 assert.equal(row.state,'closed');
 assert.match(row.device,/^Apple [0-9a-f]{6}$/);
 assert.equal((await traces(admin)).length,0);
 db.close();
});
test('One schedule respects private events, travel, sleep, overnight shifts and unconfirmed hours',()=>{
 const date='2026-12-20',a={id:'a',sleep:{...DWRest.defaults,goal:390}},b={id:'b'};
 const D={shift:[{owner:'a',status:'off',date},{owner:'b',date,status:'off'},
 {owner:'a',date:'2026-12-21',start:'03:00',end:'11:00',status:'scheduled'},
 {owner:'b',date:'2026-12-19',start:'22:00',end:'06:00',overnight:true,status:'scheduled'}],
 event:[{owner:'b',date,visibility:'private',start:'17:00',end:'18:00'}]};
 const c=DWMatch.calendar(D,[a,b]);
 assert(!c.day(date).off);
 assert.equal(c.fit(date,120),1080);
 assert.equal(c.fit(date,121),null);
 assert.equal(DWMatch.calendar(D,[a]).fit(date,120),1020);
 assert(!c.day('2026-12-21').known);
 assert(!c.day(date).rows.some(r=>r[2]==='elapsed'));
});


import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('Duplicate review respects ownership, edits, list, date, and bulk entry',()=>{
 const js=readFileSync(new URL('../dist/dayweave/letters.js',import.meta.url),'utf8');
 const warn=runInNewContext(js.slice(js.indexOf('function warnDuplicates'))+'\nwarnDuplicates',{confirm:()=>false});
 const me={id:'a'},shift={id:'1',date:'2026-12-19',start:'09:00',end:'17:00',owner:'a'};
 const data={shift:[shift],gitem:[{name:'Pepper'},{name:'salt',done:true}],event:[{title:'Dentist',date:shift.date,allDay:true}],plan:[{title:'Dinner!',date:shift.date}]};
 const save=(kind,item)=>warn('save',{kind,item},data,me);
 save('shift',shift);
 save('shift',{...shift,id:'2',scheduleFor:'b'});
 assert.throws(()=>save('shift',{...shift,id:'3'}),/canceled/);
 assert.throws(()=>save('plan',{title:' DINNER ',date:shift.date}),/canceled/);
 save('plan',{title:'Dinner',date:'2026-12-20'});
 assert.throws(()=>save('event',data.event[0]),/canceled/);
 save('gitem',{name:'pepper',list:'party'});
 save('gitem',{name:'Salt'});
 assert.throws(()=>warn('bulk-groceries',{items:[{name:'Eggs'},{name:'eggs'}]},data,me),/canceled/);
});

test('An idle sync cannot advance past a change written just after the read',async()=>{
 const source=readFileSync(new URL('../lib/dayweave-data.js',import.meta.url),'utf8');
 const sync=runInNewContext(source.slice(source.indexOf('export async function sync('),source.indexOf('// Create or update one record')).replace('export ','')+'\nsync',{json:v=>v,dataTables:async()=>{}});
 const env={ARCADE:{prepare:()=>({bind(){return this},all:async()=>({results:[]}),first:async()=>({s:22})})}};
 const response=await sync(env,new URLSearchParams('since=21'));
 assert.equal(response.seq,21);
});
test('Month illustrations progress with household date and finish at month end',()=>{
 const source=readFileSync(new URL('../dist/dayweave/calendar.js',import.meta.url),'utf8');
 const render=runInNewContext(source.slice(source.indexOf('function monthScene('))+'\nmonthScene',{document:{documentElement:{dataset:{theme:'woven'}}},ThemeGallery:{snowy:()=>false},DWLook:{art:()=>null}});
 const art=d=>render('2026-12',31,d);
 assert.notEqual(art('2026-12-01'),art('2026-12-19'));
 assert.equal(art('2026-12-31'),art('2027-01-01'));
 assert.equal(art('2026-12-01'),art('2026-11-09'));
});
test('Render detail adapts over sustained frame samples and respects maximum',()=>{
 const source=readFileSync(new URL('../dist/dayweave/motion.js',import.meta.url),'utf8');
 const make=mode=>runInNewContext(source.slice(0,source.indexOf('// One clock'))+'\nDWRender',{
   document:{documentElement:{dataset:{}},addEventListener(){}},localStorage:{getItem:()=>mode},navigator:{},dispatchEvent(){},Event:class{}
 });
 const adaptive=make('auto'),max=make('max');
 for(let t=1;t<5500;t+=60){adaptive.sample(t);max.sample(t)}
 assert(adaptive.light);assert.equal(max.interval,15);
 for(let t=5500;t<23000;t+=16)adaptive.sample(t);
 assert.equal(adaptive.interval,15);
});

test('Snow visuals are restricted to the winter gallery without suppressing rain',()=>{
 const source=readFileSync(new URL('../dist/dayweave/gallery.js',import.meta.url),'utf8');
 const gallery=runInNewContext(source+'\nThemeGallery');
 for(const k of ['coast','hawaii','reef','shrine','meadow','rooftop','library','autumn','sakura','tokyo','slate','evening','woven']){
   assert.equal(gallery.sceneWeather(k,3),0,k);
   for(const n of [0,1,2,4,5])assert.equal(gallery.sceneWeather(k,n),n);
 }
 for(const k of ['train','starfall','cabin','aurora'])assert.equal(gallery.sceneWeather(k,3),3,k);
});

test('Daylight follows household dawn and dusk continuously',()=>{
 const source=readFileSync(new URL('../dist/dayweave/pulse.js',import.meta.url),'utf8');
 const light=runInNewContext(source.slice(source.indexOf('function daylight('),source.indexOf('function light('))+'\ndaylight');
 for(const [rise,set] of [[300,1240],[435,990]]){
   assert.equal(light(0,rise,set).day,0);
   assert.equal(light(720,rise,set).day,1);
   for(const t of [rise,set])assert.equal(light(t,rise,set).gold,1);
   for(let m=1;m<1440;m++)assert(Math.abs(light(m,rise,set).day-light(m-1,rise,set).day)<.014);
 }
});
test('Library and reef retain outside weather without open-air precipitation',()=>{
 const source=readFileSync(new URL('../dist/dayweave/dashboard.js',import.meta.url),'utf8');
 const paint=runInNewContext(source.slice(source.indexOf('function sceneRatio('),source.indexOf('function quietHorizon('))+'\npaintedScene',{
   ThemeGallery:{modern:()=>true,snowy:()=>false,sceneWeather:(_,n)=>n},Edition:{land:()=>''},DWPlus:{seasonal:()=>''}
 });
 const rep=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
 for(const k of ['library','reef'])for(const n of [1,2,4,5]){
   const scene=paint(k,1,n,rep,true);
   assert(scene.includes('data-outside="'+n+'"'));
   assert.doesNotMatch(scene,/dw-weather|particle rain/);
 }
 assert.match(paint('hawaii',1,2,rep,true),/particle rain/);
});

test('New scenes have image assets, selectable profiles and no snow',()=>{
 const get=file=>readFileSync(new URL('../dist/dayweave/'+file,import.meta.url),'utf8');
 const gallery=runInNewContext(get('gallery.js')+'\nThemeGallery');
 const backend=readFileSync(new URL('../lib/dayweave.js',import.meta.url),'utf8');
 const ids=runInNewContext(backend.match(/const THEMES = (\[.*?\])/)[1]);
 for(const key of ['kyoto','bungalow','observatory','cafe','lanterns','springs','orbit','tide']){
   assert(ids.includes(key));
   assert(gallery.modern(key));assert.equal(gallery.sceneWeather(key,3),0);
   assert(get('appearance.js').includes('"'+key+'"'));
   const bytes=readFileSync(new URL('../dist/dayweave/scenes/'+key+'.webp',import.meta.url));
   assert.equal(bytes.toString('ascii',8,12),'WEBP');
 }
});
test('Season follows home hemisphere and respects manual selection and off',()=>{
 const code=readFileSync(new URL('../dist/dayweave/pulse.js',import.meta.url),'utf8');
 const root={dataset:{},style:{setProperty(k,v){this[k]=v}}};
 const season=runInNewContext(code.slice(code.indexOf('function seasonLight('),code.indexOf('function light('))+'\nseasonLight',{root,homeNear:()=>({lat:-34})});
 season({},'2026-12-21');assert.equal(root.dataset.season,'summer');
 season({season:'spring'},'2026-12-21');assert.equal(root.style['--bloom'],'1');
 season({season:'off'},'2026-12-21');assert.equal(root.style['--season-tone'],'transparent');
});
test('Cinema and weather have no tap particles and installed shell versions match',()=>{
 const get=file=>readFileSync(new URL('../dist/dayweave/'+file,import.meta.url),'utf8');
 for(const file of ['moments.js','edition.js','together.js'])assert.doesNotMatch(get(file),/sceneEffect|sceneTouch|tap78|w\.touch=|moment-fx/);
 const shell=get('sw.js');
 for(const [url] of get('index.html').matchAll(/\/dayweave\/[\w-]+\.(?:css|js)\?v=\d+/g))assert(shell.includes("'"+url+"'"),url);
 assert(shell.includes('dayweave-v'+JSON.parse(get('version.json')).version));
});

test('Surf advances and retreats inside each painted shoreline at both render scales',()=>{
 const code=readFileSync(new URL('../dist/dayweave/motion.js',import.meta.url),'utf8');
 let pixels;
 const pen={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:f=>{pixels=f.data}};
 const build=runInNewContext('const Math=globalThis.Math;'+code.slice(code.indexOf('const beaches='),code.indexOf(' // A reflection breaks'))+'\nsurfLayer',{
   document:{createElement:()=>({getContext:()=>pen})},Path2D:class{},
   clamp:x=>Math.min(1,Math.max(0,x)),sin:Math.sin,cos:Math.cos,
   seed:i=>Math.abs(Math.sin(i*127.1+31)*43758.5453)%1
 });
 for(const key of ['hawaii','tide','bungalow','coast'])for(const small of [true,false]){
   const render=build(key,small),positions=[];
   let prior,changed=0;
   const ctx={save(){},restore(){},clip(){},drawImage(canvas,x,y,w,h){
     assert(x>=0&&y>=0&&x+w<=960&&y+h<=476);
     // The renderer now covers exposed sand too. Track the foam color,
     // since the outer alpha edge is the fixed boundary of the beach.
     const x0=Math.floor(canvas.width*.55);
     let last=-1;
     for(let i=0;i<canvas.height;i++){
       const j=4*(i*canvas.width+x0);
       if(pixels[j+3]>128&&pixels[j+1]>(key==='tide'?159:key==='coast'?115:202))last=i;
     }
     if(prior)for(let i=1;i<pixels.length;i+=4){
       if(prior[i+2]>150&&pixels[i+2]>150&&Math.abs(prior[i]-pixels[i])>12)changed++;
     }
     prior=pixels.slice();positions.push(last);
   }};
   for(let i=0;i<=12;i++)render(ctx,i*.73,.1);
   assert(changed>10000,key+' must relight the water between frames');
   assert(positions.filter(p=>p>=0).length>=10,key+' foam must remain visible');
   const valid=positions.filter(p=>p>=0);
   assert(valid.some((p,i)=>i&&p>valid[i-1]+1),key);
   assert(valid.some((p,i)=>i&&p<valid[i-1]-1),key);
 }
});

test('Rain scales with forecast and viewport without thinning to a trickle on lighter graphics',()=>{
 const source=readFileSync(new URL('../dist/dayweave/motion.js',import.meta.url),'utf8');
 const frac=x=>x-Math.floor(x);
 const {rainField,rainLevel}=runInNewContext(source.slice(source.indexOf('function rainField('),source.indexOf('function snowfall('))+'\n({rainField,rainLevel})',{
   frac,sin:Math.sin,seed:i=>frac(Math.sin(i*127.1+31)*43758.5453),
   line(c,x,y,dx,dy,color){if(color==='#d2eaff')c.drops.push({x,y,dy})}
 });
 const sample=(code,h=260,light=false,t=1)=>{
   const c={save(){},restore(){},drops:[]};
   rainField(c,t,430,h,rainLevel(code,code>=95),light);
   return c.drops.filter(d=>d.y>0&&d.y<h);
 };
 for(const light of [false,true]){
   const sizes=[51,61,65,95].map(code=>sample(code,260,light).length);
   assert(sizes[1]>65);
   assert(sizes.every((n,i)=>!i||n>sizes[i-1]));
   assert(sample(61,850,light).length>sizes[1]*2);
 }
 assert.notDeepEqual(sample(61),sample(61,260,false,1.04));
});

test('City rain continues with a clear forecast, without changing dry or snowy scenes',()=>{
 const src=readFileSync(new URL('../dist/dayweave/motion.js',import.meta.url),'utf8');
 const level=runInNewContext(src.slice(src.indexOf('function rainLevel('),src.indexOf('function snowfall('))+'\nsceneRain');
 for(const scene of ['kyoto','tokyo','shrine','rooftop']){
   assert.equal(level(scene,0,0),1);
   assert.equal(level(scene,2,51),1);
   assert.equal(level(scene,2,65),2);
   assert.equal(level(scene,5,95),3);
 }
 for(const scene of ['hawaii','cabin','reef','orbit','meadow','cafe','library'])assert.equal(level(scene,0,0),-1);
 assert.equal(level('hawaii',2,51),0);
 assert.equal(level('cabin',3,71),-1);
});

test('Default dashboard keeps check-in, anniversary and pet care while custom layouts retain user choices',()=>{
 const code=readFileSync(new URL('../dist/dayweave/dashboard.js',import.meta.url),'utf8');
 const ME={prefs:{}};
 const layout=runInNewContext(code.slice(0,code.indexOf('let dashboardDraft'))+'\ndashboardLayout',{ME});
 const visible=()=>Array.from(layout().items.filter(x=>!x.hide),x=>x.id);
 assert.deepEqual(visible(),['work','time','meals','events','now','anniversary','pets','reminders','alerts']);
 ME.prefs.dashboard={name:'Custom',items:[{id:'pets',pin:true},{id:'meals',hide:true}]};
 assert.equal(visible()[0],'pets');
 assert.ok(!visible().includes('meals'));
 assert.equal(layout().items[0].pin,true);
});
test('Inbox counts actionable notices separately from activity and system updates',()=>{
 const code=readFileSync(new URL('../dist/dayweave/notices.js',import.meta.url),'utf8');
 const tab=runInNewContext(code.slice(code.indexOf('function noticeTab'),code.indexOf('function actionReminder'))+'\nnoticeTab');
 assert.equal(tab({cat:'meals',choices:[['cook','Cook']]}),'action');
 assert.equal(tab({cat:'pets',read:true}),'activity');
 assert.equal(tab({cat:'security'}),'system');
 assert.equal(tab({cat:'together'}),'activity');
});
test('Work quiet time uses the right owner and the end of an overnight shift is exclusive',()=>{
 const code=readFileSync(new URL('../lib/dayweave-notify.js',import.meta.url),'utf8');
 const during=runInNewContext([code.match(/const addDays = .*/)[0],code.match(/const tmin = .*/)[0],code.slice(code.indexOf('export function duringShift')+7,code.indexOf('async function quietForSleep')),'duringShift'].join('\n'));
 const s=[{owner:'a',date:'2026-12-20',start:'22:00',end:'03:00',overnight:true,status:'scheduled'}];
 assert.equal(during(s,'a','2026-12-20',1319),false);
 assert.equal(during(s,'a','2026-12-20',1320),true);
 assert.equal(during(s,'b','2026-12-21',20),false);
 assert.equal(during(s,'a','2026-12-21',179),true);
 assert.equal(during(s,'a','2026-12-21',180),false);
});

const notificationSource=readFileSync(new URL('../lib/dayweave-notify.js',import.meta.url),'utf8');
test('Pulses preserve handwriting, validate coordinates and keep personal notes off the lock screen',()=>{
 const code=notificationSource;
 const card=runInNewContext(code.slice(code.indexOf('export function pulseCard')+7,code.indexOf('export async function pulse('))+'\npulseCard');
 const input={style:'shine',ink:[[[0,0],[640,240]]],note:'See you tonight'};
 assert.deepEqual(JSON.parse(card(input).arg),input);
 for(const invalid of [{ink:[[[640,241]]]},{ink:[[]]},{ink:[Array(641).fill([1,2])]},{style:'constructor'},{note:'a'.repeat(141)}])assert.equal(card({...input,...invalid}),null);
 const make=runInNewContext(code.slice(code.indexOf('function choices('),code.indexOf('function phoneNotice('))+
 code.slice(code.indexOf('function phoneNotice('),code.indexOf('\n}',code.indexOf('function phoneNotice('))+2)+'\nphoneNotice');
 const push=make({},{cat:'pulse',act:'pulseRead',arg:card(input).arg,title:'Thinking of you'},8);
 assert.ok(!JSON.stringify(push).includes('See you tonight'));
});
test('Routine alerts batch within 15 minutes only, with actions, late messages and security always separate',()=>{
 const src=notificationSource;
 const key=runInNewContext(src.slice(src.indexOf('function choices('),src.indexOf('function phoneNotice('))+'\nbundleKey');
 const m={cat:'meals',k:'meal:1',at:900009};
 assert.ok(key({},m));
 assert.equal(key({},m),key({},{...m,at:1799999}));
 assert.notEqual(key({},m),key({},{...m,at:1800000}));
 assert.equal(key({bundle:false},m),'');
 for(const override of [{cat:'security'},{cat:'pulse'},{cat:'late'},{k:'dinner:5'},{k:'request:2'}])assert.equal(key({},{...m,...override}),'');
});
test('Grouped phone alerts keep all entries accessible in Activity',async()=>{
 const src=readFileSync(new URL('../dist/dayweave/sw.js',import.meta.url),'utf8');
 let displayed;
 const registration={async getNotifications(){return displayed?[displayed]:[]},async showNotification(title,options){displayed=options}};
 const show=runInNewContext(src.slice(src.indexOf('async function showBundle'),src.indexOf("self.addEventListener('push'"))+'\nshowBundle',{self:{registration}});
 const base={bundle:'events-2',title:'Plans'},options={data:{url:'/dayweave/#n=1'}};
 await show(base,options);assert.equal(displayed.data.url,options.data.url);
 await show(base,options);assert.equal(displayed.data.count,2);assert.equal(displayed.data.url,'/dayweave/#activity');
});
test('Last Friday excludes today and never returns a future meal plan',()=>{
 const code=readFileSync(new URL('../dist/dayweave/guide.js',import.meta.url),'utf8');
 const isoAdd=(d,n)=>new Date(Date.parse(d)+864e5*n).toISOString().slice(0,10);
 const period=runInNewContext(code.slice(code.indexOf(' const dow='),code.indexOf(' function subject('))+'\nperiod',{todayIso:()=>'2026-12-18',isoAdd});
 assert.equal(period('what did we eat last friday?','meals')[0],'2026-12-11');
 assert.equal(period('what did we eat last monday?','meals')[0],'2026-12-14');
});

const atlas98=readFileSync(new URL('../dist/dayweave/atlas.js',import.meta.url),'utf8');
test('The daily overview stacks overlaps, reuses adjacent lanes and places the live clock correctly',()=>{
 const track=runInNewContext(atlas98.slice(atlas98.indexOf(' const pct='),atlas98.indexOf(' function work('))+'\ntrack',{todayIso:()=>'today',minute:()=>720,esc:String});
 const html=track([{a:180,b:660},{a:220,b:260},{a:260,b:300}],'today');
 assert.match(html,/height:16px/);
 assert.equal(html.match(/top:9px/g).length,2);
 assert.match(html,/data-clock98 style="left:50.000%"/);
 assert.doesNotMatch(track([],'another day'),/data-clock98/);
});
test('Next up considers shift ends, skips completed care and rolls forward after the last appointment',()=>{
 const rows=[{title:'Work',a:180,b:660,until:660,act:'shiftOpen'},{title:'Appointment',a:640,b:650,until:650,act:'eventOpen'}];
 const meals=[{time:'10:00',fed:true},{time:'10:25',fed:false}];
 const upcoming=runInNewContext(atlas98.slice(atlas98.indexOf(' function upcoming('),atlas98.indexOf(' function next('))+'\nupcoming',{
   Daily:{blocks:d=>d==='today'?rows:[{title:'Breakfast',a:480,b:510}]},isoAdd:()=> 'tomorrow',D:{task:[],pet:[{id:'p',name:'Kitty',feedTimes:['10:00']}]},
   people:()=>[],mealsToday:()=>meals,hm2m:s=>Number(s.slice(0,2))*60+Number(s.slice(3))
 });
 assert.equal(upcoming('today',590).title,'Feed Kitty');
 meals[1].fed=true;
 assert.equal(upcoming('today',620).title,'Appointment');
 assert.equal(upcoming('today',650).title,'Work ends');
 assert.equal(upcoming('today',660).at,1920);
});
test('Six typography settings are accepted by the profile and available in the offline shell',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const profile=read('lib/dayweave.js'),ui=read('dist/dayweave/tools.js');
 for(const id of ['system','serif','rounded','editorial','minimal','romantic']){
   assert.ok(profile.split('.includes(font)')[0].split('\n').at(-1).includes("'"+id+"'"));
   assert.ok(ui.split("select('font','Typography'")[1].split('\n')[0].includes("'"+id+"'"));
 }
 const ref=read('dist/dayweave/refine.js').match(/\/dayweave\/tools\.js\?v=\d+/)[0];
 assert.ok(read('dist/dayweave/sw.js').includes(ref));
});

test('Command center routes drafts, questions, shortcuts and lookups separately',()=>{
 const src=readFileSync('dist/dayweave/organizer.js','utf8');
 const classify=runInNewContext(src.split('const Commands=(()=>{')[1].split(' const shortcut=')[0]+'\nclassify',{Companion:{natural:q=>q.endsWith('?')}});
 for(const [q,key] of Object.entries({'  ':'empty',Dinner:'dinner','Pet   care':'pets',Work:'work',Shopping:'shopping',Calendar:'calendar','What is for dinner?':'question','Add eggs to groceries':'draft','Schedule dinner tomorrow':'draft','Chicken Alfredo':'keyword'}))assert.equal(classify(q),key);
});

test('Planning preview limits context to confirmed slots and an optional shared title',()=>{
 const src=readFileSync('dist/dayweave/planning.js','utf8');
 const D={recipe:[{id:'private',name:'Secret',private:true},{name:'Secret',visibility:'private'},{id:'r',name:'Pasta',notes:'Secret'}]};
 const {requestPreview,recipeChoices}=runInNewContext(src.slice(src.indexOf(' function requestPreview('),src.indexOf(' function aiForm('))+'\n({requestPreview,recipeChoices})',{D,DWMatch:globalThis.DWMatch});
 assert.equal(recipeChoices().length,1);
 const day={known:false,rows:[[1080,1150,'Secret']],owner:'Secret'};
 const make=r=>JSON.parse(JSON.stringify(requestPreview('2026-12-21','Movie',180,r,day)));
 assert.deepEqual(make(),{date:'2026-12-21',activity:'Movie',minutes:180,options:[]});
 day.known=true;
 assert.deepEqual(make(recipeChoices()[0].name),{date:'2026-12-21',activity:'Movie',minutes:180,recipe:'Pasta',options:[[1150,1330]]});
});

test('Early breakfast uses the same scheduled meal online and offline and still detects duplicates',()=>{
 const read=f=>readFileSync(f,'utf8');
 const shared=read('dist/dayweave/feeding.js');
 const server=read('lib/dayweave-pets.js');
 const client=read('dist/dayweave/pets.js');
 const iso='2026-12-21',pet={feedTimes:['21:00','09:00'],fed:[{slot:'2026-12-20@21:00',by:'a',at:Date.parse('2026-12-20T21:10:00-05:00')}]};
 const api=runInNewContext(shared+'\nconst RECENT=14400000;\n'+server.slice(server.indexOf('export const feedSlot'),server.indexOf('export async function recordFeed')).replaceAll('export ','')+'\n({feedSlot,lastFeedFor,todayMeals})');
 const ui=runInNewContext(shared+'\n'+client.slice(client.indexOf('function mealsToday'),client.indexOf('function fedStrip'))+'\n({slotNow,mealsToday})',{todayIso:()=>iso,dayParts:d=>({iso,hour:d.getUTCHours()})});
 for(const [min,key] of [[179,'2026-12-20@21:00'],[180,iso+'@09:00'],[360,iso+'@09:00'],[379,iso+'@09:00'],[539,iso+'@09:00'],[540,iso+'@09:00'],[1140,iso+'@21:00']]){
   assert.equal(api.feedSlot(pet.feedTimes,iso,min).key,key);
   assert.equal(ui.slotNow(pet,new Date(Date.UTC(2026,11,21,0,min))).key,key);
 }
 const early=api.feedSlot(pet.feedTimes,iso,379);
 assert.equal(api.lastFeedFor(pet,early),null);
 const actual=Date.parse('2026-12-21T06:19:00-05:00');
 pet.fed.push({slot:early.key,at:actual,by:'b'});
 assert.equal(api.lastFeedFor(pet,api.feedSlot(pet.feedTimes,iso,540)).at,actual);
 for(const entries of [api.todayMeals(pet,iso),ui.mealsToday(pet)]){
   assert.equal(entries[0].fed.by,'b');assert.equal(entries[1].fed,null);
 }
 assert.equal(api.feedSlot([],iso,379),null);
 assert.equal(api.feedSlot(['07:00','13:00','20:00'],iso,300).time,'07:00');
 assert.equal(api.feedSlot(['07:00','13:00','20:00'],iso,660).time,'13:00');
});
test('The phone keeps its notification registration in the background, only while alerts are on',async()=>{
 const src=readFileSync(new URL('../dist/dayweave/sw.js',import.meta.url),'utf8');
 const run=async({meta,perm='granted',current,known,fresh})=>{
  const calls=[],sub=e=>({endpoint:e,toJSON:()=>({endpoint:e}),async unsubscribe(){calls.push('unsubscribe '+e)}});
  const store=meta===undefined?null:new Response(meta);
  const pushManager={async permissionState(){return perm},async getSubscription(){return current?sub(current):null},async subscribe(){calls.push('subscribe');return sub('new')}};
  const ctx={self:{registration:{pushManager},addEventListener(){}},caches:{async open(){return {async match(){return store}}}},atob,Uint8Array,Response,
   async fetch(u,o){const b=JSON.parse(o.body);calls.push(`${o.headers['X-DayWeaver-Account']} ${b.refresh?'check':'register'} ${b.sub.endpoint}`);return {async json(){return {registered:b.refresh?known:true}}}}};
  const keep=runInNewContext(src.slice(src.indexOf('// Keep this phone registered'))+'\nkeepRegistered',ctx);
  await keep(fresh?sub(fresh):null);return calls;
 };
 const on=JSON.stringify({k:'AAAA',uid:'u1'});
 assert.deepEqual(await run({meta:on,current:'old',known:true}),['u1 check old'],'still known: nothing to do');
 assert.deepEqual(await run({meta:on,current:'old',known:false}),['u1 check old','unsubscribe old','subscribe','u1 register new'],'dropped by the push service: a fresh one');
 assert.deepEqual(await run({meta:on}),['subscribe','u1 register new'],'gone from the phone: a fresh one');
 assert.deepEqual(await run({meta:on,fresh:'rotated'}),['u1 register rotated'],'the browser rotated it');
 assert.deepEqual(await run({}),[],'turned off in DayWeaver: never turns itself back on');
 assert.deepEqual(await run({meta:on,perm:'denied'}),[],'not allowed on this phone: no prompt, nothing sent');
});
