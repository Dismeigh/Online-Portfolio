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
function setup(cap){
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE dw_users(id TEXT,name TEXT,prefs TEXT,updated INTEGER);INSERT INTO dw_users VALUES ('a','A','{}',0),('b','B','{}',0);CREATE TABLE dw_items(id TEXT,kind TEXT,owner TEXT,date TEXT,data TEXT,version INTEGER,created INTEGER,updated INTEGER,updated_by TEXT,deleted INTEGER DEFAULT 0);CREATE TABLE site_settings(key TEXT PRIMARY KEY,value TEXT);CREATE TABLE dw_household(k TEXT,v TEXT)");
 const env={ARCADE:{prepare(sql){let args=[];return {bind(...a){args=a;return this},first(){return db.prepare(sql).get(...args)},async run(){return {meta:db.prepare(sql).run(...args)}},all(){return {results:db.prepare(sql).all(...args)}}}}}};
 if(cap)db.prepare("INSERT INTO dw_household (k,v) VALUES ('roundCap',?)").run(JSON.stringify({n:cap,by:'a',at:1}));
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
 const result=await saveProfile(env,me,{diningReview:{id,food:5,value:4,again:'yes',order:'House salad',service:4,spent:'$35',favorite:'Pasta'}});
 const visit=(await result.json()).prefs.dining[0];
 assert.equal(visit.order,'House salad');
 assert.deepEqual([visit.favorite,visit.spent,visit.service],['Pasta','$35',4]);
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
 const {env,read}=setup(500);env.GEOAPIFY_API_KEY='test-key';  // 500: the largest limit you can choose
 const offsets=[];
 const place=(id,lat=36.8,name='Spot '+id)=>({properties:{place_id:'abc'+id,lat,lon:-76.2,name,categories:['catering.restaurant']}});
 t.mock.method(globalThis,'fetch',async u=>{
   const args=new URL(u).searchParams,offset=Number(args.get('offset'));offsets.push(offset);
   const features=offset?[place(0),place(500,36.81,'Spot 0'),place(501,36.8,'Spot 0'),place(502,36.889)]:Array.from({length:500},(_,i)=>place(i));
   return Response.json({features});
 });
 const first=await (await eatArea(env,me,{...nearby,ballot:{...nearby.ballot,size:10}},bump)).json()
 assert.equal(first.round.ballot.total,500,'501 found across both pages; the 500 limit keeps the nearest');
 assert.equal(first.round.deck.filter(p=>p.name==='Spot 0').length,1,'the farther second Spot 0 branch is the one left out');
 const one=first.round.deck[0].id;
 await swipeRound(env,me,{id:first.id,revision:1,place:one,value:'love'},bump);
 const result=await eatArea(env,me,{...nearby,expand:first.id,radius:10},bump);
 assert.equal(result.status,200,await result.clone().text());
 assert.equal(read().deck.length,502,'Expand search adds what the limit left out plus the new edge place');assert.equal(read().swipes.a[one],'love');
 assert.deepEqual(offsets,[0,500,0,500]);
});
test('phone fallback includes all returned matches above 300, up to your limit',async()=>{
 const {env}=setup(500),places=Array.from({length:401},(_,i)=>['node',i+1,36.801,-76.2,'Place '+i,'restaurant']);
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

// The shared round-size limit (10–500 in steps of 10) keeps a round small enough to finish.
test('round size: only 10–500 in steps of 10; favorites first, then nearest with cuisines mixed', async () => {
  const { roundCap, saveHousehold } = await import('../lib/dayweave.js');
  const { capDeck } = await import('../lib/dayweave-eat.js');
  assert.equal(roundCap(null).n, 30, 'default');
  for (const bad of [0, 5, 15, 505, 510, 25.5, '40x']) assert.equal(roundCap({ n: bad }).n, 30, 'invalid ' + bad + ' falls back');
  assert.equal(roundCap({ n: 500 }).n, 500); assert.equal(roundCap({ n: 10 }).n, 10);
  const saved = [];
  const db = { prepare: sql => ({ bind: (...a) => ({ _sql: sql, _a: a }), all: async () => ({ results: [] }) }), batch: async ops => { saved.push(...ops); } };
  for (const bad of [5, 505, 15, 'x']) assert.equal((await saveHousehold({ ARCADE: db }, { id: 'a' }, { roundCap: bad })).status, 400, 'rejects ' + bad);
  const ok = await saveHousehold({ ARCADE: db }, { id: 'a' }, { roundCap: 70 });
  assert.equal(ok.status, 200);
  assert.deepEqual(JSON.parse(saved.find(o => o._a[0] === 'roundCap')._a[1]).n, 70);

  const deck = [];
  for (let i = 0; i < 60; i++) deck.push({ id: 'p' + i, name: 'Taco ' + i, cuisine: 'mexican', dist: 0.1 + i / 100 });
  for (let i = 0; i < 5; i++) deck.push({ id: 'q' + i, name: 'Pho ' + i, cuisine: 'vietnamese', dist: 3 + i });
  deck.push({ id: 'fav', name: 'Far favorite', cuisine: 'thai', dist: 9 });
  const kept = capDeck(deck, 20, p => p.id === 'fav');
  assert.equal(kept.length, 20);
  assert.ok(kept.some(p => p.id === 'fav'), 'a favorite gets in even when far');
  assert.ok(kept.filter(p => p.cuisine === 'vietnamese').length >= 5, 'other cuisines get turns, not just the nearest kind');
  assert.ok(kept.filter(p => p.cuisine === 'mexican').every(p => p.dist < 0.3), 'and the nearest of each kind win');
  assert.equal(capDeck(deck.slice(0, 8), 20, () => false).length, 8, 'a small list is left alone');
});

test('At home: a round of your recipes and leftovers only, with no place search', async t => {
  const { env } = setup();
  const calls = t.mock.method(globalThis, 'fetch', async () => { throw new Error('no network for At home'); });
  const none = await startRound(env, me, { mode: 'duel', home: true }, bump);
  assert.equal(none.status, 400, 'no recipes yet: asks for a few first');
  const put = (id, kind, data) => env.ARCADE.prepare("INSERT INTO dw_items (id,kind,owner,date,data,version,created,updated,updated_by,deleted) VALUES (?,?,?,?,?,1,0,0,'a',0)").bind(id, kind, 'a', '', JSON.stringify(data)).run();
  await put('r1', 'recipe', { name: 'Green curry', cuisine: 'Thai', ingredients: [] });
  await put('r2', 'recipe', { name: 'Tacos', cuisine: 'Mexican', ingredients: [] });
  const res = await startRound(env, me, { mode: 'duel', home: true }, bump);
  assert.equal(res.status, 200, await res.clone().text());
  const d = JSON.parse((await env.ARCADE.prepare("SELECT data FROM dw_items WHERE kind='eatround' AND deleted=0").first()).data);
  assert.equal(d.home, true);
  assert.deepEqual(d.deck.map(c => c.kind).sort(), ['cook', 'cook'], 'only recipes, no restaurants');
  assert.equal(calls.mock.callCount(), 0, 'no outside search at all');
});

test('What should we do?: stay in votes on your at-home ideas, go out votes on places nearby; votes stay private', async t => {
  const { env } = setup();
  const put = (id, kind, data) => env.ARCADE.prepare("INSERT INTO dw_items (id,kind,owner,date,data,version,created,updated,updated_by,deleted) VALUES (?,?,?,?,?,1,0,0,'a',0)").bind(id, kind, 'a', '', JSON.stringify(data)).run();
  const round = async () => JSON.parse((await env.ARCADE.prepare("SELECT data FROM dw_items WHERE kind='eatround' AND deleted=0").first()).data);
  assert.equal((await startRound(env, me, { mode: 'do', go: 'in', ballot: { mode: 'quick' } }, bump)).status, 400, 'no at-home ideas yet');
  await put('i1', 'dateidea', { title: 'Movie marathon', category: 'home' });
  await put('i2', 'dateidea', { title: 'Game night', category: 'home' });
  await put('i3', 'dateidea', { title: 'Kayaking', category: 'outdoor' });
  const res = await startRound(env, me, { mode: 'do', go: 'in', ballot: { mode: 'quick' }, lean: ['i2'] }, bump);
  assert.equal(res.status, 200, await res.clone().text());
  let d = await round();
  assert.equal(d.mode, 'do'); assert.equal(d.where, 'in');
  assert.deepEqual(d.deck.map(c => c.name), ['Game night', 'Movie marathon'], 'only ideas for staying in, the one you lean toward first');
  assert.ok(d.deck.every(c => c.activity && c.ideaId));
  // the same private voting: both say yes to Game night, and it wins
  const id = (await env.ARCADE.prepare("SELECT id FROM dw_items WHERE kind='eatround' AND deleted=0").first()).id;
  const card = d.deck[0].id;
  await swipeRound(env, me, { id, revision: d.ballot.revision, place: card, value: 'yes' }, bump);
  const partial = roundForViewer({ id, kind: 'eatround', ...(await round()) }, 'b');
  assert.deepEqual(partial.swipes, { b: {} }, 'your partner cannot see your votes');
  d = await round();
  await swipeRound(env, { id: 'b', name: 'B', prefs: {} }, { id, revision: d.ballot.revision, place: card, value: 'love' }, bump);
  assert.equal((await round()).match, card);
  const prefsOf = async u => JSON.parse((await env.ARCADE.prepare('SELECT prefs FROM dw_users WHERE id=?').bind(u).first()).prefs);
  const ha = (await prefsOf('a')).doHistory, hb = (await prefsOf('b')).doHistory;
  assert.equal(ha.length, 1); assert.deepEqual(ha[0].match, ['idea:' + d.deck[0].ideaId, 'Game night'], 'the match is remembered for both');
  assert.ok(!JSON.stringify(ha).includes('love'), 'your history holds only your own votes, not hers');
  assert.equal(hb.length, 1);

  // going out: Geoapify, the kinds you lean toward first
  env.GEOAPIFY_API_KEY = 'test-key';
  const place = (id, name, cat, dLat) => ({ properties: { place_id: 'p' + id, name, lat: 36.8 + dLat, lon: -76.2, categories: [cat.split('.')[0], cat] } });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ features: [place(1, 'Near Park', 'leisure.park', 0.001), place(2, 'Far Escape', 'entertainment.escape_game', 0.05), place(3, 'Mid Museum', 'entertainment.museum', 0.02)] }));
  const out = await startRound(env, me, { mode: 'do', go: 'out', kinds: ['parks', 'escape', 'museums'], radius: 10, lat: 36.8, lon: -76.2, ballot: { mode: 'best' }, lean: ['escape'] }, bump);
  assert.equal(out.status, 200, await out.clone().text());
  d = await round();
  assert.deepEqual(d.deck.map(c => c.name), ['Far Escape', 'Near Park', 'Mid Museum'], 'kinds you lean toward first, then nearest');
  assert.equal(d.deck[0].spot, 'escape'); assert.equal(d.deck[0].label, 'Escape rooms');
});

test('Read the room: low energy, rain and sunset shape a date night vote; can be turned off', async t => {
  const { readRoom } = await import('../lib/dayweave-room.js');
  const { env } = setup();
  const db = env.ARCADE, today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const hours = Object.fromEntries([...Array(28).keys()].map(h => [h, { rain: 80, temp: 50, code: 61 }]));
  await db.prepare("INSERT INTO dw_household (k,v) VALUES ('near',?)").bind(JSON.stringify({ lat: 36.79, lon: -76.08, label: 'Home' })).run();
  await db.prepare("INSERT INTO site_settings (key,value) VALUES ('dw:wx',?)").bind(JSON.stringify({ at: Date.now(), lat: 36.79, lon: -76.08, data: { days: { [today]: { sunset: '23:59', hours } } } })).run();
  await db.prepare("INSERT INTO dw_items (id,kind,owner,date,data,version,created,updated,updated_by,deleted) VALUES ('e1','energy','b',?,?,1,0,5,'b',0)").bind(today, JSON.stringify({ date: today, level: 2 })).run();
  let room = await readRoom(db);
  assert.equal(room.low, true, 'someone checked in Low energy'); assert.equal(room.rainy, true); assert.equal(room.sunset, '', 'no sunset note when it’s raining');
  // sunset only within the next 3 hours and dry
  const dry = { days: { '2026-06-01': { sunset: '20:30', hours: { 18: { rain: 10 }, 19: { rain: 5 } } } } };
  assert.equal((await readRoom(db, { now: new Date('2026-06-01T22:00:00Z'), fc: dry })).sunset, '20:30', '6 PM local, sunset at 8:30');
  assert.equal((await readRoom(db, { now: new Date('2026-06-01T16:00:00Z'), fc: dry })).sunset, '', 'noon is too early');

  env.GEOAPIFY_API_KEY = 'test-key';
  const place = (id, name, cat, dLat) => ({ properties: { place_id: 'p' + id, name, lat: 36.8 + dLat, lon: -76.2, categories: [cat.split('.')[0], cat] } });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ features: [place(1, 'Near Park', 'leisure.park', 0.001), place(2, 'Far Escape', 'entertainment.escape_game', 0.08), place(3, 'Mid Museum', 'entertainment.museum', 0.02)] }));
  const round = async () => JSON.parse((await db.prepare("SELECT data FROM dw_items WHERE kind='eatround' AND deleted=0").first()).data);
  const go = room => startRound(env, me, { mode: 'do', go: 'out', kinds: ['parks', 'escape', 'museums'], radius: 10, lat: 36.8, lon: -76.2, ballot: { mode: 'best' }, lean: ['escape'], room }, bump);
  assert.equal((await go(undefined)).status, 200);
  let d = await round();
  assert.deepEqual(d.deck.map(c => c.name), ['Mid Museum', 'Far Escape'], 'rain drops the park; low energy puts the closest first, over what you lean toward');
  assert.equal(d.room.notes.length, 2); assert.match(d.room.notes[0], /Rain is likely tonight \(80%\)/); assert.match(d.room.notes[1], /Low energy/);
  assert.ok(!JSON.stringify(d.room).includes('"b"'), 'notes never say who is tired');
  const seen = roundForViewer({ id: 'x', kind: 'eatround', ...d }, 'b');
  assert.deepEqual(seen.room.notes, d.room.notes, 'both of you see why');
  assert.equal((await go(false)).status, 200);
  d = await round();
  assert.deepEqual(d.deck.map(c => c.name), ['Far Escape', 'Near Park', 'Mid Museum'], 'turned off: the usual order');
  assert.deepEqual(d.room.notes, []);
  // staying in on a low-energy day just says so
  await db.prepare("INSERT INTO dw_items (id,kind,owner,date,data,version,created,updated,updated_by,deleted) VALUES ('h1','dateidea','a','',?,1,0,0,'a',0)").bind(JSON.stringify({ title: 'Movie night', category: 'home' })).run();
  assert.equal((await startRound(env, me, { mode: 'do', go: 'in', ballot: { mode: 'quick' } }, bump)).status, 200);
  assert.match((await round()).room.notes[0], /night in/);
});

test('Old favorites: hearted, would-go-back and past winners; no if anyone said no; your restaurants only if you choose', async () => {
  const { env } = setup();
  const db = env.ARCADE;
  const put = (id, data) => db.prepare("INSERT INTO dw_items (id,kind,owner,date,data,version,created,updated,updated_by,deleted) VALUES (?,'dateidea','a','',?,1,0,0,'a',0)").bind(id, JSON.stringify(data)).run();
  const round = async () => JSON.parse((await db.prepare("SELECT data FROM dw_items WHERE kind='eatround' AND deleted=0").first()).data);
  const fav = b => startRound(env, me, { mode: 'do', go: 'fav', ballot: { mode: 'quick' }, room: false, ...b }, bump);
  await put('f1', { title: 'Sunset kayak', category: 'outdoor', favs: ['b'] });
  const none = await fav({});
  assert.equal(none.status, 400, 'needs two'); assert.equal((await none.json()).needFavs, true);
  await put('f2', { title: 'Taco Tuesday spot', category: 'restaurant', ratings: { a: 'yes', b: 'yes' } });
  await put('f3', { title: 'Arcade bar', category: 'entertainment', favs: ['a'], ratings: { b: 'no' } });
  await put('f4', { title: 'Board games', category: 'home' });
  await put('f5', { title: 'Plain idea', category: 'custom' });
  await db.prepare("UPDATE dw_users SET prefs=? WHERE id='b'").bind(JSON.stringify({ doHistory: [{ round: 'r1', at: 1, match: ['idea:f4', 'Board games'], votes: [['idea:f5', 'Plain idea', 'no']] }] })).run();
  const mine = { id: 'a', name: 'A', prefs: { dining: [{ round: 'x', name: 'Noodle House', cuisine: 'ramen', food: 5, value: 4, again: 'yes', order: 'spicy miso' }, { name: 'Meh Diner', again: 'no' }] } };
  const res = await startRound(env, mine, { mode: 'do', go: 'fav', ballot: { mode: 'quick' }, room: false, lean: ['f4'] }, bump);
  assert.equal(res.status, 200, await res.clone().text());
  let d = await round();
  assert.equal(d.where, 'fav');
  assert.deepEqual(d.deck.map(c => c.name).slice(0, 1), ['Board games'], 'what Weaver says you like comes first');
  assert.deepEqual(d.deck.map(c => c.name).sort(), ['Board games', 'Noodle House', 'Sunset kayak', 'Taco Tuesday spot']);
  assert.equal(d.deck.find(c => c.name === 'Board games').fav.won, 1, 'a past winner');
  const noodle = d.deck.find(c => c.name === 'Noodle House');
  assert.deepEqual(noodle.fav, { visit: true }); assert.equal(noodle.cat, 'restaurant');
  assert.ok(!JSON.stringify(d).includes('spicy miso') && !JSON.stringify(d).includes('"food"'), 'your visit ratings and notes stay private');
  assert.ok(!JSON.stringify(d).includes('Plain idea'), 'her private votes are not used');
  assert.equal((await startRound(env, mine, { mode: 'do', go: 'fav', ballot: { mode: 'quick' }, room: false, visits: false }, bump)).status, 200);
  assert.ok(!(await round()).deck.some(c => c.name === 'Noodle House'), 'left out when you choose');
});

test('progressive restaurant search merges without losing a swipe, changing card ids or exceeding the household limit',async t=>{
 const {env,read}=setup(20),tasks=[],pages=[];
 env.GEOAPIFY_API_KEY='sample';
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 t.mock.method(globalThis,'fetch',async url=>{
   const params=new URL(url).searchParams,offset=Number(params.get('offset'));
   pages.push([offset,Number(params.get('limit'))]);
   if(offset)await gate;
   return Response.json({features:Array.from({length:12},(_,i)=>({properties:{
     ...query.center,place_id:'place'+(offset+i),name:'House '+(offset+i),categories:['catering.restaurant'],
     datasource:{raw:{'image:food':'https://example.org/dish.jpg','image:interior':'javascript:test'}}
   }}))});
 });
 const a=await (await eatArea(env,me,{...nearby,progressive:true},bump,x=>tasks.push(x))).json();
 assert.equal(a.round.deck.length,12);
 assert.equal(a.round.ballot.loading,true);
 const card=a.round.deck[0];
 assert.deepEqual(card.photos,['https://example.org/dish.jpg']);
 const vote=await swipeRound(env,me,{id:a.id,place:card.id,action:'vote',value:'yes',revision:1},bump);
 assert.equal(vote.status,200);
 release();await Promise.all(tasks);
 assert.deepEqual(pages,[[0,12],[12,500]]);
 const d=read();
 assert.equal(d.deck.length,20);
 assert.equal(d.deck[0].name,card.name);
 assert.equal(d.swipes.a[card.id],'yes');
 assert.equal(new Set(d.deck.map(p=>p.id)).size,20);
 assert.equal(publicBallot(d,'b').loading,false);
 assert.equal(roundForViewer(d,'b').swipes.a,undefined);
});
test('private collections use actual locations, allow removal and skip only the marked branch',async()=>{
 const {env}=setup();
 const first=await (await startRound(env,me,query,bump)).json();
 const p=first.round.deck[0];
 const result=await (await saveProfile(env,me,{restaurantList:{id:first.id,place:p.id,list:'avoid'}})).json();
 assert.equal(result.prefs.restaurantLists[0].name,p.name);
 const after=await (await startRound(env,{...me,prefs:result.prefs},{...query,places:[...query.places,['node',9,36.81,-76.2,p.name,'restaurant']]},bump)).json();
 assert.equal(after.round.deck.length,4);
 assert.equal(after.round.deck.find(x=>x.name===p.name).lat,36.81);
 const removed=await (await saveProfile(env,{...me,prefs:result.prefs},{restaurantList:{remove:JSON.stringify([p.name,p.lat,p.lon])}})).json();
 assert.deepEqual(removed.prefs.restaurantLists,[]);
});

test('All-places dining publishes each page and preserves votes across more than 500 choices',async t=>{
 const {env,read}=setup(10),tasks=[];
 env.GEOAPIFY_API_KEY='sample';
 t.mock.method(globalThis,'fetch',async url=>{
   const offset=+new URL(url).searchParams.get('offset');
   if(offset===512)assert.equal(read().deck.length,512);
   return Response.json({features:Array.from({length:offset===0?12:offset===12?500:2},(_,i)=>({properties:{
     ...query.center,place_id:'r'+(offset+i),name:'Place '+(offset+i),categories:['catering.restaurant'],contact:{phone:'555-123-1234'}
   }}))});
 });
 const {round,id}=await (await eatArea(env,me,{...nearby,progressive:true,allPlaces:true},bump,x=>tasks.push(x))).json();
 assert.equal(round.deck.length,12);
 const card=round.deck[0];
 assert.equal(card.phone,'555-123-1234');
 await swipeRound(env,me,{id,place:card.id,action:'vote',value:'love',revision:1},bump);
 await Promise.all(tasks);
 assert.equal(read().deck.length,514);
 assert.equal(read().swipes.a[card.id],'love');
 assert.equal(new Set(read().deck.map(x=>x.id)).size,514);
});
