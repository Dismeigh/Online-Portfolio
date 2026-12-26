import {test} from 'node:test';
import assert from 'node:assert/strict';
import {site} from './helpers.mjs';
import {hhToday} from '../lib/dayweave-data.js';
import {runTick} from '../lib/dayweave-notify.js';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

async function setup(t){
 const s=await site(),admin=await s.admin();
 t.after(()=>s.close());
 const users=[];
 for(const name of ['Alex','Sam']){
   const v=s.visitor(61+users.length);
   const token=(await admin.post('/api/admin/dayweave',{action:'invite'})).json.path.split('=')[1];
   const r=await v.post('/api/dw/join',{token,name,email:name+'@example.com',password:'a long test password'});
   const Cookie=r.headers.getSetCookie().find(x=>x.startsWith('dw_session=')).split(';')[0];
   users.push({post:(path,b)=>v.post('/api/dw/'+path,b,{Cookie}),get:path=>v.get('/api/dw/'+path,{Cookie})});
 }
 return {s,a:users[0],b:users[1],today:await hhToday(s.rawDb)};
}
test('conditional letters stay sealed to the correct recipient and release once',async t=>{
 const {a,b,today}=await setup(t);
 for(const trigger of ['open','rough']){
   const r=await a.post('save',{kind:'handoff',item:{trigger,body:'sealed-'+trigger}});
   assert.equal(r.status,200,r.text);
 }
 const read=async()=> (await b.get('data?kinds=handoff')).json.handoff.map(h=>h.body).sort();
 assert.deepEqual(await read(),[]);
 assert.equal((await a.post('letter-open',{})).json.count,0);
 assert.equal((await b.post('letter-open',{})).json.count,1);
 assert.equal((await b.post('letter-open',{})).json.count,0);
 assert.deepEqual(await read(),['sealed-open']);
 await a.post('save',{kind:'mood',item:{date:today,weather:'stormy'}});
 assert.deepEqual(await read(),['sealed-open']);
 const mood=await b.post('save',{kind:'mood',item:{date:today,weather:'rainy'}});
 assert.equal(mood.status,200,mood.text);
 assert.deepEqual(await read(),['sealed-open','sealed-rough']);
});
test('sitter requests, link scoping and one summary per member per day',async t=>{
 const {s,a,today}=await setup(t);
 const pets=[];
 for(const name of ['Included','Excluded']){
   pets.push((await a.post('save',{kind:'pet',item:{name,feedTimes:['09:00','21:00']}})).json.item.id);
 }
 const link=await a.post('sitter-link',{from:today,to:today,pets:pets.slice(0,1),requestPhoto:true,requestNote:true});
 const view=(await s.visitor(77).post('/api/dw/sitter-view',{t:link.json.url.split('#')[1]})).json;
 assert.equal(view.requestPhoto,true);assert.equal(view.requestNote,true);
 assert.deepEqual(view.pets.map(p=>p.name),['Included']);
 const at=Date.parse(today+'T22:10:00-04:00')+3600000;
 await runTick(s.env,at,true);await runTick(s.env,at+60000,true);
 const rows=(await s.rawDb.prepare("SELECT * FROM dw_inbox WHERE k LIKE 'sitterdaily:%'").all()).results;
 assert.equal(rows.length,2);assert.match(rows[0].body,/0 of 2 meals/);
});
test('activity groups related actions without merging different people',()=>{
 const hub=runInNewContext(readFileSync('dist/dayweave/hub.js','utf8')+'\nHomeHub',{document:{addEventListener(){}},Refine:{},ACT:{},dayParts:()=>({iso:'2026-12-26'})});
 const events=['a','a','b','a'].map((key,i)=>({key,at:1000*i,label:String(i)}));
 assert.equal(JSON.stringify(hub.grouped(events).map(g=>g.items)),JSON.stringify([['3'],['2'],['1','0']]));
});

test('quick add shares the date between a shift and meal and respects schedule access',()=>{
 const ME={id:'a',name:'Alex',scheduleAdmin:true};
 const people=()=>[ME,{id:'b',name:'Sam'}];
 const ctx={ME,people,Refine:{},todayIso:()=> '2026-12-26',isoAdd:(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10),newId:()=> 'x',tmin:s=>Number(s.slice(0,2))*60,DWRest:{hh:m=>String(Math.floor(m/60)).padStart(2,'0')+':00'}};
 const api=runInNewContext(readFileSync('dist/dayweave/assist.js','utf8')+'\nAssist',ctx);
 const phrase='Sam works Friday from 8 to 4, and we’re having tacos for dinner.';
 const r=api.parse(phrase);
 assert.equal(r.rows.length,2);
 assert.equal(r.rows[0].item.scheduleFor,'b');assert.equal(r.rows[0].item.end,'16:00');
 assert.equal(r.rows[1].item.date,'2027-01-01');assert.equal(r.rows[1].item.name,'tacos');
 ME.scheduleAdmin=false;
 assert.equal(api.parse(phrase).rows.length,0);
});
