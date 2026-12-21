import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {setupBallot,publicBallot,vote} from '../lib/dayweave-ballot.js';
import {roundForViewer,startRound,swipeRound,eatArea,guestLink,guestJoin,guestSwipe} from '../lib/dayweave-eat.js';
import {saveProfile} from '../lib/dayweave.js';
const make=(options={})=>({by:'a',swipes:{},deck:['p','q','r','s'].map(id=>({id,name:id})),ballot:setupBallot(options,['a','b'])});
const cast=(d,u,v)=>assert.equal(vote(d,u,{revision:d.ballot.revision,...v}),undefined);
const fill=(d,u,values)=>values.forEach((value,i)=>cast(d,u,{place:d.deck[i].id,value}));
test('no early match, pass veto, private second ballot, split decision, host-only tie breaker',()=>{
 const d=make();
 fill(d,'a',['love','yes','maybe','no']);fill(d,'b',['yes','love','love']);
 assert.equal(d.match,undefined);assert.equal(d.ballot.finals.length,0);
 cast(d,'b',{place:'s',value:'yes'});
 assert.deepEqual(d.ballot.finals,['p','q','r']);
 cast(d,'a',{action:'final',order:['q']});
 const view=roundForViewer(d,'b');assert.equal(view.ballot.votes,undefined);assert.equal(view.swipes.a,undefined);assert.equal(view.ballot.voted,false);
 cast(d,'b',{action:'final',order:['p']});
 assert.deepEqual(d.ballot.ties,['p','q']);
 assert.ok(vote(d,'b',{revision:2,action:'resolve',value:'spin'}));
 cast(d,'a',{action:'resolve',value:'weaver'});assert.equal(d.match,'p');
});
test('Quick Match, undo, ranked finals, no common ground, deadlines',()=>{
 const q=make({mode:'quick'});fill(q,'a',['maybe']);cast(q,'a',{action:'undo',place:'p'});
 assert.equal(q.swipes.a.p,undefined);fill(q,'a',['love']);fill(q,'b',['yes']);assert.equal(q.match,'p');
 const r=make({rule:'ranked'});for(const u of ['a','b'])fill(r,u,['yes','yes','yes','no']);
 assert.ok(vote(r,'a',{revision:2,action:'final',order:['p','p','p']}));
 cast(r,'a',{action:'final',order:['p','q','r']});cast(r,'b',{action:'final',order:['q','r','p']});assert.equal(r.match,'q');
 const n=make();for(const u of ['a','b'])fill(n,u,['maybe','no','no','no']);
 assert.ok(publicBallot(n,'a').complete);assert.deepEqual(n.ballot.finals,[]);
 n.ballot.deadline=1;assert.ok(vote(n,'b',{action:'extend',revision:1}));cast(n,'a',{action:'extend'});assert.ok(n.ballot.deadline>Date.now());
});
function setup(){
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE dw_users(id TEXT,name TEXT,prefs TEXT,updated INTEGER);INSERT INTO dw_users VALUES ('a','A','{}',0),('b','B','{}',0);CREATE TABLE dw_items(id TEXT,kind TEXT,owner TEXT,date TEXT,data TEXT,version INTEGER,created INTEGER,updated INTEGER,updated_by TEXT,deleted INTEGER DEFAULT 0);CREATE TABLE site_settings(key TEXT PRIMARY KEY,value TEXT);CREATE TABLE dw_household(k TEXT,v TEXT)");
 const env={ARCADE:{prepare(sql){let args=[];return {bind(...a){args=a;return this},first(){return db.prepare(sql).get(...args)},async run(){return {meta:db.prepare(sql).run(...args)}},all(){return {results:db.prepare(sql).all(...args)}}}}}};
 return {env,read:()=>JSON.parse(db.prepare('SELECT data FROM dw_items WHERE deleted=0').get().data)};
}
const bump=async()=>{},me={id:'a',name:'A',prefs:{}};
const query={center:{lat:36.8,lon:-76.2,label:'Town'},radius:6,kinds:['sit','fast'],places:[1,2,3,4].map(i=>['node',i,36.801,-76.2,'Place '+i,'restaurant','','','Italian','24/7']),ballot:{rule:'majority',anonymous:true}};
test('SQLite round reuses a covering cache, adds places without losing votes, guest votes privately, visit saves',async()=>{
 const {env,read}=setup();
 const start=await startRound(env,me,query,bump);if(start.status!==200)console.log(env.ARCADE.prepare("SELECT value FROM site_settings WHERE key='dw:eaterr'").first());assert.equal(start.status,200,await start.clone().text());
 const {id}=await start.json(),one=read().deck[0].id;
 assert.ok((await (await eatArea(env,me,{...query.center,kinds:['sit'],radius:3})).json()).cached);
 const send=async(u,b)=>{const res=await swipeRound(env,{id:u},{id,revision:read().ballot.revision,...b},bump);assert.equal(res.status,200,await res.clone().text())};
 await send('a',{place:one,value:'love'});
 const extra=await startRound(env,me,{...query,expand:id,radius:10,places:[...query.places,['node',8,36.81,-76.2,'Extra','restaurant']]},bump);
 assert.equal(extra.status,200,await extra.clone().text());assert.equal(read().swipes.a[one],'love');assert.equal(read().deck.length,5);
 const link=await (await guestLink(env,me,{id},bump)).json();
 const guest={t:link.url.split('#')[1],k:'a'.repeat(43),name:'Friend',r:id};
 const join=await (await guestJoin(env,guest,bump)).json();assert.ok(join.joined,JSON.stringify(join));
 const submit=async b=>{const response=await guestSwipe(env,{...guest,revision:read().ballot.revision,...b},bump);assert.equal(response.status,200,await response.clone().text());return response.json()};
 for(const p of read().deck){
   if(p.id!==one)await send('a',{place:p.id,value:'yes'});
   await send('b',{place:p.id,value:'yes'});
   await submit({place:p.id,value:'no'});
 }
 assert.equal(read().ballot.finals.length,3);
 const view=roundForViewer(read(),'a');assert.equal(view.guests[0].name,'Guest');assert.equal(view.origin,undefined);assert.deepEqual(view.others,{});
 const final={action:'final',order:[one]};await send('a',final);await send('b',final);
 const out=await submit(final);assert.ok(out.match);assert.equal(out.ballot.votes,undefined);assert.equal(read().match,one);
 const result=await saveProfile(env,me,{diningReview:{id,food:5,value:4,again:'yes',order:'House salad'}});
 assert.equal((await result.json()).prefs.dining[0].order,'House salad');
});

test('a deadline cannot silently declare a winner, and a single pass vetoes a couple’s pick',()=>{
 const d=make({minutes:5});fill(d,'a',['yes','love','maybe']);fill(d,'b',['no','yes','yes']);
 d.ballot.deadline=Date.now()-1;
 assert.ok(vote(d,'b',{action:'close',revision:1}));
 assert.equal(d.match,undefined);
 cast(d,'a',{action:'close'});assert.deepEqual(d.ballot.finals,['q','r']);
 assert.ok(vote(d,'a',{action:'final',revision:2,order:['p']}));
 cast(d,'a',{action:'final',order:['q']});cast(d,'b',{action:'final',order:['q']});assert.equal(d.match,'q');
});
test('nearby filters and best match response are private and usable without a second read',async()=>{
 const {env}=setup(),a={...me,prefs:{dining:[{name:'Place 1',at:Date.now(),again:'yes',order:'private'}]}};
 const s=await startRound(env,a,{...query,ballot:{filter:'favorites'}},bump);
 const {round}=await s.json();
 assert.deepEqual(round.deck.map(x=>x.name),['Place 1']);
 assert.equal(round.ballot.mode,'best');
 assert.equal(round.origin,undefined);
 assert.equal(round.ballot.votes,undefined);
 assert.ok(!JSON.stringify(round).includes('private'));
 const res=await swipeRound(env,a,{id:round.id,place:round.deck[0].id,value:'love',revision:1},bump);
 assert.equal((await res.json()).round.swipes.a[round.deck[0].id],'love');
});

const nearby = {...query.center,mode:'eat',kinds:query.kinds,radius:6,ballot:query.ballot};
test('Geoapify starts voting directly, keeps keys private and reuses results',async t=>{
 const {env}=setup();env.GEOAPIFY_API_KEY='test-private-key';
 let url,opts;
 const fake=t.mock.method(globalThis,'fetch',async (u,o)=>{
   url=new URL(u);opts=o;
   return Response.json({features:[null,{properties:{name:'Bad'}},...[1,2,3,4].map(i=>({properties:{
     ...query.center,name:'Cafe '+i,place_id:'abc'+i,categories:['catering.restaurant'],
     catering:{cuisine:['italian','pizza']},opening_hours:'24/7',datasource:{raw:{takeaway:'yes',other:'ignore-me'}}
   }}))]});
 });
 const first=await (await eatArea(env,me,nearby,bump)).json();
 assert.equal(first.round.deck.length,4);
 assert.equal(first.round.deck[0].cuisine,'italian, pizza');
 assert.equal(url.origin,'https://api.geoapify.com');
 assert.equal(url.searchParams.get('filter'),'circle:-76.20,36.80,9657');
 assert.equal(url.searchParams.get('apiKey'),env.GEOAPIFY_API_KEY);
 assert.equal(opts.redirect,'manual');assert.ok(opts.signal);
 assert.doesNotMatch(JSON.stringify([first,env.ARCADE.prepare('SELECT * FROM site_settings').all()]),/test-private-key|ignore-me/);
 const next=await (await eatArea(env,me,{...nearby,radius:4,kinds:['sit']},bump)).json();
 assert.equal(next.round.deck.length,4);assert.equal(fake.mock.callCount(),1);
});
test('missing key, quota, bad data and timeout preserve phone fallback without leaking errors',async t=>{
 const {env}=setup();
 let reply;
 const fake=t.mock.method(globalThis,'fetch',async()=>reply());
 async function fallback(){
   const res=await (await eatArea(env,me,nearby,bump)).json();
   assert.equal(res.cached,false);assert.ok(res.servers.length);assert.ok(res.query);
   assert.doesNotMatch(JSON.stringify([res,env.ARCADE.prepare('SELECT * FROM site_settings').all()]),/test-private-key/);
 }
 await fallback();assert.equal(fake.mock.callCount(),0);
 env.GEOAPIFY_API_KEY='test-private-key';
 for(reply of [()=>new Response('',{status:429}),()=>Response.json({features:[]}),()=>new Response('oops'),()=>{throw Error('timeout test-private-key')}])await fallback();
 assert.equal(fake.mock.callCount(),4);
});

test('full radius pages, branches, duplicate listings, exact boundary and expansion',async t=>{
 const {env,read}=setup();env.GEOAPIFY_API_KEY='test-key';
 const offsets=[];
 const place=(id,lat=36.8,name='Spot '+id)=>({properties:{place_id:'abc'+id,lat,lon:-76.2,name,categories:['catering.restaurant']}});
 t.mock.method(globalThis,'fetch',async u=>{
   const args=new URL(u).searchParams,offset=Number(args.get('offset'));offsets.push(offset);
   const features=offset?[place(0),place(500,36.81,'Spot 0'),place(501,36.8,'Spot 0'),place(502,36.889)]:Array.from({length:500},(_,i)=>place(i));
   return Response.json({features});
 });
 const first=await (await eatArea(env,me,{...nearby,ballot:{...nearby.ballot,size:10}},bump)).json();
 assert.equal(first.round.ballot.total,501);
 assert.equal(first.round.deck.filter(p=>p.name==='Spot 0').length,2);
 const one=first.round.deck[0].id;
 await swipeRound(env,me,{id:first.id,revision:1,place:one,value:'love'},bump);
 const result=await eatArea(env,me,{...nearby,expand:first.id,radius:10},bump);
 assert.equal(result.status,200,await result.clone().text());
 assert.equal(read().deck.length,502);assert.equal(read().swipes.a[one],'love');
 assert.deepEqual(offsets,[0,500,0,500]);
});
test('phone fallback includes all returned matches above 300',async()=>{
 const {env}=setup(),places=Array.from({length:401},(_,i)=>['node',i+1,36.801,-76.2,'Place '+i,'restaurant']);
 const res=await (await startRound(env,me,{...query,places},bump)).json();
 assert.equal(res.round.deck.length,401);
});
test('Geoapify first even when a backup list is cached, manual fallback only, defer ancillary work',async t=>{
 const {env}=setup(),jobs=[];
 await startRound(env,me,query,bump);
 env.GEOAPIFY_API_KEY='test-private-key';
 const request={...nearby,geoFirst:true};
 let fail=true;
 const fake=t.mock.method(globalThis,'fetch',async (u,opts)=>{
   if(opts.redirect!=='manual')throw new TypeError();
   if(fail)return new Response('',{status:503});
   return Response.json({features:[{properties:{...query.center,name:'New Spot',categories:['catering.restaurant'],place_id:'geo'}}]});
 });
 const check=async b=>(await eatArea(env,me,b,bump,p=>jobs.push(p))).json();
 assert.deepEqual(await check(request),{ok:true,unavailable:true});
 assert.equal((await check({...request,backup:true})).round.deck.length,4);
 assert.equal(fake.mock.callCount(),1);
 fail=false;
 assert.equal((await check(request)).round.deck[0].name,'New Spot');
 await Promise.all(jobs);
 assert.equal((await check(request)).round.deck.length,1);
 assert.equal(fake.mock.callCount(),2);
 await Promise.all(jobs);
});
